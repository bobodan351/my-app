import { db } from "@/lib/db";

export type AnalyticsSummary = {
  totalTests: number;
  publishedTests: number;
  draftTests: number;
  archivedTests: number;
  totalStudents: number;
  officialAttempts: number;
  submittedOfficial: number;
  practiceAttempts: number;
  averagePercentage: number;
  passRate: number;
  passThreshold: number;
};

export type ScoreBucket = {
  label: string;
  min: number;
  max: number;
  count: number;
};

export type QuestionDifficultyRow = {
  questionId: string;
  questionText: string;
  marks: number;
  attempts: number;
  correct: number;
  unanswered: number;
  correctRate: number;
};

type ScoreDistributionRow = {
  bucket: number;
  count: number;
};

type QuestionDifficultySqlRow = {
  questionId: string;
  questionText: string;
  marks: number;
  attempts: number;
  correct: number;
  unanswered: number;
};

const PASS_THRESHOLD = 50;

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const [
    totalTests,
    publishedTests,
    draftTests,
    archivedTests,
    totalStudents,
    officialAttempts,
    submittedOfficial,
    practiceAttempts,
  ] = await Promise.all([
    db.test.count(),
    db.test.count({ where: { status: "PUBLISHED" } }),
    db.test.count({ where: { status: "DRAFT" } }),
    db.test.count({ where: { status: "ARCHIVED" } }),
    db.user.count({ where: { role: "STUDENT" } }),
    db.officialAttempt.count({ where: { kind: "OFFICIAL" } }),
    db.officialAttempt.count({
      where: {
        kind: "OFFICIAL",
        status: "SUBMITTED",
        score: { not: null },
        totalMarks: { gt: 0 },
      },
    }),
    db.officialAttempt.count({ where: { kind: "PRACTICE" } }),
  ]);

  const percentageRows = await db.$queryRaw<{ average: number | null }[]>`
    SELECT ROUND(AVG(100.0 * "score" / NULLIF("totalMarks", 0))::numeric, 1)::float8
      AS "average"
    FROM "OfficialAttempt"
    WHERE "kind" = 'OFFICIAL'::"AttemptKind"
      AND "status" = 'SUBMITTED'::"AttemptStatus"
      AND "score" IS NOT NULL
      AND "totalMarks" > 0
  `;
  const averagePercentage = percentageRows[0]?.average ?? 0;

  const passingRows = await db.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS "count"
    FROM "OfficialAttempt"
    WHERE "kind" = 'OFFICIAL'::"AttemptKind"
      AND "status" = 'SUBMITTED'::"AttemptStatus"
      AND "score" IS NOT NULL
      AND "totalMarks" > 0
      AND (100.0 * "score" / "totalMarks") >= ${PASS_THRESHOLD}
  `;
  const passing = Number(passingRows[0]?.count ?? BigInt(0));

  return {
    totalTests,
    publishedTests,
    draftTests,
    archivedTests,
    totalStudents,
    officialAttempts,
    submittedOfficial,
    practiceAttempts,
    averagePercentage,
    passRate:
      submittedOfficial > 0
        ? Math.round((passing / submittedOfficial) * 1000) / 10
        : 0,
    passThreshold: PASS_THRESHOLD,
  };
}

export async function getScoreDistribution(): Promise<ScoreBucket[]> {
  const rows = await db.$queryRaw<ScoreDistributionRow[]>`
    SELECT
      LEAST(9, GREATEST(0, FLOOR(100.0 * "score" / "totalMarks" / 10)::int)) AS "bucket",
      COUNT(*)::int AS "count"
    FROM "OfficialAttempt"
    WHERE "kind" = 'OFFICIAL'::"AttemptKind"
      AND "status" = 'SUBMITTED'::"AttemptStatus"
      AND "score" IS NOT NULL
      AND "totalMarks" > 0
    GROUP BY 1
  `;

  const counts = new Map(rows.map((row) => [row.bucket, row.count]));
  return Array.from({ length: 10 }, (_, bucket) => ({
    label: bucket === 9 ? "90–100%" : `${bucket * 10}–${bucket * 10 + 9}%`,
    min: bucket * 10,
    max: bucket * 10 + 9,
    count: counts.get(bucket) ?? 0,
  }));
}

export async function getQuestionDifficulty(
  limit = 25,
): Promise<QuestionDifficultyRow[]> {
  const rows = await db.$queryRaw<QuestionDifficultySqlRow[]>`
    SELECT
      question."id" AS "questionId",
      question."questionText" AS "questionText",
      question."marks" AS "marks",
      COUNT(answer."id")::int AS "attempts",
      (COUNT(answer."id") FILTER (
        WHERE answer."selectedOptionId" IS NOT NULL
          AND option."label" = question."correctOptionLabel"
      ))::int AS "correct",
      (COUNT(answer."id") FILTER (WHERE answer."selectedOptionId" IS NULL))::int
        AS "unanswered"
    FROM "OfficialAnswer" AS answer
    INNER JOIN "OfficialAttempt" AS attempt ON attempt."id" = answer."attemptId"
    INNER JOIN "Question" AS question ON question."id" = answer."questionId"
    LEFT JOIN "QuestionOption" AS option ON option."id" = answer."selectedOptionId"
    WHERE attempt."kind" = 'OFFICIAL'::"AttemptKind"
      AND attempt."status" = 'SUBMITTED'::"AttemptStatus"
    GROUP BY question."id", question."questionText", question."marks"
    ORDER BY
      ((COUNT(answer."id") FILTER (
        WHERE answer."selectedOptionId" IS NOT NULL
          AND option."label" = question."correctOptionLabel"
      ))::float8 / NULLIF(COUNT(answer."id"), 0)) ASC,
      COUNT(answer."id") DESC,
      question."questionText" ASC
    LIMIT ${limit}
  `;

  return rows.map((row) => ({
    ...row,
    correctRate:
      row.attempts > 0 ? Math.round((row.correct / row.attempts) * 100) : 0,
  }));
}

const RECENT_ACTIVITY_WINDOW_MS = 5 * 60_000;

export type LiveActivitySummary = {
  officialInProgress: number;
  practiceInProgress: number;
  activeInLastFiveMinutes: number;
  activeSessions: number;
  generatedAt: Date;
  recentWindowMinutes: number;
};

export type LiveTestRow = {
  testId: string;
  title: string;
  subjectName: string;
  status: string;
  started: number;
  completed: number;
  inProgressNow: number;
  invalidated: number;
  completionRate: number;
};

export type LiveAttemptRow = {
  attemptId: string;
  studentName: string | null;
  studentEmail: string | null;
  testTitle: string;
  kind: "OFFICIAL" | "PRACTICE";
  startedAt: Date;
  expiresAt: Date;
  secondsRemaining: number;
  lastActivityAt: Date;
};

export async function getLiveActivitySummary(
  now: Date = new Date(),
): Promise<LiveActivitySummary> {
  const recentCutoff = new Date(now.getTime() - RECENT_ACTIVITY_WINDOW_MS);
  const [officialInProgress, practiceInProgress, activeInLastFiveMinutes, activeSessions] =
    await Promise.all([
      db.officialAttempt.count({
        where: { kind: "OFFICIAL", status: "IN_PROGRESS", expiresAt: { gt: now } },
      }),
      db.officialAttempt.count({
        where: { kind: "PRACTICE", status: "IN_PROGRESS", expiresAt: { gt: now } },
      }),
      db.officialAttempt.count({
        where: { status: "IN_PROGRESS", expiresAt: { gt: now }, updatedAt: { gte: recentCutoff } },
      }),
      db.session.count({ where: { expires: { gt: now } } }),
    ]);

  return {
    officialInProgress,
    practiceInProgress,
    activeInLastFiveMinutes,
    activeSessions,
    generatedAt: now,
    recentWindowMinutes: RECENT_ACTIVITY_WINDOW_MS / 60_000,
  };
}

export async function getLiveTestActivity(
  now: Date = new Date(),
): Promise<LiveTestRow[]> {
  const tests = await db.test.findMany({
    where: { officialAttempts: { some: { kind: "OFFICIAL" } } },
    select: {
      id: true,
      title: true,
      status: true,
      subject: { select: { name: true } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
  });

  if (tests.length === 0) {
    return [];
  }

  const grouped = await db.$queryRaw<
    {
      testId: string;
      started: number;
      completed: number;
      inProgressNow: number;
      invalidated: number;
    }[]
  >`
    SELECT
      "testId",
      COUNT(*)::int AS "started",
      (COUNT(*) FILTER (WHERE "status" = 'SUBMITTED'::"AttemptStatus"))::int AS "completed",
      (COUNT(*) FILTER (
        WHERE "status" = 'IN_PROGRESS'::"AttemptStatus" AND "expiresAt" > ${now}
      ))::int AS "inProgressNow",
      (COUNT(*) FILTER (WHERE "status" = 'INVALIDATED'::"AttemptStatus"))::int AS "invalidated"
    FROM "OfficialAttempt"
    WHERE "kind" = 'OFFICIAL'::"AttemptKind"
    GROUP BY "testId"
  `;
  const counts = new Map(grouped.map((row) => [row.testId, row]));

  return tests
    .map((test) => {
      const row = counts.get(test.id);
      const started = row?.started ?? 0;
      const completed = row?.completed ?? 0;
      const finishedOrActive = started - (row?.invalidated ?? 0);
      return {
        testId: test.id,
        title: test.title,
        subjectName: test.subject.name,
        status: test.status,
        started,
        completed,
        inProgressNow: row?.inProgressNow ?? 0,
        invalidated: row?.invalidated ?? 0,
        completionRate:
          finishedOrActive > 0
            ? Math.round((completed / finishedOrActive) * 100)
            : 0,
      };
    })
    .sort((a, b) => b.inProgressNow - a.inProgressNow || b.started - a.started);
}

export async function getLiveAttempts(
  now: Date = new Date(),
): Promise<LiveAttemptRow[]> {
  const attempts = await db.officialAttempt.findMany({
    where: { status: "IN_PROGRESS", expiresAt: { gt: now } },
    orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
    take: 50,
    select: {
      id: true,
      kind: true,
      startedAt: true,
      expiresAt: true,
      updatedAt: true,
      user: { select: { name: true, email: true } },
      test: { select: { title: true } },
    },
  });

  return attempts.map((attempt) => ({
    attemptId: attempt.id,
    studentName: attempt.user.name,
    studentEmail: attempt.user.email,
    testTitle: attempt.test.title,
    kind: attempt.kind,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    secondsRemaining: Math.max(
      0,
      Math.floor((attempt.expiresAt.getTime() - now.getTime()) / 1000),
    ),
    lastActivityAt: attempt.updatedAt,
  }));
}

export async function getLiveSnapshot(now: Date = new Date()) {
  const [summary, tests, attempts] = await Promise.all([
    getLiveActivitySummary(now),
    getLiveTestActivity(now),
    getLiveAttempts(now),
  ]);

  return {
    type: "snapshot" as const,
    generatedAt: summary.generatedAt.toISOString(),
    summary: {
      officialInProgress: summary.officialInProgress,
      practiceInProgress: summary.practiceInProgress,
      activeInLastFiveMinutes: summary.activeInLastFiveMinutes,
      activeSessions: summary.activeSessions,
      recentWindowMinutes: summary.recentWindowMinutes,
    },
    tests,
    attempts: attempts.map((attempt) => ({
      ...attempt,
      startedAt: attempt.startedAt.toISOString(),
      expiresAt: attempt.expiresAt.toISOString(),
      lastActivityAt: attempt.lastActivityAt.toISOString(),
    })),
  };
}
