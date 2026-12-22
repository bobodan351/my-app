import { AuthorizationError, requireUser } from "@/modules/auth/authorization";
import {
  OfficialAttemptError,
  startPracticeAttempt,
} from "@/services/official-attempt.service";

type RouteContext = {
  params: Promise<{ testId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    if (user.role !== "STUDENT") {
      throw new AuthorizationError("Forbidden", 403);
    }

    const { testId } = await context.params;
    if (!testId || testId.length > 100) {
      return Response.json({ error: "Invalid test ID" }, { status: 400 });
    }

    const result = await startPracticeAttempt({
      testId,
      userId: user.id,
    });

    return Response.json(
      {
        attempt: {
          id: result.attempt.id,
          kind: result.attempt.kind,
          status: result.attempt.status,
          startedAt: result.attempt.startedAt,
          expiresAt: result.attempt.expiresAt,
        },
        test: result.test,
        answers: result.attempt.answers,
      },
      { status: result.created ? 201 : 200 },
    );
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
