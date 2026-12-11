import { requireUser, AuthorizationError } from "@/modules/auth/authorization";
import { SyncOfficialAnswersSchema } from "@/lib/validations/official-answer";
import {
  OfficialAttemptError,
  syncOfficialAnswers,
} from "@/services/official-attempt.service";

type RouteContext = {
  params: Promise<{ attemptId: string }>;
};

export async function PUT(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    if (user.role !== "STUDENT") {
      throw new AuthorizationError("Forbidden", 403);
    }

    const { attemptId } = await context.params;
    if (!attemptId || attemptId.length > 100) {
      return Response.json({ error: "Invalid attempt ID" }, { status: 400 });
    }

    const contentLength = request.headers.get("content-length");
    if (contentLength && Number(contentLength) > 1_000_000) {
      return Response.json(
        { error: "Request body is too large" },
        { status: 413 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const validation = SyncOfficialAnswersSchema.safeParse(body);
    if (!validation.success) {
      return Response.json(
        { error: validation.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const result = await syncOfficialAnswers({
      attemptId: attemptId,
      userId: user.id,
      answers: validation.data.answers,
    });

    return Response.json(result, { status: 200 });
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
