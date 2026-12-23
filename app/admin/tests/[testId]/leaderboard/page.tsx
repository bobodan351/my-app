import { auth } from "@/auth";
import { getAdminTestLeaderboard } from "@/services/leaderboard.service";
import {
  buildLeaderboardQueryString,
  parseLeaderboardFilters,
} from "@/lib/leaderboard-query";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

export const instant = false;

type PageProps = {
  params: Promise<{ testId: string }>;
  searchParams: Promise<{
    page?: string | string[];
    q?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
};

function parsePage(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : (value ?? "1"));
  return Number.isInteger(page) && page >= 1 && page <= 100_000 ? page : 1;
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export default async function AdminLeaderboardPage({
  params,
  searchParams,
}: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect(
      `/signin?callbackUrl=${encodeURIComponent("/admin/tests/" + (await params).testId + "/leaderboard")}`,
    );
  }
  if (session.user.role !== "ADMIN") {
    return (
      <main className="mx-auto min-h-screen max-w-3xl px-6 py-16">
        <section className="rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-zinc-950">
            Admin access required
          </h1>
          <p className="mt-3 text-zinc-600">
            Student results and rankings are private to administrators.
          </p>
        </section>
      </main>
    );
  }

  const [{ testId }, query] = await Promise.all([params, searchParams]);
  if (!testId || testId.length > 100) {
    notFound();
  }

  const parsedFilters = parseLeaderboardFilters({
    q: query.q,
    from: query.from,
    to: query.to,
  });
  const leaderboard = await getAdminTestLeaderboard(
    testId,
    parsePage(query.page),
    parsedFilters.filters,
  );
  if (!leaderboard) {
    notFound();
  }

  const queryString = buildLeaderboardQueryString(parsedFilters);
  const hasFilters = Boolean(
    parsedFilters.search || parsedFilters.from || parsedFilters.to,
  );
  const baseHref = `/admin/tests/${encodeURIComponent(testId)}/leaderboard`;
  const pageLink = (page: number) => {
    const params = new URLSearchParams(queryString);
    if (page > 1) params.set("page", String(page));
    const value = params.toString();
    return `${baseHref}${value ? `?${value}` : ""}`;
  };
  const exportHref = `/api/admin/tests/${encodeURIComponent(testId)}/leaderboard/export${queryString ? `?${queryString}` : ""}`;
  const previousPage = leaderboard.page > 1 ? leaderboard.page - 1 : null;
  const nextPage =
    leaderboard.page < leaderboard.totalPages ? leaderboard.page + 1 : null;

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-6xl">
        <Link
          className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
          href={`/admin/tests/${encodeURIComponent(testId)}/questions`}
        >
          ← Back to test review
        </Link>
        <header className="mb-8 mt-6">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
            Admin · Official results
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Leaderboard
          </h1>
          <p className="mt-2 text-lg text-zinc-700">
            {leaderboard.test.subject.name} · {leaderboard.test.title}
          </p>
          <p className="mt-2 text-sm text-zinc-600">
            {leaderboard.totalAttempts} submitted official{" "}
            {leaderboard.totalAttempts === 1 ? "attempt" : "attempts"}. Practice
            scores are excluded.
          </p>
        </header>

        <form
          action={baseHref}
          className="mb-8 grid gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:grid-cols-[1.5fr_1fr_1fr_auto] sm:items-end"
          method="get"
        >
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="test-leaderboard-search"
            >
              Search students
            </label>
            <input
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              defaultValue={parsedFilters.search}
              id="test-leaderboard-search"
              name="q"
              placeholder="Name or email"
              type="search"
            />
          </div>
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="test-leaderboard-from"
            >
              Submitted from
            </label>
            <input
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              defaultValue={parsedFilters.from}
              id="test-leaderboard-from"
              name="from"
              type="date"
            />
          </div>
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="test-leaderboard-to"
            >
              Submitted to
            </label>
            <input
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              defaultValue={parsedFilters.to}
              id="test-leaderboard-to"
              name="to"
              type="date"
            />
          </div>
          <div className="flex gap-2">
            <button
              className="min-h-11 rounded-xl bg-indigo-700 px-4 py-2.5 font-semibold text-white hover:bg-indigo-800"
              type="submit"
            >
              Apply
            </button>
            {hasFilters && (
              <Link
                className="inline-flex min-h-11 items-center rounded-xl border border-zinc-300 px-4 py-2.5 font-medium text-zinc-800 hover:bg-zinc-50"
                href={baseHref}
              >
                Clear
              </Link>
            )}
          </div>
        </form>

        <div className="mb-4 flex justify-end">
          <a
            className="rounded-xl border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
            href={exportHref}
          >
            Export CSV
          </a>
        </div>

        {leaderboard.rows.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-zinc-300 bg-white p-10 text-center">
            <h2 className="text-xl font-semibold text-zinc-950">
              {hasFilters ? "No matches" : "No official results yet"}
            </h2>
            <p className="mt-2 text-zinc-600">
              {hasFilters
                ? "No students match these filters."
                : "Student rankings will appear here after official attempts are submitted and scored."}
            </p>
          </section>
        ) : (
          <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-600">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Rank</th>
                    <th className="px-5 py-4 font-semibold">Student</th>
                    <th className="px-5 py-4 font-semibold">Score</th>
                    <th className="px-5 py-4 font-semibold">Percentage</th>
                    <th className="px-5 py-4 font-semibold">Time taken</th>
                    <th className="px-5 py-4 font-semibold">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {leaderboard.rows.map((row) => (
                    <tr key={row.attemptId}>
                      <td className="px-5 py-4 font-semibold text-zinc-950">
                        {row.rank}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-zinc-950">
                          {row.studentName || "Unnamed student"}
                        </p>
                        {row.studentEmail && (
                          <p className="mt-1 text-sm text-zinc-500">
                            {row.studentEmail}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 font-semibold text-zinc-950">
                        {row.score} / {row.totalMarks}
                      </td>
                      <td className="px-5 py-4 text-zinc-800">
                        {row.percentage}%
                      </td>
                      <td className="px-5 py-4 font-mono text-zinc-800">
                        {formatDuration(row.timeTakenSeconds)}
                      </td>
                      <td className="px-5 py-4 text-sm text-zinc-600">
                        {row.submittedAt.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(previousPage || nextPage) && (
          <nav
            aria-label="Leaderboard pages"
            className="mt-6 flex items-center justify-between"
          >
            {previousPage ? (
              <Link
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                href={pageLink(previousPage)}
              >
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm text-zinc-600">
              Page {leaderboard.page} of {leaderboard.totalPages}
            </span>
            {nextPage ? (
              <Link
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                href={pageLink(nextPage)}
              >
                Next
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </main>
  );
}
