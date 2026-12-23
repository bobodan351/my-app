import { auth } from "@/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export const instant = false;

export default async function StudentResultsPage() {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Fstudent%2Fresults");
  }
  if (session.user.role !== "STUDENT") {
    redirect("/");
  }

  const attempts = await db.officialAttempt.findMany({
    where: {
      userId: session.user.id,
      status: { in: ["SUBMITTED", "EXPIRED", "INVALIDATED"] },
    },
    orderBy: [{ startedAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      kind: true,
      status: true,
      startedAt: true,
      submittedAt: true,
      expiresAt: true,
      score: true,
      totalMarks: true,
      invalidationReason: true,
      test: {
        select: {
          id: true,
          title: true,
          subject: { select: { name: true } },
        },
      },
    },
  });

  const rows = attempts.map((attempt) => {
    const submittedAt = attempt.submittedAt ?? attempt.expiresAt;
    const percentage =
      attempt.totalMarks && attempt.totalMarks > 0 && attempt.score !== null
        ? Math.round((attempt.score / attempt.totalMarks) * 100)
        : null;
    return {
      ...attempt,
      submittedAt,
      percentage,
      timeTakenSeconds: Math.max(
        0,
        Math.floor((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000),
      ),
    };
  });

  const officialCount = rows.filter((row) => row.kind === "OFFICIAL").length;
  const practiceCount = rows.filter((row) => row.kind === "PRACTICE").length;

  return (
    <main className="min-h-[70vh] px-4 py-10 sm:px-6 lg:py-14">
      <div className="mx-auto max-w-5xl">
        <header className="mb-9">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
            Student workspace
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
            My results
          </h1>
          <p className="mt-2 max-w-2xl text-zinc-600">
            {rows.length} completed {rows.length === 1 ? "attempt" : "attempts"}{" "}
            — {officialCount} official, {practiceCount} practice.
          </p>
        </header>

        {rows.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
            <h2 className="text-xl font-semibold text-zinc-950">
              No results yet
            </h2>
            <p className="mt-2 text-zinc-600">
              Completed official and practice attempts will appear here.
            </p>
            <Link
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white transition hover:bg-indigo-800"
              href="/student"
            >
              Browse tests
            </Link>
          </section>
        ) : (
          <ul className="space-y-4">
            {rows.map((row) => (
              <li
                className="flex flex-col gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
                key={row.id}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-indigo-700">
                      {row.test.subject.name}
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        row.kind === "OFFICIAL"
                          ? "bg-indigo-100 text-indigo-800"
                          : "bg-zinc-100 text-zinc-700"
                      }`}
                    >
                      {row.kind === "OFFICIAL" ? "Official" : "Practice"}
                    </span>
                    {row.status === "INVALIDATED" && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                        Invalidated
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 truncate text-lg font-semibold text-zinc-950">
                    {row.test.title}
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    {row.status === "INVALIDATED"
                      ? "Attempt invalidated when the test was unpublished or archived."
                      : `Submitted ${row.submittedAt.toLocaleString()} · ${Math.floor(
                          row.timeTakenSeconds / 60,
                        )}:${String(row.timeTakenSeconds % 60).padStart(2, "0")}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {row.percentage !== null && row.score !== null && (
                    <div className="text-right">
                      <p className="text-lg font-bold tabular-nums text-zinc-950">
                        {row.percentage}%
                      </p>
                      <p className="text-xs text-zinc-500">
                        {row.score} / {row.totalMarks} marks
                      </p>
                    </div>
                  )}
                  {row.status !== "INVALIDATED" && (
                    <Link
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-indigo-300 px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
                      href={`/attempts/${encodeURIComponent(row.id)}/result`}
                    >
                      View result
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
