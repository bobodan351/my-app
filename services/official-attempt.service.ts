import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { SyncOfficialAnswersInput } from "@/lib/validations/official-answer";

type StartAttemptInput = {
  testId: string;
  userId: string;
};

type SubmitOfficialAttemptInput = {
  attemptId: string;
  userId: string;
};

export function getSharedWindowEndsAt(test: {
  publishedAt: Date | null;
  fullTimeWindowMinutes: number;
  timeLimitMinutes: number;
}) {
  if (!test.publishedAt) {
    return null;
  }

  return new Date(
    test.publishedAt.getTime() +
      (test.fullTimeWindowMinutes + test.timeLimitMinutes) * 60_000,
  );
}

async function scoreSubmittedAttempt(
  tx: Prisma.TransactionClient,
  attemptId: string,
  submittedAt: Date,
) {
  const attempt = await tx.officialAttempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      test: {
        select: {
          questions: {
            select: {
              id: true,
              marks: true,
              correctOptionLabel: true,
            },
          },
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOption: { select: { label: true } },
        },
      },
    },
  });

  if (!attempt) {
    throw new OfficialAttemptError("Attempt not found", 404);
  }

  const selectedLabels = new Map(
    attempt.answers.map((answer) => [
      answer.questionId,
      answer.selectedOption?.label ?? null,
    ]),
  );
  const totalMarks = attempt.test.questions.reduce(
    (total, question) => total + question.marks,
    0,
  );
  const score = attempt.test.questions.reduce(
    (total, question) =>
      total +
      (selectedLabels.get(question.id) === question.correctOptionLabel
        ? question.marks
        : 0),
    0,
  );

  return tx.officialAttempt.update({
    where: { id: attemptId },
    data: { status: "SUBMITTED", submittedAt, score, totalMarks },
    select: {
      id: true,
      status: true,
      submittedAt: true,
      expiresAt: true,
      score: true,
      totalMarks: true,
    },
  });
}

export async function submitOfficialAttempt(input: SubmitOfficialAttemptInput) {
  return db.$transaction(async (tx) => {
    const now = new Date();
    const submissionClaim = await tx.officialAttempt.updateMany({
      where: {
        id: input.attemptId,
        userId: input.userId,
        status: "IN_PROGRESS",
      },
      data: { status: "SUBMITTED" },
    });

    if (submissionClaim.count === 1) {
      const attempt = await tx.officialAttempt.findUniqueOrThrow({
        where: { id: input.attemptId },
        select: { expiresAt: true },
      });
      const submittedAt = attempt.expiresAt < now ? attempt.expiresAt : now;
      return scoreSubmittedAttempt(tx, input.attemptId, submittedAt);
    }

    const existing = await tx.officialAttempt.findUnique({
      where: { id: input.attemptId },
      select: {
        id: true,
        userId: true,
        status: true,
        submittedAt: true,
        expiresAt: true,
        score: true,
        totalMarks: true,
      },
    });

    if (!existing || existing.userId !== input.userId) {
      throw new OfficialAttemptError("Attempt not found", 404);
    }

    if (existing.status === "SUBMITTED") {
      if (existing.score !== null && existing.totalMarks !== null) {
        return {
          id: existing.id,
          status: existing.status,
          submittedAt: existing.submittedAt,
          score: existing.score,
          totalMarks: existing.totalMarks,
        };
      }

      return scoreSubmittedAttempt(
        tx,
        input.attemptId,
        existing.submittedAt ?? now,
      );
    }

    if (existing.status === "EXPIRED") {
      return scoreSubmittedAttempt(
        tx,
        input.attemptId,
        existing.submittedAt ?? existing.expiresAt,
      );
    }

    throw new OfficialAttemptError(
      "This official attempt is no longer available for submission",
      409,
    );
  });
}

const testSelect = {
  id: true,
  title: true,
  status: true,
  publishedAt: true,
  timeLimitMinutes: true,
  fullTimeWindowMinutes: true,
  resultReleasePolicy: true,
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
  kind: true,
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

  const existingAttempt = await db.officialAttempt.findFirst({
    where: {
      userId: input.userId,
      testId: test.id,
      kind: "OFFICIAL",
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
  const sharedCutoff = getSharedWindowEndsAt(test);
  if (!sharedCutoff) {
    throw new OfficialAttemptError("Test is not available", 409);
  }

  if (existingAttempt) {
    if (
      existingAttempt.status === "IN_PROGRESS" &&
      existingAttempt.expiresAt.getTime() + 5_000 > now.getTime()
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
      await submitOfficialAttempt({
        attemptId: existingAttempt.id,
        userId: input.userId,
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
        kind: "OFFICIAL",
        officialKey: `${input.userId}:${test.id}`,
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
      const racedAttempt = await db.officialAttempt.findFirst({
        where: {
          userId: input.userId,
          testId: test.id,
          kind: "OFFICIAL",
        },
        select: attemptSelect,
      });

      if (
        racedAttempt?.status === "IN_PROGRESS" &&
        racedAttempt.expiresAt.getTime() + 5_000 > Date.now()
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

export async function startPracticeAttempt(input: StartAttemptInput) {
  const test = await db.test.findUnique({
    where: { id: input.testId },
    select: testSelect,
  });

  if (!test) {
    throw new OfficialAttemptError("Test not found", 404);
  }
  if (
    (test.status !== "PUBLISHED" && test.status !== "ARCHIVED") ||
    !test.publishedAt
  ) {
    throw new OfficialAttemptError("Test is not available for practice", 409);
  }
  if (test.questions.length === 0) {
    throw new OfficialAttemptError("Test has no questions", 409);
  }

  const now = new Date();
  const windowEndsAt = getSharedWindowEndsAt(test);
  if (!windowEndsAt || now < windowEndsAt) {
    throw new OfficialAttemptError(
      "Practice becomes available when the shared test window closes",
      409,
    );
  }

  const existingAttempt = await db.officialAttempt.findFirst({
    where: {
      userId: input.userId,
      testId: test.id,
      kind: "PRACTICE",
      status: "IN_PROGRESS",
    },
    orderBy: { startedAt: "desc" },
    select: attemptSelect,
  });

  if (existingAttempt && existingAttempt.expiresAt > now) {
    return { attempt: existingAttempt, test, created: false };
  }

  if (existingAttempt) {
    await submitOfficialAttempt({
      attemptId: existingAttempt.id,
      userId: input.userId,
    });
  }

  const attempt = await db.officialAttempt.create({
    data: {
      userId: input.userId,
      testId: test.id,
      kind: "PRACTICE",
      status: "IN_PROGRESS",
      startedAt: now,
      expiresAt: new Date(now.getTime() + test.timeLimitMinutes * 60_000),
    },
    select: attemptSelect,
  });

  return { attempt, test, created: true };
}

type SyncOfficialAnswersInputWithOwner = SyncOfficialAnswersInput & {
  attemptId: string;
  userId: string;
};

export async function syncOfficialAnswers(
  input: SyncOfficialAnswersInputWithOwner,
) {
  const result = await db.$transaction(async (tx) => {
    const ownership = await tx.officialAttempt.findUnique({
      where: { id: input.attemptId },
      select: { userId: true },
    });

    if (!ownership || ownership.userId !== input.userId) {
      throw new OfficialAttemptError("Attempt not found", 404);
    }

    const lock = await tx.officialAttempt.updateMany({
      where: {
        id: input.attemptId,
        userId: input.userId,
        status: "IN_PROGRESS",
      },
      data: { updatedAt: new Date() },
    });

    if (lock.count !== 1) {
      throw new OfficialAttemptError(
        "This official attempt is no longer in progress",
        409,
      );
    }

    const attempt = await tx.officialAttempt.findUniqueOrThrow({
      where: { id: input.attemptId },
      select: {
        id: true,
        expiresAt: true,
        test: {
          select: {
            questions: {
              select: {
                id: true,
                options: { select: { id: true } },
              },
            },
          },
        },
      },
    });

    if (attempt.expiresAt.getTime() + 5_000 < Date.now()) {
      const submittedAt = attempt.expiresAt;
      await tx.officialAttempt.update({
        where: { id: attempt.id },
        data: { status: "SUBMITTED", submittedAt },
      });
      const submission = await scoreSubmittedAttempt(
        tx,
        attempt.id,
        submittedAt,
      );
      return { kind: "expired" as const, submission };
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

    return { kind: "saved" as const, saved: input.answers.length };
  });

  if (result.kind === "expired") {
    throw new OfficialAttemptError(
      "The attempt deadline passed; saved answers were finalized",
      409,
    );
  }

  return { saved: result.saved };
}

export async function getStudentAttemptResult(
  input: SubmitOfficialAttemptInput,
) {
  let attempt = await db.officialAttempt.findFirst({
    where: { id: input.attemptId, userId: input.userId },
    select: {
      id: true,
      kind: true,
      status: true,
      startedAt: true,
      expiresAt: true,
      submittedAt: true,
      score: true,
      totalMarks: true,
      test: {
        select: {
          title: true,
          publishedAt: true,
          timeLimitMinutes: true,
          fullTimeWindowMinutes: true,
          resultReleasePolicy: true,
          questions: {
            orderBy: { displayOrder: "asc" },
            select: {
              id: true,
              questionText: true,
              displayOrder: true,
              correctOptionLabel: true,
              marks: true,
              explanation: true,
              options: {
                orderBy: { displayOrder: "asc" },
                select: { id: true, label: true, text: true },
              },
            },
          },
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOption: {
            select: { id: true, label: true, text: true },
          },
        },
      },
    },
  });

  if (!attempt) {
    throw new OfficialAttemptError("Attempt not found", 404);
  }

  const now = new Date();
  if (attempt.status === "EXPIRED") {
    await submitOfficialAttempt({
      attemptId: attempt.id,
      userId: input.userId,
    });
    attempt = await db.officialAttempt.findFirst({
      where: { id: input.attemptId, userId: input.userId },
      select: {
        id: true,
        kind: true,
        status: true,
        startedAt: true,
        expiresAt: true,
        submittedAt: true,
        score: true,
        totalMarks: true,
        test: {
          select: {
            title: true,
            publishedAt: true,
            timeLimitMinutes: true,
            fullTimeWindowMinutes: true,
            resultReleasePolicy: true,
            questions: {
              orderBy: { displayOrder: "asc" },
              select: {
                id: true,
                questionText: true,
                displayOrder: true,
                correctOptionLabel: true,
                marks: true,
                explanation: true,
                options: {
                  orderBy: { displayOrder: "asc" },
                  select: { id: true, label: true, text: true },
                },
              },
            },
          },
        },
        answers: {
          select: {
            questionId: true,
            selectedOption: {
              select: { id: true, label: true, text: true },
            },
          },
        },
      },
    });
  }

  if (!attempt) {
    throw new OfficialAttemptError("Attempt not found", 404);
  }

  if (
    attempt.status === "IN_PROGRESS" &&
    now.getTime() > attempt.expiresAt.getTime() + 5_000
  ) {
    await submitOfficialAttempt({
      attemptId: attempt.id,
      userId: input.userId,
    });
    attempt = await db.officialAttempt.findFirst({
      where: { id: input.attemptId, userId: input.userId },
      select: {
        id: true,
        kind: true,
        status: true,
        startedAt: true,
        expiresAt: true,
        submittedAt: true,
        score: true,
        totalMarks: true,
        test: {
          select: {
            title: true,
            publishedAt: true,
            timeLimitMinutes: true,
            fullTimeWindowMinutes: true,
            resultReleasePolicy: true,
            questions: {
              orderBy: { displayOrder: "asc" },
              select: {
                id: true,
                questionText: true,
                displayOrder: true,
                correctOptionLabel: true,
                marks: true,
                explanation: true,
                options: {
                  orderBy: { displayOrder: "asc" },
                  select: { id: true, label: true, text: true },
                },
              },
            },
          },
        },
        answers: {
          select: {
            questionId: true,
            selectedOption: {
              select: { id: true, label: true, text: true },
            },
          },
        },
      },
    });
  }

  if (!attempt || attempt.status !== "SUBMITTED") {
    throw new OfficialAttemptError("This attempt is still in progress", 409);
  }
  if (attempt.score === null || attempt.totalMarks === null) {
    throw new OfficialAttemptError(
      "The attempt result has not been finalized",
      409,
    );
  }

  const windowEndsAt = getSharedWindowEndsAt(attempt.test);
  const isReviewAvailable =
    attempt.kind === "PRACTICE" ||
    attempt.test.resultReleasePolicy === "IMMEDIATE" ||
    (windowEndsAt !== null && now >= windowEndsAt);
  const submittedAt = attempt.submittedAt ?? attempt.expiresAt;
  const metadata = {
    id: attempt.id,
    kind: attempt.kind,
    status: attempt.status,
    testTitle: attempt.test.title,
    submittedAt,
    score: attempt.score,
    totalMarks: attempt.totalMarks,
    percentage:
      attempt.totalMarks > 0
        ? Math.round((attempt.score / attempt.totalMarks) * 100)
        : 0,
    timeTakenSeconds: Math.max(
      0,
      Math.floor((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000),
    ),
    windowEndsAt,
    isReviewAvailable,
  };

  if (!isReviewAvailable) {
    return metadata;
  }

  const answersByQuestion = new Map(
    attempt.answers.map((answer) => [answer.questionId, answer.selectedOption]),
  );
  return {
    ...metadata,
    questions: attempt.test.questions.map((question) => {
      const selectedOption = answersByQuestion.get(question.id) ?? null;
      const correctOption =
        question.options.find(
          (option) => option.label === question.correctOptionLabel,
        ) ?? null;
      return {
        id: question.id,
        displayOrder: question.displayOrder,
        questionText: question.questionText,
        marks: question.marks,
        selectedOption,
        correctOption,
        isCorrect: selectedOption?.label === question.correctOptionLabel,
        explanation: question.explanation,
      };
    }),
  };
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
