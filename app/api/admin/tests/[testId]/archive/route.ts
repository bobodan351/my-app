import { requireAdmin, AuthorizationError } from "@/modules/auth/authorization";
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
      return Response.json({ error: "Invalid test ID" }, { status: 400 });
    }

    const result = await db.$transaction(async (tx) => {
      const test = await tx.test.findUnique({
        where: { id: testId },
        select: { id: true, status: true },
      });

      if (!test) {
        return { kind: "not-found" as const };
      }

      if (test.status === "ARCHIVED") {
        return { kind: "conflict" as const };
      }

      const updateResult = await tx.test.updateMany({
        where: { id: testId, status: { in: ["DRAFT", "PUBLISHED"] } },
        data: {
          status: "ARCHIVED",
          archivedAt: new Date(),
        },
      });

      if (updateResult.count !== 1) {
        return { kind: "conflict" as const };
      }

      const invalidated = await tx.officialAttempt.updateMany({
        where: {
          testId,
          status: "IN_PROGRESS",
        },
        data: {
          status: "INVALIDATED",
          invalidationReason: "ARCHIVED",
        },
      });

      const archivedTest = await tx.test.findUniqueOrThrow({
        where: { id: testId },
      });

      return {
        kind: "success" as const,
        test: archivedTest,
        invalidatedAttempts: invalidated.count,
      };
    });

    if (result.kind === "not-found") {
      return Response.json({ error: "Test not found" }, { status: 404 });
    }

    if (result.kind === "conflict") {
      return Response.json(
        { error: "This test is already archived or cannot be archived" },
        { status: 409 },
      );
    }
    invalidatePublishedTests();
    return Response.json(
      {
        test: result.test,
        invalidatedAttempts: result.invalidatedAttempts,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
