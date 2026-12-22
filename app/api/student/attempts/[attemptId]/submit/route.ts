import { AuthorizationError, requireUser } from "@/modules/auth/authorization";
import {
  OfficialAttemptError,
  submitOfficialAttempt,
} from "@/services/official-attempt.service";

type RouteContext = {
  params: Promise<{ attemptId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    if (user.role !== "STUDENT") {
      throw new AuthorizationError("Forbidden", 403);
    }

    const { attemptId } = await context.params;
    if (!attemptId || attemptId.length > 100) {
      return Response.json({ error: "Invalid attempt ID" }, { status: 400 });
    }

    const attempt = await submitOfficialAttempt({
      attemptId,
      userId: user.id,
    });

    return Response.json({ attempt }, { status: 200 });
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
