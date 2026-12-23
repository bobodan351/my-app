import { db } from "@/lib/db";

type CreateTestInput = {
  title: string;
  subjectId: string;
  timeLimitMinutes: number;
  fullTimeWindowMinutes: number;
  resultReleasePolicy: "AFTER_WINDOW_CLOSE" | "IMMEDIATE";
  questionCount?: number | null;
};

export async function createTest(input: CreateTestInput) {
  return db.test.create({
    data: {
      title: input.title,
      subjectId: input.subjectId,
      timeLimitMinutes: input.timeLimitMinutes,
      fullTimeWindowMinutes: input.fullTimeWindowMinutes,
      resultReleasePolicy: input.resultReleasePolicy,
      questionCount: input.questionCount ?? null,
    },
  });
}

export class TestServiceError extends Error {
  constructor(
    message: string,
    public status: 404 | 409,
  ) {
    super(message);
    this.name = "TestServiceError";
  }
}

export async function updateTestDraft(testId: string, input: CreateTestInput) {
  return db.$transaction(async (tx) => {
    const test = await tx.test.findUnique({
      where: { id: testId },
      select: {
        id: true,
        status: true,
        _count: { select: { questions: true } },
      },
    });

    if (!test) {
      throw new TestServiceError("Test not found", 404);
    }
    if (test.status !== "DRAFT") {
      throw new TestServiceError("Only draft tests can be edited", 409);
    }
    if (
      input.questionCount !== null &&
      input.questionCount !== undefined &&
      input.questionCount > test._count.questions
    ) {
      throw new TestServiceError(
        "The configured questions per student exceeds the saved question bank",
        409,
      );
    }

    const updated = await tx.test.updateMany({
      where: { id: testId, status: "DRAFT" },
      data: {
        title: input.title,
        subjectId: input.subjectId,
        timeLimitMinutes: input.timeLimitMinutes,
        fullTimeWindowMinutes: input.fullTimeWindowMinutes,
        resultReleasePolicy: input.resultReleasePolicy,
        questionCount: input.questionCount ?? null,
      },
    });

    if (updated.count !== 1) {
      throw new TestServiceError("Only draft tests can be edited", 409);
    }

    return tx.test.findUniqueOrThrow({ where: { id: testId } });
  });
}
