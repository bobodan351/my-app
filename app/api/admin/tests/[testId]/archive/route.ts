import { requireAdmin, AuthorizationError } from "@/modules/auth/authorization";
import { db } from "@/lib/db";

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
      return Response.json({ error: "invalid testId" }, { status: 400 });
    }
    const test = await db.test.findUnique({
      where: {
        id: testId,
      },
    });
    if (!test) {
      return Response.json({ error: "test not found" }, { status: 404 });
    }
    if (test.status !== "PUBLISHED") {
      return Response.json(
        { error: "only published test can be archived" },
        { status: 409 },
      );
    }
    const archiveTest = await db.test.update({
      where: {
        id: testId,
      },
      data: {
        status: "ARCHIVED",
        archivedAt: new Date(),
      },
    });
    return Response.json(archiveTest, { status: 200 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
