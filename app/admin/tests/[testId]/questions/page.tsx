import { auth } from "@/auth";
import { db } from "@/lib/db";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import QuestionEditor, { type EditableQuestion } from "./question-editor";

export const instant = false;

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"] as const;

function toOptionLabel(label: string): (typeof OPTION_LABELS)[number] {
  if (!OPTION_LABELS.includes(label as (typeof OPTION_LABELS)[number])) {
    throw new Error(`Unexpected stored question option label: ${label}`);
  }
  return label as (typeof OPTION_LABELS)[number];
}

type PageProps = {
  params: Promise<{ testId: string }>;
};

export default async function EditTestQuestionsPage({ params }: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect(
      `/signin?callbackUrl=${encodeURIComponent("/admin/tests/" + (await params).testId + "/questions")}`,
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
            You cannot edit test questions with this account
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
      status: true,
      publishedAt: true,
      questions: {
        orderBy: { displayOrder: "asc" },
        select: {
          questionText: true,
          correctOptionLabel: true,
          marks: true,
          imageId: true,
          explanation: true,
          options: {
            orderBy: { displayOrder: "asc" },
            select: { label: true, text: true },
          },
        },
      },
    },
  });

  if (!test) {
    notFound();
  }

  if (
    test.status === "PUBLISHED" ||
    (test.status === "ARCHIVED" && test.publishedAt !== null)
  ) {
    return (
      <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
        <div className="mx-auto max-w-4xl">
          <header className="mb-8">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
              SSBTFF · Admin
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
              Test published
            </h1>
            <p className="mt-2 text-lg text-zinc-700">{test.title}</p>
            <p className="mt-2 text-sm text-zinc-600">
              This test is available to students. Here is the published question
              set for your review.
            </p>
            <Link
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
              href="/admin/leaderboards"
            >
              All leaderboards
            </Link>
            <Link
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white transition hover:bg-indigo-800"
              href={`/admin/tests/${encodeURIComponent(test.id)}/leaderboard`}
            >
              View student leaderboard
            </Link>
          </header>

          <ol className="space-y-5">
            {test.questions.map((question, index) => (
              <li
                className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8"
                key={`${index}-${question.questionText}`}
              >
                <h2 className="font-semibold text-zinc-950">
                  {index + 1}. {question.questionText}
                </h2>
                <p className="mt-2 text-sm text-zinc-600">
                  {question.marks} mark{question.marks === 1 ? "" : "s"}
                </p>
                <ul className="mt-4 space-y-2">
                  {question.options.map((option) => (
                    <li
                      className={`rounded-xl px-4 py-3 text-sm ${
                        option.label === question.correctOptionLabel
                          ? "bg-emerald-50 font-medium text-emerald-900 ring-1 ring-emerald-200"
                          : "bg-zinc-50 text-zinc-700"
                      }`}
                      key={option.label}
                    >
                      <span className="mr-2 font-semibold">
                        {option.label}.
                      </span>
                      {option.text}
                      {option.label === question.correctOptionLabel && (
                        <span className="ml-2 text-xs font-semibold uppercase tracking-wide">
                          Correct answer
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {question.explanation && (
                  <p className="mt-4 border-t border-zinc-100 pt-4 text-sm leading-6 text-zinc-600">
                    <span className="font-semibold text-zinc-800">
                      Explanation:{" "}
                    </span>
                    {question.explanation}
                  </p>
                )}
              </li>
            ))}
          </ol>

          <Link
            className="mt-8 inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white transition hover:bg-indigo-800"
            href="/"
          >
            View test list
          </Link>
        </div>
      </main>
    );
  }

  if (test.status !== "DRAFT") {
    return (
      <main className="mx-auto min-h-screen w-full max-w-3xl px-6 py-16">
        <section className="rounded-3xl border border-amber-200 bg-amber-50 p-8">
          <h1 className="text-2xl font-semibold text-amber-950">
            This test can no longer be edited
          </h1>
          <p className="mt-3 text-amber-900">
            Only draft tests can have their questions changed.
          </p>
        </section>
      </main>
    );
  }

  const initialQuestions: EditableQuestion[] = test.questions.map(
    (question) => ({
      ...question,
      correctOptionLabel: toOptionLabel(question.correctOptionLabel),
      options: question.options.map((option) => ({
        label: toOptionLabel(option.label),
        text: option.text,
      })),
    }),
  );

  return (
    <QuestionEditor
      testId={test.id}
      testTitle={test.title}
      initialQuestions={initialQuestions}
    />
  );
}
