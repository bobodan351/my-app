import { requireAdmin, AuthorizationError } from "@/modules/auth/authorization";
import {
  saveQuestion,
  QuestionServiceError,
} from "@/services/question.service";
import { QuestionOutputSchema } from "@/lib/validations/question";
import { invalidatePublishedTests } from "@/lib/published-tests";
export async function POST(
  request: Request,
  context: {
    params: Promise<{ testId: string }>;
  },
) {
  try {
    await requireAdmin();
    const { testId } = await context.params;
    const contentLength = request.headers.get("content-length");
    if (!testId || testId.length > 100) {
      return Response.json({ error: "Invalid test ID" }, { status: 400 });
    }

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
    const validation = QuestionOutputSchema.safeParse(body);
    if (!validation.success) {
      return Response.json(
        { error: validation.error.flatten().fieldErrors },
        { status: 400 },
      );
    }
    const savedQuestions = await saveQuestion({
      testId,
      questionData: validation.data,
    });
    invalidatePublishedTests()
    return Response.json(savedQuestions, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof QuestionServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
