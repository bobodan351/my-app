import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { SyncOfficialAnswersInput } from "@/lib/validations/official-answer";

type StartAttemptInput = {
  testId: string;
  userId: string;
};

const testSelect = {
  id: true,
  title: true,
  status: true,
  publishedAt: true,
  timeLimitMinutes: true,
  fullTimeWindowMinutes: true,
  questions: {
    orderBy: { displayOrder: "asc" },
    select: {
      id: true,
      questionText: true,
      displayOrder: true,
      marks: true,
      imageId: true,
      options: {
        orderBy: { displayOrder: "asc" },
        select: {
          id: true,
          label: true,
          text: true,
          displayOrder: true,
        },
      },
    },
  },
} satisfies Prisma.TestSelect;

const attemptSelect = {
  id: true,
  status: true,
  startedAt: true,
  expiresAt: true,
  answers: {
    select: {
      questionId: true,
      selectedOptionId: true,
    },
  },
} satisfies Prisma.OfficialAttemptSelect;

export async function startOrResumeOfficialAttempt(input: StartAttemptInput) {
  const test = await db.test.findUnique({
    where: { id: input.testId },
    select: testSelect,
  });

  if (!test) {
    throw new OfficialAttemptError("Test not found", 404);
  }

  const existingAttempt = await db.officialAttempt.findUnique({
    where: {
      userId_testId: {
        userId: input.userId,
        testId: test.id,
      },
    },
    select: attemptSelect,
  });

  if (test.status !== "PUBLISHED" || !test.publishedAt) {
    if (existingAttempt?.status === "IN_PROGRESS") {
      await db.officialAttempt.update({
        where: { id: existingAttempt.id },
        data: {
          status: "INVALIDATED",
          invalidationReason:
            test.status === "ARCHIVED" ? "ARCHIVED" : "UNPUBLISHED",
        },
      });
    }

    throw new OfficialAttemptError(
      "Test is not available for official attempts",
      409,
    );
  }

  if (test.questions.length === 0) {
    throw new OfficialAttemptError("Test has no questions", 409);
  }

  const now = new Date();
  const sharedCutoff = new Date(
    test.publishedAt.getTime() +
      (test.fullTimeWindowMinutes + test.timeLimitMinutes) * 60_000,
  );

  if (existingAttempt) {
    if (
      existingAttempt.status === "IN_PROGRESS" &&
      existingAttempt.expiresAt > now
    ) {
      return {
        attempt: existingAttempt,
        test,
        created: false,
      };
    }

    if (
      existingAttempt.status === "IN_PROGRESS" &&
      existingAttempt.expiresAt <= now
    ) {
      await db.officialAttempt.update({
        where: { id: existingAttempt.id },
        data: { status: "EXPIRED" },
      });

      throw new OfficialAttemptError("Official attempt has expired", 409);
    }

    throw new OfficialAttemptError(
      "An official attempt for this test has already been used",
      409,
    );
  }

  if (sharedCutoff <= now) {
    throw new OfficialAttemptError("The official test window has closed", 409);
  }

  const personalDeadline = new Date(
    now.getTime() + test.timeLimitMinutes * 60_000,
  );
  const expiresAt =
    personalDeadline < sharedCutoff ? personalDeadline : sharedCutoff;

  try {
    const attempt = await db.officialAttempt.create({
      data: {
        userId: input.userId,
        testId: test.id,
        status: "IN_PROGRESS",
        startedAt: now,
        expiresAt,
      },
      select: attemptSelect,
    });

    return {
      attempt,
      test,
      created: true,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const racedAttempt = await db.officialAttempt.findUnique({
        where: {
          userId_testId: {
            userId: input.userId,
            testId: test.id,
          },
        },
        select: attemptSelect,
      });

      if (
        racedAttempt?.status === "IN_PROGRESS" &&
        racedAttempt.expiresAt > new Date()
      ) {
        return {
          attempt: racedAttempt,
          test,
          created: false,
        };
      }

      throw new OfficialAttemptError(
        "An official attempt for this test has already been used",
        409,
      );
    }

    throw error;
  }
}

type SyncOfficialAnswersInputWithOwner = SyncOfficialAnswersInput & {
  attemptId: string;
  userId: string;
};

export async function syncOfficialAnswers(
  input: SyncOfficialAnswersInputWithOwner,
) {
  return db.$transaction(async (tx) => {
    const attempt = await tx.officialAttempt.findUnique({
      where: { id: input.attemptId },
      select: {
        id: true,
        userId: true,
        status: true,
        expiresAt: true,
        test: {
          select: {
            questions: {
              select: {
                id: true,
                options: {
                  select: { id: true },
                },
              },
            },
          },
        },
      },
    });

    if (!attempt || attempt.userId !== input.userId) {
      throw new OfficialAttemptError("Attempt not found", 404);
    }

    if (attempt.status !== "IN_PROGRESS") {
      throw new OfficialAttemptError(
        "This official attempt is no longer in progress",
        409,
      );
    }

    if (attempt.expiresAt <= new Date()) {
      await tx.officialAttempt.update({
        where: { id: attempt.id },
        data: { status: "EXPIRED" },
      });
      throw new OfficialAttemptError("Official attempt has expired", 409);
    }

    const questions = new Map(
      attempt.test.questions.map((question) => [
        question.id,
        new Set(question.options.map((option) => option.id)),
      ]),
    );

    for (const answer of input.answers) {
      const validOptionIds = questions.get(answer.questionId);

      if (!validOptionIds) {
        throw new OfficialAttemptError(
          "Question does not belong to this attempt",
          400,
        );
      }

      if (
        answer.selectedOptionId !== null &&
        !validOptionIds.has(answer.selectedOptionId)
      ) {
        throw new OfficialAttemptError(
          "Selected option does not belong to this question",
          400,
        );
      }

      await tx.officialAnswer.upsert({
        where: {
          attemptId_questionId: {
            attemptId: attempt.id,
            questionId: answer.questionId,
          },
        },
        create: {
          attemptId: attempt.id,
          questionId: answer.questionId,
          selectedOptionId: answer.selectedOptionId,
        },
        update: {
          selectedOptionId: answer.selectedOptionId,
        },
      });
    }

    return { saved: input.answers.length };
  });
}

export class OfficialAttemptError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409,
  ) {
    super(message);
    this.name = "OfficialAttemptError";
  }
}
