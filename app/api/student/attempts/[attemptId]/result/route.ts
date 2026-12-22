import { AuthorizationError, requireUser } from "@/modules/auth/authorization";
import {
  getStudentAttemptResult,
  OfficialAttemptError,
} from "@/services/official-attempt.service";

type RouteContext = {
  params: Promise<{ attemptId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    if (user.role !== "STUDENT") {
      throw new AuthorizationError("Forbidden", 403);
    }

    const { attemptId } = await context.params;
    if (!attemptId || attemptId.length > 100) {
      return Response.json({ error: "Invalid attempt ID" }, { status: 400 });
    }

    const result = await getStudentAttemptResult({
      attemptId,
      userId: user.id,
    });

    return Response.json(result, {
      status: 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof OfficialAttemptError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
