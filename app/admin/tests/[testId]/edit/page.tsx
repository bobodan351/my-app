import { auth } from "@/auth";
import { db } from "@/lib/db";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import EditTestForm from "./edit-test-form";

export const instant = false;

type PageProps = {
  params: Promise<{ testId: string }>;
};

export default async function EditTestPage({ params }: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect(
      `/signin?callbackUrl=${encodeURIComponent("/admin/tests/" + (await params).testId + "/edit")}`,
    );
  }
  if (session.user.role !== "ADMIN") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-6 py-16">
        <section className="w-full rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-700">
            Admin access required
          </p>
          <h1 className="mt-3 text-3xl font-semibold text-zinc-950">
            You cannot edit tests with this account
          </h1>
        </section>
      </main>
    );
  }

  const { testId } = await params;
  const test = await db.test.findUnique({
    where: { id: testId },
    select: {
      id: true,
      title: true,
      subjectId: true,
      status: true,
      timeLimitMinutes: true,
      fullTimeWindowMinutes: true,
      questionCount: true,
      resultReleasePolicy: true,
    },
  });

  if (!test) {
    notFound();
  }

  const subjects = await db.subject.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  if (test.status !== "DRAFT") {
    return (
      <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
        <div className="mx-auto max-w-3xl">
          <Link
            className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
            href="/admin/tests"
          >
            ← Back to tests
          </Link>
          <section className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-8">
            <h1 className="text-2xl font-semibold text-amber-950">
              Only drafts can be edited
            </h1>
            <p className="mt-3 text-amber-900">
              To change published or archived test details, return it to draft
              first.
            </p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-3xl">
        <Link
          className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
          href="/admin/tests"
        >
          ← Back to tests
        </Link>
        <header className="mb-8 mt-6">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            SSBTFF · Admin
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Edit test details
          </h1>
          <p className="mt-2 text-lg text-zinc-700">{test.title}</p>
        </header>
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
          <EditTestForm test={test} subjects={subjects} />
        </section>
      </div>
    </main>
  );
}
