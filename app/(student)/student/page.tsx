import { auth } from "@/auth";
import { getPublishedTests } from "@/lib/published-tests";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";

export const instant = false;

export default async function StudentDashboardPage() {
  await connection();
  const session = await auth();
  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Fstudent");
  }
  if (session.user.role !== "STUDENT") {
    redirect("/admin/tests");
  }

  const tests = await getPublishedTests();
  return (
    <main className="min-h-[70vh] px-4 py-10 sm:px-6 lg:py-14">
      <div className="mx-auto max-w-6xl">
        <header className="mb-9">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
            Student workspace
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
            Your tests
          </h1>
          <p className="mt-2 max-w-2xl text-zinc-600">
            Choose a published assessment or continue practising from the
            available test library.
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
                className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-7"
                key={test.id}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-indigo-700">
                    {test.subject.name}
                  </p>
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
                    {test.status === "ARCHIVED"
                      ? "Practice library"
                      : "Published"}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-semibold text-zinc-950">
                  {test.title}
                </h2>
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
