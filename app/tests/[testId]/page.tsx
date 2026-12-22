import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  getSharedWindowEndsAt,
  submitOfficialAttempt,
} from "@/services/official-attempt.service";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import AttemptLauncher from "./attempt-launcher";

export const instant = false;

type PageProps = {
  params: Promise<{ testId: string }>;
};

function getRequestTime() {
  return Date.now();
}

export default async function StudentTestPage({ params }: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/api/auth/signin?callbackUrl=%2F");
  }
  if (session.user.role !== "STUDENT") {
    redirect("/");
  }

  const { testId } = await params;
  const test = await db.test.findUnique({
    where: { id: testId },
    select: {
      id: true,
      title: true,
      status: true,
      publishedAt: true,
      timeLimitMinutes: true,
      fullTimeWindowMinutes: true,
      subject: { select: { name: true } },
      _count: { select: { questions: true } },
    },
  });

  if (!test || (test.status !== "PUBLISHED" && test.status !== "ARCHIVED")) {
    notFound();
  }

  const [foundOfficialAttempt, activePractice] = await Promise.all([
    db.officialAttempt.findFirst({
      where: {
        testId,
        userId: session.user.id,
        kind: "OFFICIAL",
      },
      select: { id: true, status: true, expiresAt: true },
    }),
    db.officialAttempt.findFirst({
      where: {
        testId,
        userId: session.user.id,
        kind: "PRACTICE",
        status: "IN_PROGRESS",
      },
      orderBy: { startedAt: "desc" },
      select: { id: true, expiresAt: true },
    }),
  ]);
  const windowEndsAt = getSharedWindowEndsAt(test);
  const now = getRequestTime();
  let officialAttempt = foundOfficialAttempt;
  if (
    officialAttempt?.status === "IN_PROGRESS" &&
    officialAttempt.expiresAt.getTime() + 5_000 < now
  ) {
    await submitOfficialAttempt({
      attemptId: officialAttempt.id,
      userId: session.user.id,
    });
    officialAttempt = await db.officialAttempt.findFirst({
      where: {
        testId,
        userId: session.user.id,
        kind: "OFFICIAL",
      },
      select: { id: true, status: true, expiresAt: true },
    });
  }
  const practiceAvailable =
    !!windowEndsAt &&
    now >= windowEndsAt.getTime() &&
    test._count.questions > 0;
  const officialAvailable =
    test.status === "PUBLISHED" &&
    !!windowEndsAt &&
    now < windowEndsAt.getTime() &&
    test._count.questions > 0 &&
    !officialAttempt;
  const officialInProgress =
    officialAttempt?.status === "IN_PROGRESS" &&
    officialAttempt.expiresAt.getTime() + 5_000 >= now;
  const officialExpired =
    officialAttempt?.status === "IN_PROGRESS" &&
    officialAttempt.expiresAt.getTime() + 5_000 < now;
  const officialSubmitted = officialAttempt?.status === "SUBMITTED";
  const practiceInProgress =
    activePractice !== null && activePractice.expiresAt.getTime() > now;
  const officialAttemptId = officialAttempt?.id;

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-3xl">
        <Link
          className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
          href="/"
        >
          ← All tests
        </Link>
        <section className="mt-6 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-9">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-700">
            {test.subject.name}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950">
            {test.title}
          </h1>
          <dl className="mt-7 grid gap-4 border-y border-zinc-100 py-5 sm:grid-cols-3">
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
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Shared window closes
              </dt>
              <dd className="mt-1 font-semibold text-zinc-900">
                {windowEndsAt?.toLocaleString() ?? "Unavailable"}
              </dd>
            </div>
          </dl>

          {test._count.questions === 0 ? (
            <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
              This test has no questions and cannot be started.
            </p>
          ) : practiceAvailable ? (
            <div className="mt-6">
              <div className="rounded-xl bg-indigo-50 p-4 text-sm leading-6 text-indigo-950">
                The shared test window is over. You can now take unlimited
                practice attempts. Practice scores do not change your official
                result or leaderboard position, and answer review is immediate.
              </div>
              <AttemptLauncher
                endpoint={`/api/student/tests/${encodeURIComponent(test.id)}/practice/start`}
                label={
                  practiceInProgress ? "Continue practice" : "Start practice"
                }
              />
              {officialSubmitted && officialAttemptId && (
                <Link
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-indigo-300 bg-white px-5 py-2.5 font-semibold text-indigo-800 hover:bg-indigo-50"
                  href={`/attempts/${encodeURIComponent(officialAttemptId)}/result`}
                >
                  View your official result
                </Link>
              )}
            </div>
          ) : officialInProgress ? (
            <AttemptLauncher
              endpoint={`/api/student/tests/${encodeURIComponent(test.id)}/attempts/start`}
              label="Continue official attempt"
            />
          ) : officialSubmitted && officialAttemptId ? (
            <Link
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-800"
              href={`/attempts/${encodeURIComponent(officialAttemptId)}/result`}
            >
              View your official result
            </Link>
          ) : officialExpired && officialAttemptId ? (
            <Link
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-800"
              href={`/attempts/${encodeURIComponent(officialAttemptId)}/result`}
            >
              Finalize and view your official result
            </Link>
          ) : officialAvailable ? (
            <div className="mt-6">
              <p className="text-sm leading-6 text-zinc-600">
                You have one official attempt. Your answers are saved as you
                work, and the server enforces the deadline.
              </p>
              <AttemptLauncher
                endpoint={`/api/student/tests/${encodeURIComponent(test.id)}/attempts/start`}
                label="Start official attempt"
              />
            </div>
          ) : (
            <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
              The official test window is closed. Practice will be available
              when the window-close time is reached.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
