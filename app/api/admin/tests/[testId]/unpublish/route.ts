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
      return Response.json({ error: "Test not found" }, { status: 404 });
    }
    if (test.status !== "PUBLISHED") {
      return Response.json({ error: "Test is not published" }, { status: 409 });
    }
    const draftTest = await db.test.update({
      where: {
        id: testId,
      },
      data: {
        status: "DRAFT",
        publishedAt: null,
      },
    });
    return Response.json(draftTest, { status: 200 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
