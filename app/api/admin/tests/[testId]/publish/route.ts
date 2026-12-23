import { AuthorizationError, requireAdmin } from "@/modules/auth/authorization";
import { db } from "@/lib/db";
import { invalidatePublishedTests } from "@/lib/published-tests";

export async function POST(
  _request: Request,
  context: {
    params: Promise<{ testId: string }>;
  },
) {
  try {
    await requireAdmin();
    const { testId } = await context.params;
    if (!testId || testId.length > 100) {
      return Response.json({ error: "Test ID is required" }, { status: 400 });
    }
    const now = new Date();
    const result = await db.$transaction(async (tx) => {
      const test = await tx.test.findUnique({
        where: { id: testId },
        select: {
          status: true,
          firstPublishedAt: true,
          questionCount: true,
          _count: { select: { questions: true } },
        },
      });

      if (!test) {
        return { kind: "not-found" as const };
      }
      if (test.status !== "DRAFT") {
        return { kind: "conflict" as const };
      }
      if (test._count.questions === 0) {
        return { kind: "no-questions" as const };
      }
      if (
        test.questionCount !== null &&
        test.questionCount > test._count.questions
      ) {
        return { kind: "question-count-exceeds-bank" as const };
      }

      const publishResult = await tx.test.updateMany({
        where: {
          id: testId,
          status: "DRAFT",
        },
        data: {
          status: "PUBLISHED",
          publishedAt: now,
          firstPublishedAt: test.firstPublishedAt ?? now,
        },
      });

      if (publishResult.count !== 1) {
        return { kind: "conflict" as const };
      }

      const resumedAttempts = await tx.officialAttempt.updateMany({
        where: {
          testId,
          status: "INVALIDATED",
          invalidationReason: "UNPUBLISHED",
          expiresAt: { gt: now },
        },
        data: {
          status: "IN_PROGRESS",
          invalidationReason: null,
        },
      });

      await tx.officialAttempt.updateMany({
        where: {
          testId,
          status: "INVALIDATED",
          invalidationReason: "UNPUBLISHED",
          expiresAt: { lte: now },
        },
        data: {
          status: "EXPIRED",
          invalidationReason: null,
        },
      });

      const publishedTest = await tx.test.findUniqueOrThrow({
        where: { id: testId },
      });

      return {
        kind: "success" as const,
        test: publishedTest,
        resumedAttempts: resumedAttempts.count,
      };
    });

    if (result.kind === "not-found") {
      return Response.json({ error: "Test not found" }, { status: 404 });
    }
    if (result.kind === "no-questions") {
      return Response.json(
        { error: "Add and save at least one question before publishing" },
        { status: 409 },
      );
    }
    if (result.kind === "question-count-exceeds-bank") {
      return Response.json(
        {
          error:
            "The configured questions per student exceeds the saved question bank",
        },
        { status: 409 },
      );
    }
    if (result.kind === "conflict") {
      return Response.json(
        { error: "Only draft tests can be published" },
        { status: 409 },
      );
    }
    invalidatePublishedTests();

    return Response.json(
      {
        test: result.test,
        resumedAttempts: result.resumedAttempts,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error publishing test:", error);
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
