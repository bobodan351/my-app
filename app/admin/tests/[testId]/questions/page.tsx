import { auth } from "@/auth";
import { db } from "@/lib/db";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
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
    redirect("/api/auth/signin?callbackUrl=%2Fadmin%2Ftests%2Fnew");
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
      marks: 1,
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
