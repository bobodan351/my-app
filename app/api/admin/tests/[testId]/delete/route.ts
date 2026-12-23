import { requireAdmin, AuthorizationError } from "@/modules/auth/authorization";
import { db } from "@/lib/db";
import { invalidatePublishedTests } from "@/lib/published-tests";
import { Prisma } from "@prisma/client";

export async function DELETE(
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
      if (test.status !== "ARCHIVED") {
        return { kind: "conflict" as const };
      }

      const attemptCount = await tx.officialAttempt.count({
        where: { testId },
      });
      if (attemptCount > 0) {
        return { kind: "has-attempts" as const };
      }

      const deletion = await tx.test.deleteMany({
        where: { id: testId, status: "ARCHIVED" },
      });
      if (deletion.count !== 1) {
        return { kind: "conflict" as const };
      }

      return { kind: "success" as const };
    });

    if (result.kind === "not-found") {
      return Response.json({ error: "Test not found" }, { status: 404 });
    }
    if (result.kind === "conflict") {
      return Response.json(
        { error: "Only archived tests can be deleted" },
        { status: 409 },
      );
    }
    if (result.kind === "has-attempts") {
      return Response.json(
        { error: "Tests with student attempts cannot be deleted" },
        { status: 409 },
      );
    }

    invalidatePublishedTests();
    return Response.json({ deleted: true }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return Response.json(
        { error: "Tests with student attempts cannot be deleted" },
        { status: 409 },
      );
    }
    throw error;
  }
}
