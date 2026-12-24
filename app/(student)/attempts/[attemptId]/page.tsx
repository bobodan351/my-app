import { auth } from "@/auth";
import { db } from "@/lib/db";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { applyAttemptQuestionOrder } from "@/services/official-attempt.service";
import AttemptRunner from "./attempt-runner";

export const instant = false;

type PageProps = {
  params: Promise<{ attemptId: string }>;
};

export default async function AttemptPage({ params }: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Fstudent");
  }
  if (session.user.role !== "STUDENT") {
    redirect("/");
  }

  const { attemptId } = await params;
  const attempt = await db.officialAttempt.findFirst({
    where: { id: attemptId, userId: session.user.id },
    select: {
      id: true,
      kind: true,
      status: true,
      startedAt: true,
      expiresAt: true,
      violationCount: true,
      questionOrder: true,
      optionOrder: true,
      test: {
        select: {
          title: true,
          questions: {
            orderBy: { displayOrder: "asc" },
            select: {
              id: true,
              questionText: true,
              displayOrder: true,
              marks: true,
              options: {
                orderBy: { displayOrder: "asc" },
                select: { id: true, label: true, text: true },
              },
            },
          },
        },
      },
      answers: {
        select: { questionId: true, selectedOptionId: true },
      },
    },
  });

  if (!attempt) {
    notFound();
  }
  if (attempt.status === "SUBMITTED") {
    redirect(`/attempts/${encodeURIComponent(attempt.id)}/result`);
  }
  if (attempt.status !== "IN_PROGRESS") {
    return (
      <main className="min-h-screen bg-zinc-50 px-4 py-16">
        <section className="mx-auto max-w-2xl rounded-3xl border border-amber-200 bg-white p-8">
          <h1 className="text-2xl font-semibold text-zinc-950">
            This attempt is no longer available
          </h1>
          <p className="mt-3 text-zinc-600">
            It may have been invalidated because the test was unpublished or
            archived.
          </p>
        </section>
      </main>
    );
  }

  const initialAnswers = Object.fromEntries(
    attempt.answers.map((answer) => [
      answer.questionId,
      answer.selectedOptionId,
    ]),
  );
  const test = applyAttemptQuestionOrder(attempt.test, attempt);

  return (
    <AttemptRunner
      attemptId={attempt.id}
      attemptKind={attempt.kind}
      expiresAt={attempt.expiresAt.toISOString()}
      initialAnswers={initialAnswers}
      initialViolationCount={attempt.violationCount}
      questions={test.questions}
      testTitle={test.title}
    />
  );
}
