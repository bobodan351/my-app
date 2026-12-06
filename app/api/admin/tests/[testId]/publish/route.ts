import { AuthorizationError, requireAdmin } from "@/modules/auth/authorization";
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
      return Response.json({ error: "Test ID is required" }, { status: 400 });
    }
    const test = await db.test.findUnique({
      where: {
        id: testId,
      },
    });
    if (!test) {
      return Response.json({ error: "Test not found" }, { status: 404 });
    }
    if (test.status !== "DRAFT") {
      return Response.json(
        { error: "Only draft tests can be published" },
        { status: 409 },
      );
    }
    const now = new Date();
    const publishedTest = await db.test.update({
      where: {
        id: testId,
      },
      data: {
        status: "PUBLISHED",
        publishedAt:  now,
        firstPublishedAt: test.firstPublishedAt ?? now,
      },
    });
    return Response.json(publishedTest, { status: 200 });
  } catch (error) {
    console.error("Error publishing test:", error);
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
