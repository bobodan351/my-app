import { db } from "@/lib/db";
import type { QuestionOutput } from "@/lib/validations/question";

type SaveQuestionInput = {
  testId: string;
  questionData: QuestionOutput;
};
export async function saveQuestion({
  testId,
  questionData,
}: SaveQuestionInput) {
  return db.$transaction(async (tx) => {
    const test = await tx.test.findUnique({
      where: {
        id: testId,
      },
    });

    if (!test) {
      throw new QuestionServiceError("Test not found", 404);
    }
    if (test.status !== "DRAFT") {
      throw new QuestionServiceError("Only draft tests can be edited", 409);
    }
    await tx.question.deleteMany({
      where: {
        testId,
      },
    });

    const savedQuestions = [];

    for (const [questionIndex, question] of questionData.questions.entries()) {
      const savedQuestion = await tx.question.create({
        data: {
          testId: testId,
          questionText: question.questionText,
          correctOptionLabel: question.correctOptionLabel,
          marks: question.marks,
          imageId: question.imageId ?? null,
          explanation: question.explanation ?? null,
          displayOrder: questionIndex + 1,

          options: {
            create: question.options.map((option, optionIndex) => ({
              label: option.label,
              text: option.text,
              displayOrder: optionIndex + 1,
            })),
          },
        },
        include: {
          options: {
            orderBy: {
              displayOrder: "asc",
            },
          },
        },
      });

      savedQuestions.push(savedQuestion);
    }
    return savedQuestions;
  });
}
export class QuestionServiceError extends Error {
  constructor(
    message: string,
    public status: 404 | 409,
  ) {
    super(message);
  }
}
