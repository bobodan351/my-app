import { auth } from "@/auth";
import { getPublishedTests } from "@/lib/published-tests";
import Link from "next/link";
import { connection } from "next/server";

export const instant = false;

export default async function Home() {
  await connection();
  const session = await auth();

  if (!session?.user) {
    return (
      <main className="min-h-screen bg-zinc-50 px-4 py-16 sm:px-6">
        <section className="mx-auto max-w-3xl rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-sm sm:p-12">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            Test Driller
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-zinc-950">
            Practice with confidence
          </h1>
          <p className="mx-auto mt-4 max-w-xl leading-7 text-zinc-600">
            Sign in with your student account to see the tests available to you.
          </p>
          <Link
            className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-indigo-700 px-6 py-3 font-semibold text-white transition hover:bg-indigo-800 focus:outline-none focus:ring-4 focus:ring-indigo-200"
            href="/api/auth/signin?callbackUrl=%2F"
          >
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  if (session.user.role !== "STUDENT") {
    return (
      <main className="min-h-screen bg-zinc-50 px-4 py-16 sm:px-6">
        <section className="mx-auto max-w-3xl rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm sm:p-12">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            Test Driller
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-zinc-950">
            Student test list
          </h1>
          <p className="mt-3 leading-7 text-zinc-600">
            Sign in with a student account to see available tests.
          </p>
          {session.user.role === "ADMIN" && (
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white transition hover:bg-indigo-800"
                href="/admin/tests/new"
              >
                Create a test
              </Link>
              <Link
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-indigo-300 bg-white px-5 py-2.5 font-semibold text-indigo-800 transition hover:bg-indigo-50"
                href="/admin/leaderboards"
              >
                View leaderboards
              </Link>
            </div>
          )}
        </section>
      </main>
    );
  }

  const tests = await getPublishedTests();

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-5xl">
        <header className="mb-10">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            Test Driller
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-zinc-950">
            Available tests
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-zinc-600">
            Choose a published test to prepare for your next assessment.
          </p>
        </header>

        {tests.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
            <h2 className="text-xl font-semibold text-zinc-950">
              No tests available yet
            </h2>
            <p className="mt-2 text-zinc-600">
              Published tests will appear here when they are ready.
            </p>
          </section>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {tests.map((test) => (
              <li
                className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7"
                key={test.id}
              >
                <p className="text-sm font-semibold text-indigo-700">
                  {test.subject.name}
                </p>
                <h2 className="mt-2 text-xl font-semibold text-zinc-950">
                  {test.title}
                </h2>
                <p className="mt-2 text-sm text-zinc-600">
                  {test.status === "ARCHIVED"
                    ? "Practice library"
                    : "Published test"}
                </p>
                <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-zinc-100 pt-5">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                      Questions
                    </dt>
                    <dd className="mt-1 font-semibold text-zinc-900">
                      {test._count.questions}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                      Time allowed
                    </dt>
                    <dd className="mt-1 font-semibold text-zinc-900">
                      {test.timeLimitMinutes} minutes
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                      Test window
                    </dt>
                    <dd className="mt-1 font-semibold text-zinc-900">
                      {test.fullTimeWindowMinutes} minutes
                    </dd>
                  </div>
                </dl>
                <Link
                  className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white transition hover:bg-indigo-800"
                  href={`/tests/${encodeURIComponent(test.id)}`}
                >
                  Open test
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
