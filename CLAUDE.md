# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SSBTFF — an exam/test platform. Admins create subjects and tests (draft → published → archived), author multiple-choice questions (manually or pasted/Gemini-formatted), and view leaderboards. Students take **one official attempt** per published test within a shared time window; once the window closes, the test becomes an unlimited **practice** bank. Auth is Google OAuth via Auth.js v5 (database sessions), with a `STUDENT` / `ADMIN` role on `User`.

## Commands

```bash
npm run dev            # next dev (Turbopack, Tailwind v4 loader configured in next.config.ts)
npm run build          # next build
npm run start          # next start
npm run lint           # eslint (flat config in eslint.config.mjs)

npx tsc --noEmit       # typecheck (no npm script)
npx prisma generate    # also runs on postinstall
npx prisma migrate dev --name <name>
npx prisma migrate deploy

node scripts/test-question-schema.ts   # ad-hoc validator check; no test runner is configured
```

There is no Jest/Vitest setup. `scripts/test-question-schema.ts` is a standalone assertion script that exits non-zero on failure.

## Next.js 16 conventions this project relies on

Read `node_modules/next/dist/docs/` before using unfamiliar APIs — this is not the Next.js of older training data. Key differences in use here:

- **`proxy.ts` replaces `middleware.ts`.** It exports `proxy(request)` and runs on `/api/:path*` only. It does two things: enforces same-origin on non-GET requests, and applies Upstash rate limits (per-IP; IP only trusted from `cf-connecting-ip` when `TRUST_CF_PROXY_IP=true`, or `x-real-ip` on Vercel; otherwise key is `unknown`). In production it returns 503 if Upstash env vars are missing; in development it's a no-op.
- **Cache Components + Partial Prefetching are enabled** (`cacheComponents: true`, `partialPrefetching: true` in `next.config.ts`).
  - `lib/published-tests.ts` uses `"use cache: remote"` + `cacheLife("minutes")` + `cacheTag("published-tests")`. Mutations call `invalidatePublishedTests()`, which is `revalidateTag("published-tests", { expire: 0 })`.
  - Server pages export `export const instant = false` and `await connection()` before calling `auth()` or reading the DB, to opt out of instant-navigation validation and force dynamic rendering. New pages that read session/DB should follow the same pattern.
  - `params` and `searchParams` are Promises and must be awaited. `LayoutProps<"/">` is a global generated type.
- Auth.js v5 (`next-auth@5 beta`) → `auth.ts` exports `handlers` and `auth`; the route handler is `app/api/auth/[...nextauth]/route.ts`. Session `user.id` and `user.role` are added in the `session` callback and typed in `app/types/next-auth.d.ts`.

## Architecture

Layers: `app/api/**` route handlers → `services/*` (business logic + Prisma) → `lib/db.ts` (PrismaClient with `@prisma/adapter-pg`, `DATABASE_URL`) and `lib/validations/*` (Zod v4). Pages under `app/` are Server Components that call `auth()` and query `db` directly; Client Components (`attempt-runner`, `result-viewer`, `test-form`, `question-editor`, `attempt-launcher`, `archive-test-button`) call the API routes.

### Error / auth conventions in route handlers

Every route wraps its body in `try/catch` and maps domain errors to JSON `{ error }`:

- `requireUser()` / `requireAdmin()` (`modules/auth/authorization.ts`) throw `AuthorizationError` (401/403).
- Services throw typed errors with a `status`: `OfficialAttemptError` (400/404/409), `QuestionServiceError` (404/409), `TestLifecycleError`.
- Zod failures respond with `validation.error.flatten().fieldErrors` at 400.
- Routes also guard ID lengths (`> 100`) and request body size (`content-length` check). Reproduce these checks in new routes.
- Pages do their own role check: `redirect("/signin?callbackUrl=...")` when unauthenticated, render an "Admin access required" block or `redirect("/")` for wrong role.

### Test lifecycle (status machine)

`TestStatus`: `DRAFT` ↔ `PUBLISHED` (via publish/unpublish endpoints) and either → `ARCHIVED` (one-way; archiving keeps `publishedAt` for leaderboards). Mutations live inline in `app/api/admin/tests/[testId]/{publish,unpublish,archive}/route.ts` inside `$transaction`s and call `invalidatePublishedTests()`.

- **Publish** (DRAFT only): requires ≥1 question and `questionCount <= question bank size`; sets `publishedAt = now` and `firstPublishedAt` once. Also restores `INVALIDATED` (reason `UNPUBLISHED`) attempts: those not yet expired go back to `IN_PROGRESS`, expired ones become `EXPIRED`.
- **Unpublish** (PUBLISHED only): back to `DRAFT`, clears `publishedAt`, marks `IN_PROGRESS` attempts `INVALIDATED` / `UNPUBLISHED`.
- **Archive** (any non-archived): `ARCHIVED`, sets `archivedAt`, invalidates `IN_PROGRESS` attempts with reason `ARCHIVED`. Archived tests with `publishedAt != null` remain visible to students as practice-only.
- **Questions** (`POST /api/admin/tests/[testId]/questions` → `saveQuestion`): replaces the entire question set transactionally. Only allowed while `DRAFT` **and** only if the test has zero `OfficialAttempt` rows — both official and practice attempts block editing. Note the user-facing message says "official attempt" but the query counts all attempts.
- Test creation: `POST /api/admin/tests`; `@@unique([subjectId, title])` → 409 on P2002; unknown subject → 400 on P2003.

### Attempts (`services/official-attempt.service.ts` is the core — read it before changing anything about attempts)

`OfficialAttempt` stores both official and practice attempts (`kind: OFFICIAL | PRACTICE`). Key invariants:

- **Shared window**: `getSharedWindowEndsAt(test) = publishedAt + (fullTimeWindowMinutes + timeLimitMinutes) minutes`.
- **Official attempt**: at most one per `(userId, testId)` — enforced by unique `officialKey = "${userId}:${testId}"` (practice attempts leave it null). Startable only while the test is `PUBLISHED` and before the shared window closes. `expiresAt = min(now + timeLimitMinutes, sharedWindowEnd)`. `startOrResumeOfficialAttempt` resumes an `IN_PROGRESS` attempt with a 5-second grace (`expiresAt + 5_000 > now`); an expired in-progress attempt is submitted and a 409 "Official attempt has expired" is returned. P2002 on create is handled by re-reading the raced attempt.
- **Practice attempt**: only starts once the shared window has **closed** (`now >= windowEndsAt`) and the test is `PUBLISHED` or `ARCHIVED`. Unlimited, but only one `IN_PROGRESS` practice attempt per user/test; resuming returns it, and a new one is created after the old one is auto-submitted. `expiresAt = now + timeLimitMinutes` (not clamped to the shared window).
- **Randomization snapshot**: on start, questions are shuffled and truncated to `questionCount` (if set); options are shuffled per question. The frozen order is stored on the attempt in `questionOrder` (question IDs) and `optionOrder` (JSON array of `{ questionId, optionIds }`). `applyAttemptQuestionOrder` re-projects a test into that snapshot order; when `optionOrder` is present it **relabels displayed options sequentially A, B, C…** by shuffle position. Therefore always compare answers/scoring by option **ID**, and resolve the correct option via the original `correctOptionLabel` against the original labels, never the re-projected labels.
- **Answers**: `PUT /api/student/attempts/[attemptId]/answers` (`syncOfficialAnswers`) upserts a batch (`SyncOfficialAnswersSchema`: 1–100 unique questionIds) after locking the attempt with an `updateMany` on `status: IN_PROGRESS`; validates question/option belong to the attempt's snapshot. If the deadline (+5 s) passed it finalizes and returns 409 with "saved answers were finalized". `OfficialAnswer` is unique on `(attemptId, questionId)`; nullable `selectedOptionId`.
- **Submission / scoring**: `submitOfficialAttempt` claims the attempt atomically via `updateMany` on `status: IN_PROGRESS`, then `scoreSubmittedAttempt` recomputes `score` and `totalMarks` from the snapshot only (`submittedAt = min(now, expiresAt)`) and is idempotent: already `SUBMITTED` returns stored score, `EXPIRED` gets scored too. `INVALIDATED` attempts cannot be submitted (409). There is no time-based/background sweep: expiry is finalized lazily on the next start/resume, sync, submit, or result read.
- **Result release** (`getStudentAttemptResult`, `GET /api/student/attempts/[attemptId]/result`): answer review (questions, correct options, explanations) is visible iff `kind === PRACTICE` **or** `resultReleasePolicy === IMMEDIATE` **or** `now >= windowEndsAt`. Otherwise only metadata (score, percentage, time taken, `isReviewAvailable: false`) is returned. `EXPIRED` or stale `IN_PROGRESS` attempts are auto-submitted before building the result.
- **Leaderboards** (`services/leaderboard.service.ts`, raw SQL via `Prisma.sql`): only `kind = OFFICIAL`, `status = SUBMITTED`, non-null `score`/`totalMarks`. Per-test ranking: percentage desc, score desc, duration asc, submittedAt asc, id asc — paginated at 50. General leaderboard aggregates only `User.role = STUDENT` (avg percentage desc, completed tests desc, total points desc) and uses `$queryRaw` for both count and rows. If you change attempt semantics, verify these queries still exclude practice/invalidated data.

### Other services

- `question.service.ts` — transactional replace-all question save (rules above).
- `leaderboard.service.ts` — also provides `getAdminLeaderboardTestOptions` used by both the admin tests list and leaderboards page (paginated 50, includes question and official-submission counts).
- `test.service.ts` / `subject.service.ts` — thin creates.

### Question formatting with Gemini

`POST /api/admin/tests/[testId]/questions/format` accepts raw text (plain body or `{ text }` JSON, max 25–32 KB), requires admin + `DRAFT` test + `GEMINI_API_KEY`, calls Gemini `generateContent` with a response JSON schema, then re-validates the model output with `QuestionOutputSchema` (marks defaulted to 1). Rate-limited via `questionFormatLimiter` (5 per 10 min per IP). The prompt instructs the model to treat the source text as data only.

### Validation schemas (`lib/validations/`)

- `question.ts` — `QuestionOutputSchema`: 1–100 questions; each 2–6 options, labels must be unique, sequential from `A`; `correctOptionLabel` must be among the options; `marks` 1–100 integer; `imageId`/`explanation` optional nullable. Shared by save and format endpoints.
- `official-answer.ts` — `SyncOfficialAnswersSchema` (`.strict()`, unique questionIds).
- `test.ts` / `subject.ts` — test and subject creation.

## UI structure

- Routes: `/` landing (redirects signed-in users by role); `/signin`, `/signup`; `/admin/*` (`tests`, `tests/new`, `tests/[testId]/questions`, `tests/[testId]/leaderboard`, `leaderboards`) with nav in `app/admin/layout.tsx`; route group `app/(student)/` for `/student`, `/tests/[testId]`, `/attempts/[attemptId]`, `/attempts/[attemptId]/result` with nav in `app/(student)/layout.tsx`. Root layout renders `SiteHeader` inside `<Suspense>`.
- `app/(student)/tests/[testId]/page.tsx` decides which action to show (start/continue official, view result, start practice) from `windowEndsAt`, attempt status, and the same 5-second grace.
- `attempt-runner.tsx` autosaves all answers 4 s after the last change (queued `PUT answers`), counts down to `expiresAt`, auto-submits at zero, and confirms submit with unanswered question numbers.
- `result-viewer.tsx` fetches the result endpoint client-side.
- Styling: Tailwind utility classes, primary accent `indigo-700`, cards `rounded-3xl border-zinc-200 bg-white shadow-sm`.

## Environment variables

See `.env.example`: `DATABASE_URL` (PostgreSQL), `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `TRUST_CF_PROXY_IP`, `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.5-flash-lite`). Prisma CLI reads `DATABASE_URL` via `prisma.config.ts`.

## Misc

- `.claude/skills/` contains Prisma Platform/Composer reference skills duplicated under `.agents/`, `.cursor/`, and `.devin/` — not application code. Edits to them would need to be mirrored in all four copies.
- `AGENTS.md` is maintained by `next dev` (experimental `agentFeedback` / `agentUpgrade`); don't delete it.
