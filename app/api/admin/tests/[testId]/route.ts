import { AuthorizationError, requireAdmin } from "@/modules/auth/authorization";
import { updateTestSchema } from "@/lib/validations/test";
import { TestServiceError, updateTestDraft } from "@/services/test.service";
import { invalidatePublishedTests } from "@/lib/published-tests";
import { Prisma } from "@prisma/client";

type RouteContext = {
  params: Promise<{ testId: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { testId } = await context.params;
    if (!testId || testId.length > 100) {
      return Response.json({ error: "Invalid test ID" }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const validation = updateTestSchema.safeParse(body);
    if (!validation.success) {
      return Response.json(
        { error: validation.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const test = await updateTestDraft(testId, validation.data);
    invalidatePublishedTests();
    return Response.json({ test }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof TestServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return Response.json(
        { error: "A test with this title already exists for this subject" },
        { status: 409 },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return Response.json(
        { error: "The selected subject does not exist" },
        { status: 400 },
      );
    }
    throw error;
  }
}
