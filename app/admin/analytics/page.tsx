import { auth } from "@/auth";
import {
  getAnalyticsSummary,
  getLiveActivitySummary,
  getLiveAttempts,
  getLiveTestActivity,
  getQuestionDifficulty,
  getScoreDistribution,
} from "@/services/analytics.service";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export const instant = false;

type PageProps = {
  searchParams: Promise<{ difficultyLimit?: string | string[] }>;
};

function parseLimit(value: string | string[] | undefined) {
  const raw = Number(Array.isArray(value) ? value[0] : (value ?? "25"));
  if (!Number.isInteger(raw) || raw < 5 || raw > 100) {
    return 25;
  }
  return raw;
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-950">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

export default async function AdminAnalyticsPage({ searchParams }: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Fadmin%2Fanalytics");
  }
  if (session.user.role !== "ADMIN") {
    return (
      <main className="mx-auto min-h-screen max-w-3xl px-6 py-16">
        <section className="rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-zinc-950">
            Admin access required
          </h1>
          <p className="mt-3 text-zinc-600">
            Analytics are visible only to administrators.
          </p>
        </section>
      </main>
    );
  }

  const query = await searchParams;
  const difficultyLimit = parseLimit(query.difficultyLimit);
  const now = new Date();
  const [summary, distribution, difficulty, liveSummary, liveTests, liveAttempts] =
    await Promise.all([
      getAnalyticsSummary(),
      getScoreDistribution(),
      getQuestionDifficulty(difficultyLimit),
      getLiveActivitySummary(now),
      getLiveTestActivity(now),
      getLiveAttempts(now),
    ]);
  const maxBucket = Math.max(1, ...distribution.map((bucket) => bucket.count));

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-6xl">
        <header className="mb-9">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
            SSBTFF · Admin
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Analytics
          </h1>
          <p className="mt-3 max-w-3xl leading-7 text-zinc-600">
            Overview of tests, participation, and score distribution. Only
            submitted official attempts are counted.
          </p>
        </header>

        <section
          aria-label="Summary statistics"
          className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <StatCard
            hint={`${summary.publishedTests} published · ${summary.draftTests} draft · ${summary.archivedTests} archived`}
            label="Tests"
            value={summary.totalTests}
          />
          <StatCard
            hint={`${summary.totalStudents} registered students`}
            label="Official submissions"
            value={summary.submittedOfficial}
          />
          <StatCard
            hint={`${summary.practiceAttempts} practice attempts`}
            label="Official attempts started"
            value={summary.officialAttempts}
          />
          <StatCard
            hint={`Pass threshold: ${summary.passThreshold}%`}
            label="Pass rate"
            value={`${summary.passRate}%`}
          />
        </section>

        <section className="mb-10 grid gap-4 sm:grid-cols-2">
          <StatCard
            hint="Across all submitted official attempts"
            label="Average percentage"
            value={`${summary.averagePercentage}%`}
          />
          <StatCard
            hint="Registered students"
            label="Students"
            value={summary.totalStudents}
          />
        </section>

        <section className="mb-12">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-950">
                Live activity
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Snapshot generated{" "}
                {liveSummary.generatedAt.toLocaleTimeString()} — reload the
                page to refresh.
              </p>
            </div>
          </div>

          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              hint="Official attempts with time remaining"
              label="Taking official test now"
              value={liveSummary.officialInProgress}
            />
            <StatCard
              hint="Practice attempts with time remaining"
              label="Taking practice now"
              value={liveSummary.practiceInProgress}
            />
            <StatCard
              hint={`Attempts saved in the last ${liveSummary.recentWindowMinutes} minutes`}
              label="Recently active attempts"
              value={liveSummary.activeInLastFiveMinutes}
            />
            <StatCard
              hint="Un-expired Auth.js sessions (approximate)"
              label="Active sessions"
              value={liveSummary.activeSessions}
            />
          </div>

          <div className="mb-8 overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
            <div className="border-b border-zinc-100 px-5 py-4 sm:px-6">
              <h3 className="font-semibold text-zinc-950">
                Participation by test
              </h3>
            </div>
            {liveTests.length === 0 ? (
              <p className="p-6 text-sm text-zinc-600">
                No official attempts have been started yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-600">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Test</th>
                      <th className="px-5 py-3 font-semibold">Started</th>
                      <th className="px-5 py-3 font-semibold">Completed</th>
                      <th className="px-5 py-3 font-semibold">In progress now</th>
                      <th className="px-5 py-3 font-semibold">Invalidated</th>
                      <th className="px-5 py-3 font-semibold">Completion rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {liveTests.map((test) => (
                      <tr key={test.testId}>
                        <td className="max-w-[22rem] px-5 py-3">
                          <p className="truncate font-medium text-zinc-950">
                            {test.title}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {test.subjectName} · {test.status.toLowerCase()}
                          </p>
                        </td>
                        <td className="px-5 py-3 text-zinc-800">{test.started}</td>
                        <td className="px-5 py-3 text-zinc-800">{test.completed}</td>
                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              test.inProgressNow > 0
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-zinc-100 text-zinc-600"
                            }`}
                          >
                            {test.inProgressNow}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-zinc-800">
                          {test.invalidated}
                        </td>
                        <td className="px-5 py-3 text-zinc-800">
                          {test.completionRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
            <div className="border-b border-zinc-100 px-5 py-4 sm:px-6">
              <h3 className="font-semibold text-zinc-950">
                Students in a test right now
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                Showing up to 50 active attempts, ordered by time remaining.
              </p>
            </div>
            {liveAttempts.length === 0 ? (
              <p className="p-6 text-sm text-zinc-600">
                Nobody is taking a timed attempt at the moment.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-600">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Student</th>
                      <th className="px-5 py-3 font-semibold">Test</th>
                      <th className="px-5 py-3 font-semibold">Kind</th>
                      <th className="px-5 py-3 font-semibold">Started</th>
                      <th className="px-5 py-3 font-semibold">Time left</th>
                      <th className="px-5 py-3 font-semibold">Last activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {liveAttempts.map((attempt) => (
                      <tr key={attempt.attemptId}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-zinc-950">
                            {attempt.studentName || "Unnamed student"}
                          </p>
                          {attempt.studentEmail && (
                            <p className="text-xs text-zinc-500">
                              {attempt.studentEmail}
                            </p>
                          )}
                        </td>
                        <td className="max-w-[18rem] truncate px-5 py-3 text-zinc-800">
                          {attempt.testTitle}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              attempt.kind === "OFFICIAL"
                                ? "bg-indigo-100 text-indigo-800"
                                : "bg-zinc-100 text-zinc-700"
                            }`}
                          >
                            {attempt.kind === "OFFICIAL" ? "Official" : "Practice"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-sm text-zinc-600">
                          {attempt.startedAt.toLocaleTimeString()}
                        </td>
                        <td className="px-5 py-3 font-mono text-zinc-800">
                          {formatDuration(attempt.secondsRemaining)}
                        </td>
                        <td className="px-5 py-3 text-sm text-zinc-600">
                          {attempt.lastActivityAt.toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-zinc-950">
            Score distribution
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Number of submitted official attempts falling in each percentage
            range.
          </p>
          <div className="mt-5 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
            {summary.submittedOfficial === 0 ? (
              <p className="text-sm text-zinc-600">
                No submitted official attempts yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {distribution.map((bucket) => (
                  <li
                    className="grid grid-cols-[5rem_1fr_3rem] items-center gap-3 text-sm"
                    key={bucket.label}
                  >
                    <span className="font-medium text-zinc-700">
                      {bucket.label}
                    </span>
                    <span className="h-5 overflow-hidden rounded-full bg-zinc-100">
                      <span
                        className="block h-full rounded-full bg-indigo-600"
                        style={{
                          width: `${Math.round((bucket.count / maxBucket) * 100)}%`,
                        }}
                      />
                    </span>
                    <span className="text-right font-mono text-zinc-800">
                      {bucket.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-950">
                Question difficulty
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Questions sorted from lowest to highest correct-answer rate.
              </p>
            </div>
            <form
              action="/admin/analytics"
              className="flex items-end gap-2"
              method="get"
            >
              <div>
                <label
                  className="mb-1 block text-xs font-medium text-zinc-600"
                  htmlFor="difficulty-limit"
                >
                  Show
                </label>
                <select
                  className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
                  defaultValue={String(difficultyLimit)}
                  id="difficulty-limit"
                  name="difficultyLimit"
                >
                  <option value="10">10</option>
                  <option value="25">25</option>
                  <option value="50">50</option>
                  <option value="100">100</option>
                </select>
              </div>
              <button
                className="min-h-10 rounded-xl border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
                type="submit"
              >
                Update
              </button>
            </form>
          </div>

          {difficulty.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-zinc-300 bg-white p-8 text-center text-zinc-600">
              Question statistics appear after students submit official
              attempts.
            </p>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-600">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Question</th>
                      <th className="px-5 py-4 font-semibold">Attempts</th>
                      <th className="px-5 py-4 font-semibold">Correct</th>
                      <th className="px-5 py-4 font-semibold">Unanswered</th>
                      <th className="px-5 py-4 font-semibold">Correct rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {difficulty.map((row) => (
                      <tr key={row.questionId}>
                        <td className="max-w-[28rem] px-5 py-4">
                          <p className="line-clamp-2 font-medium text-zinc-950">
                            {row.questionText}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">
                            {row.marks} mark{row.marks === 1 ? "" : "s"}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-zinc-800">
                          {row.attempts}
                        </td>
                        <td className="px-5 py-4 text-zinc-800">
                          {row.correct}
                        </td>
                        <td className="px-5 py-4 text-zinc-800">
                          {row.unanswered}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              row.correctRate < 35
                                ? "bg-red-100 text-red-900"
                                : row.correctRate < 70
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-emerald-100 text-emerald-900"
                            }`}
                          >
                            {row.correctRate}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <div className="mt-10">
          <Link
            className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
            href="/admin/leaderboards"
          >
            View leaderboards →
          </Link>
        </div>
      </div>
    </main>
  );
}
