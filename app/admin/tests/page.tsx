import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getAdminLeaderboardTestOptions } from "@/services/leaderboard.service";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import ArchiveTestButton from "./archive-test-button";
import DeleteTestButton from "./delete-test-button";
import RestoreTestButton from "./restore-test-button";
import UnpublishTestButton from "./unpublish-test-button";

export const instant = false;

type PageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

function parsePage(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : (value ?? "1"));
  return Number.isInteger(page) && page >= 1 && page <= 100_000 ? page : 1;
}

function pageHref(page: number) {
  return page === 1 ? "/admin/tests" : `/admin/tests?page=${page}`;
}

export default async function AdminTestsPage({ searchParams }: PageProps) {
  await connection();
  const session = await auth();
  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Fadmin%2Ftests");
  }
  if (session.user.role !== "ADMIN") {
    redirect("/");
  }

  const query = await searchParams;
  const tests = await getAdminLeaderboardTestOptions(parsePage(query.page));
  const testIds = tests.tests.map((test) => test.id);
  const attemptCounts =
    testIds.length === 0
      ? []
      : await db.officialAttempt.groupBy({
          by: ["testId"],
          where: { testId: { in: testIds } },
          _count: { _all: true },
        });
  const attemptCountByTestId = new Map(
    attemptCounts.map((row) => [row.testId, row._count._all]),
  );
  const activeTests = tests.tests.filter((test) => test.status !== "ARCHIVED");
  const archivedTests = tests.tests.filter(
    (test) => test.status === "ARCHIVED",
  );
  const previousPage = tests.page > 1 ? tests.page - 1 : null;
  const nextPage = tests.page < tests.totalPages ? tests.page + 1 : null;

  function renderTest(test: (typeof tests.tests)[number]) {
    const archived = test.status === "ARCHIVED";
    const reviewHref = `/admin/tests/${encodeURIComponent(test.id)}/questions`;
    const leaderboardHref = `/admin/tests/${encodeURIComponent(test.id)}/leaderboard`;

    return (
      <li
        className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
        key={test.id}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-indigo-700">
              {test.subject.name}
            </p>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                archived
                  ? "bg-zinc-100 text-zinc-700"
                  : test.status === "PUBLISHED"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
              }`}
            >
              {test.status.toLowerCase()}
            </span>
          </div>
          <h2 className="mt-1 truncate text-lg font-semibold text-zinc-950">
            {test.title}
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            {test._count.questions} questions · {test._count.officialAttempts}{" "}
            official submissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {test.status === "DRAFT" && (
            <Link
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
              href={`/admin/tests/${encodeURIComponent(test.id)}/edit`}
            >
              Edit details
            </Link>
          )}
          {!(archived && !test.publishedAt) ? (
            <Link
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
              href={reviewHref}
            >
              {test.status === "DRAFT" ? "Edit questions" : "Review"}
            </Link>
          ) : (
            <span className="text-sm text-zinc-500">Archived draft</span>
          )}
          {test._count.officialAttempts > 0 && (
            <Link
              className="rounded-lg border border-indigo-300 px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
              href={leaderboardHref}
            >
              Leaderboard
            </Link>
          )}
          {test.status === "PUBLISHED" && (
            <UnpublishTestButton testId={test.id} title={test.title} />
          )}
          {!archived && (
            <ArchiveTestButton testId={test.id} title={test.title} />
          )}
          {archived && (
            <>
              <RestoreTestButton testId={test.id} title={test.title} />
              <DeleteTestButton
                hasAttempts={(attemptCountByTestId.get(test.id) ?? 0) > 0}
                testId={test.id}
                title={test.title}
              />
            </>
          )}
        </div>
      </li>
    );
  }

  return (
    <main className="min-h-[70vh] px-4 py-10 sm:px-6 lg:py-14">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
              Admin workspace
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
              Manage tests
            </h1>
            <p className="mt-2 max-w-2xl text-zinc-600">
              Review drafts, manage published tests, and archive tests without
              deleting student results or leaderboard history.
            </p>
          </div>
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white hover:bg-indigo-800"
            href="/admin/tests/new"
          >
            Create a test
          </Link>
        </header>

        {tests.totalTests === 0 ? (
          <section className="rounded-3xl border border-dashed border-zinc-300 bg-white p-10 text-center">
            <h2 className="text-xl font-semibold text-zinc-950">
              No tests created yet
            </h2>
            <p className="mt-2 text-zinc-600">
              Create a draft to add questions and publish your first test.
            </p>
          </section>
        ) : (
          <div className="space-y-7">
            <section className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
              <div className="border-b border-zinc-100 px-5 py-4 sm:px-6">
                <h2 className="font-semibold text-zinc-950">Active tests</h2>
              </div>
              {activeTests.length === 0 ? (
                <p className="p-6 text-sm text-zinc-600">
                  There are no active tests on this page.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {activeTests.map(renderTest)}
                </ul>
              )}
            </section>

            {archivedTests.length > 0 && (
              <section className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
                <div className="border-b border-zinc-100 px-5 py-4 sm:px-6">
                  <h2 className="font-semibold text-zinc-950">
                    Archived tests
                  </h2>
                </div>
                <ul className="divide-y divide-zinc-100">
                  {archivedTests.map(renderTest)}
                </ul>
              </section>
            )}
          </div>
        )}

        {(previousPage || nextPage) && (
          <nav
            aria-label="Test management pages"
            className="mt-6 flex items-center justify-between"
          >
            {previousPage ? (
              <Link
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                href={pageHref(previousPage)}
              >
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm text-zinc-600">
              Page {tests.page} of {tests.totalPages}
            </span>
            {nextPage ? (
              <Link
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-50"
                href={pageHref(nextPage)}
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
