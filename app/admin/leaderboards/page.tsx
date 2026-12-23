import { auth } from "@/auth";
import {
  getAdminGeneralLeaderboard,
  getAdminLeaderboardTestOptions,
} from "@/services/leaderboard.service";
import {
  buildLeaderboardQueryString,
  parseLeaderboardFilters,
} from "@/lib/leaderboard-query";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export const instant = false;

type PageProps = {
  searchParams: Promise<{
    page?: string | string[];
    testsPage?: string | string[];
    q?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
};

function parsePage(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : (value ?? "1"));
  return Number.isInteger(page) && page >= 1 && page <= 100_000 ? page : 1;
}

function pageHref(page: number, testsPage: number, queryString: string) {
  const params = new URLSearchParams(queryString);
  if (page > 1) params.set("page", String(page));
  if (testsPage > 1) params.set("testsPage", String(testsPage));
  const query = params.toString();
  return `/admin/leaderboards${query ? `?${query}` : ""}`;
}

export default async function AdminLeaderboardsPage({
  searchParams,
}: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Fadmin%2Fleaderboards");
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

  const query = await searchParams;
  const page = parsePage(query.page);
  const testsPage = parsePage(query.testsPage);
  const parsedFilters = parseLeaderboardFilters({
    q: query.q,
    from: query.from,
    to: query.to,
  });
  const queryString = buildLeaderboardQueryString(parsedFilters);
  const [general, testOptions] = await Promise.all([
    getAdminGeneralLeaderboard(page, parsedFilters.filters),
    getAdminLeaderboardTestOptions(testsPage),
  ]);
  const previousGeneralPage = general.page > 1 ? general.page - 1 : null;
  const nextGeneralPage =
    general.page < general.totalPages ? general.page + 1 : null;
  const previousTestsPage = testOptions.page > 1 ? testOptions.page - 1 : null;
  const nextTestsPage =
    testOptions.page < testOptions.totalPages ? testOptions.page + 1 : null;
  const hasFilters = Boolean(
    parsedFilters.search || parsedFilters.from || parsedFilters.to,
  );
  const generalExportHref = `/api/admin/leaderboards/export${queryString ? `?${queryString}` : ""}`;

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-6xl">
        <Link
          className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
          href="/admin/tests/new"
        >
          ← Admin tools
        </Link>
        <header className="mb-9 mt-6">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
            SSBTFF · Admin
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Leaderboards
          </h1>
          <p className="mt-3 max-w-3xl leading-7 text-zinc-600">
            Rankings are visible only to admins and include submitted official
            attempts. Practice attempts never affect these results.
          </p>
        </header>

        <form
          action="/admin/leaderboards"
          className="mb-10 grid gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:grid-cols-[1.5fr_1fr_1fr_auto] sm:items-end"
          method="get"
        >
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="leaderboard-search"
            >
              Search students
            </label>
            <input
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              defaultValue={parsedFilters.search}
              id="leaderboard-search"
              name="q"
              placeholder="Name or email"
              type="search"
            />
          </div>
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="leaderboard-from"
            >
              Submitted from
            </label>
            <input
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              defaultValue={parsedFilters.from}
              id="leaderboard-from"
              name="from"
              type="date"
            />
          </div>
          <div>
            <label
              className="mb-2 block text-sm font-medium text-zinc-800"
              htmlFor="leaderboard-to"
            >
              Submitted to
            </label>
            <input
              className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              defaultValue={parsedFilters.to}
              id="leaderboard-to"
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
                href="/admin/leaderboards"
              >
                Clear
              </Link>
            )}
          </div>
        </form>

        <section className="mb-12">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-950">
                General leaderboard
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Ranked by average percentage, then tests completed, then total
                points.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-sm text-zinc-600">
                {general.totalStudents}{" "}
                {general.totalStudents === 1 ? "student" : "students"} with
                official results
              </p>
              <a
                className="rounded-xl border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
                href={generalExportHref}
              >
                Export CSV
              </a>
            </div>
          </div>

          {general.rows.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-zinc-300 bg-white p-8 text-center text-zinc-600">
              {hasFilters
                ? "No students match these filters."
                : "No official results yet. Rankings appear after students submit official attempts."}
            </div>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-600">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Rank</th>
                      <th className="px-5 py-4 font-semibold">Student</th>
                      <th className="px-5 py-4 font-semibold">Average score</th>
                      <th className="px-5 py-4 font-semibold">
                        Tests completed
                      </th>
                      <th className="px-5 py-4 font-semibold">Total points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {general.rows.map((row) => (
                      <tr key={row.userId}>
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
                          {row.averagePercentage}%
                        </td>
                        <td className="px-5 py-4 text-zinc-800">
                          {row.completedTests}
                        </td>
                        <td className="px-5 py-4 text-zinc-800">
                          {row.totalPoints}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(previousGeneralPage || nextGeneralPage) && (
            <nav
              aria-label="General leaderboard pages"
              className="mt-4 flex items-center justify-between"
            >
              {previousGeneralPage ? (
                <Link
                  className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                  href={pageHref(previousGeneralPage, testsPage, queryString)}
                >
                  Previous students
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-zinc-600">
                Page {general.page} of {general.totalPages}
              </span>
              {nextGeneralPage ? (
                <Link
                  className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                  href={pageHref(nextGeneralPage, testsPage, queryString)}
                >
                  Next students
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>

        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-zinc-950">
                Per-test leaderboards
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Choose a test to view its official student rankings.
              </p>
            </div>
            <p className="text-sm text-zinc-600">
              {testOptions.totalTests}{" "}
              {testOptions.totalTests === 1 ? "test" : "tests"}
            </p>
          </div>

          {testOptions.tests.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-zinc-300 bg-white p-8 text-center text-zinc-600">
              No tests have been created yet.
            </div>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {testOptions.tests.map((test) => (
                <li
                  className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"
                  key={test.id}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-indigo-700">
                        {test.subject.name}
                      </p>
                      <h3 className="mt-1 font-semibold text-zinc-950">
                        {test.title}
                      </h3>
                    </div>
                    <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-700">
                      {test.status.toLowerCase()}
                    </span>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <p className="text-sm text-zinc-600">
                      {test._count.officialAttempts} official submissions
                    </p>
                    <Link
                      className="inline-flex min-h-10 items-center justify-center rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
                      href={`/admin/tests/${encodeURIComponent(test.id)}/leaderboard`}
                    >
                      View leaderboard
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {(previousTestsPage || nextTestsPage) && (
            <nav
              aria-label="Per-test leaderboard options pages"
              className="mt-4 flex items-center justify-between"
            >
              {previousTestsPage ? (
                <Link
                  className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                  href={pageHref(page, previousTestsPage, queryString)}
                >
                  Previous tests
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-zinc-600">
                Page {testOptions.page} of {testOptions.totalPages}
              </span>
              {nextTestsPage ? (
                <Link
                  className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                  href={pageHref(page, nextTestsPage, queryString)}
                >
                  Next tests
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
