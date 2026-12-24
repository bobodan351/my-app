import { Prisma } from "@prisma/client";
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { MAX_ATTEMPT_VIOLATIONS } from "@/lib/exam-guard";
import type { SyncOfficialAnswersInput } from "@/lib/validations/official-answer";

type StartAttemptInput = {
  testId: string;
  userId: string;
};

type SubmitOfficialAttemptInput = {
  attemptId: string;
  userId: string;
};

function shuffle<T>(values: T[]): T[] {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

function createAttemptSnapshot(test: {
  questionCount: number | null;
  questions: Array<{
    id: string;
    displayOrder: number;
    options: Array<{ id: string; label: string }>;
  }>;
}) {
  const shuffledQuestions = shuffle(test.questions);
  const selectedQuestions = shuffledQuestions.slice(
    0,
    test.questionCount ?? shuffledQuestions.length,
  );
  if (
    selectedQuestions.length !== (test.questionCount ?? test.questions.length)
  ) {
    throw new OfficialAttemptError(
      "The configured question count exceeds the question bank",
      409,
    );
  }

  const questionOrder = selectedQuestions.map((question) => question.id);
  const optionOrder: Prisma.InputJsonArray = selectedQuestions.map(
    (question) => ({
      questionId: question.id,
      optionIds: shuffle(question.options.map((option) => option.id)),
    }),
  );

  return { questionOrder, optionOrder };
}

function getAttemptQuestionIds(
  attempt: { questionOrder: string[] },
  questions: Array<{ id: string }>,
) {
  const questionIds =
    attempt.questionOrder.length > 0
      ? attempt.questionOrder
      : questions.map((question) => question.id);
  const availableIds = new Set(questions.map((question) => question.id));

  if (
    questionIds.length === 0 ||
    new Set(questionIds).size !== questionIds.length ||
    questionIds.some((questionId) => !availableIds.has(questionId))
  ) {
    throw new OfficialAttemptError("Attempt question snapshot is invalid", 409);
  }

  return questionIds;
}

export function applyAttemptQuestionOrder<
  T extends {
    questions: Array<{
      id: string;
      options: Array<{ id: string; label: string }>;
    }>;
  },
>(
  test: T,
  attempt: { questionOrder: string[]; optionOrder: Prisma.JsonValue | null },
): T {
  const questionIds = getAttemptQuestionIds(attempt, test.questions);
  const questionById = new Map(
    test.questions.map((question) => [question.id, question]),
  );
  const optionIdsByQuestion = new Map<string, string[]>();

  if (attempt.optionOrder !== null) {
    if (!Array.isArray(attempt.optionOrder)) {
      throw new OfficialAttemptError("Attempt option snapshot is invalid", 409);
    }
    if (attempt.optionOrder.length !== questionIds.length) {
      throw new OfficialAttemptError("Attempt option snapshot is invalid", 409);
    }

    for (const entry of attempt.optionOrder) {
      if (
        typeof entry !== "object" ||
        entry === null ||
        Array.isArray(entry) ||
        !("questionId" in entry) ||
        typeof entry.questionId !== "string" ||
        !("optionIds" in entry) ||
        !Array.isArray(entry.optionIds) ||
        !entry.optionIds.every((id) => typeof id === "string")
      ) {
        throw new OfficialAttemptError(
          "Attempt option snapshot is invalid",
          409,
        );
      }
      if (optionIdsByQuestion.has(entry.questionId)) {
        throw new OfficialAttemptError(
          "Attempt option snapshot is invalid",
          409,
        );
      }
      optionIdsByQuestion.set(entry.questionId, entry.optionIds);
    }
    if (
      questionIds.some((questionId) => !optionIdsByQuestion.has(questionId))
    ) {
      throw new OfficialAttemptError("Attempt option snapshot is invalid", 409);
    }
  }

  const orderedQuestions = questionIds.map((questionId, index) => {
    const question = questionById.get(questionId);
    if (!question) {
      throw new OfficialAttemptError(
        "Attempt question snapshot is invalid",
        409,
      );
    }

    const optionIds = optionIdsByQuestion.get(questionId);
    if (!optionIds) {
      return { ...question, displayOrder: index + 1 };
    }

    const optionById = new Map(
      question.options.map((option) => [option.id, option]),
    );
    if (
      optionIds.length !== question.options.length ||
      new Set(optionIds).size !== optionIds.length ||
      optionIds.some((optionId) => !optionById.has(optionId))
    ) {
      throw new OfficialAttemptError("Attempt option snapshot is invalid", 409);
    }

    return {
      ...question,
      displayOrder: index + 1,
      options: optionIds.map((optionId, index) => {
        const option = optionById.get(optionId);
        if (!option) {
          throw new OfficialAttemptError(
            "Attempt option snapshot is invalid",
            409,
          );
        }
        return { ...option, label: "ABCDEF"[index] };
      }),
    };
  });

  return { ...test, questions: orderedQuestions };
}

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
              options: { select: { id: true, label: true } },
            },
          },
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOptionId: true,
        },
      },
      questionOrder: true,
    },
  });

  if (!attempt) {
    throw new OfficialAttemptError("Attempt not found", 404);
  }

  const selectedOptionIds = new Map(
    attempt.answers.map((answer) => [
      answer.questionId,
      answer.selectedOptionId,
    ]),
  );
  const questionIds = getAttemptQuestionIds(attempt, attempt.test.questions);
  const questionsById = new Map(
    attempt.test.questions.map((question) => [question.id, question]),
  );
  const questions = questionIds.map((questionId) => {
    const question = questionsById.get(questionId);
    if (!question) {
      throw new OfficialAttemptError(
        "Attempt question snapshot is invalid",
        409,
      );
    }
    return question;
  });
  const totalMarks = attempt.test.questions.reduce(
    (total, question) =>
      questionIds.includes(question.id) ? total + question.marks : total,
    0,
  );
  const score = questions.reduce((total, question) => {
    const correctOption = question.options.find(
      (option) => option.label === question.correctOptionLabel,
    );
    return (
      total +
      (correctOption?.id === selectedOptionIds.get(question.id)
        ? question.marks
        : 0)
    );
  }, 0);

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

export async function recordAttemptViolation(input: {
  attemptId: string;
  userId: string;
}) {
  const result = await db.$transaction(async (tx) => {
    const attempt = await tx.officialAttempt.findFirst({
      where: {
        id: input.attemptId,
        userId: input.userId,
        kind: "OFFICIAL",
      },
      select: { id: true, status: true, violationCount: true },
    });

    if (!attempt) {
      throw new OfficialAttemptError("Attempt not found", 404);
    }

    if (attempt.status !== "IN_PROGRESS") {
      return {
        kind: "not-in-progress" as const,
        violationCount: attempt.violationCount,
      };
    }

    const updated = await tx.officialAttempt.update({
      where: { id: attempt.id },
      data: { violationCount: { increment: 1 } },
      select: { violationCount: true },
    });

    return { kind: "recorded" as const, violationCount: updated.violationCount };
  });

  if (result.kind === "not-in-progress") {
    return {
      violationCount: result.violationCount,
      shouldSubmit: false,
      alreadyFinalized: true,
    };
  }

  if (result.violationCount >= MAX_ATTEMPT_VIOLATIONS) {
    await submitOfficialAttempt({
      attemptId: input.attemptId,
      userId: input.userId,
    });
    return {
      violationCount: result.violationCount,
      shouldSubmit: true,
      alreadyFinalized: false,
    };
  }

  return {
    violationCount: result.violationCount,
    shouldSubmit: false,
    alreadyFinalized: false,
  };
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
  questionCount: true,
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
  questionOrder: true,
  optionOrder: true,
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
        test: applyAttemptQuestionOrder(test, existingAttempt),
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
    const snapshot = createAttemptSnapshot(test);
    const attempt = await db.officialAttempt.create({
      data: {
        userId: input.userId,
        testId: test.id,
        kind: "OFFICIAL",
        officialKey: `${input.userId}:${test.id}`,
        status: "IN_PROGRESS",
        startedAt: now,
        expiresAt,
        questionOrder: snapshot.questionOrder,
        optionOrder: snapshot.optionOrder,
      },
      select: attemptSelect,
    });

    return {
      attempt,
      test: applyAttemptQuestionOrder(test, attempt),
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
          test: applyAttemptQuestionOrder(test, racedAttempt),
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
    return {
      attempt: existingAttempt,
      test: applyAttemptQuestionOrder(test, existingAttempt),
      created: false,
    };
  }

  if (existingAttempt) {
    await submitOfficialAttempt({
      attemptId: existingAttempt.id,
      userId: input.userId,
    });
  }

  const snapshot = createAttemptSnapshot(test);
  const attempt = await db.officialAttempt.create({
    data: {
      userId: input.userId,
      testId: test.id,
      kind: "PRACTICE",
      status: "IN_PROGRESS",
      startedAt: now,
      expiresAt: new Date(now.getTime() + test.timeLimitMinutes * 60_000),
      questionOrder: snapshot.questionOrder,
      optionOrder: snapshot.optionOrder,
    },
    select: attemptSelect,
  });

  return {
    attempt,
    test: applyAttemptQuestionOrder(test, attempt),
    created: true,
  };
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
        questionOrder: true,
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

    const questionIds = getAttemptQuestionIds(attempt, attempt.test.questions);
    const questionIdsAllowed = new Set(questionIds);
    const questions = new Map(
      attempt.test.questions
        .filter((question) => questionIdsAllowed.has(question.id))
        .map((question) => [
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
      questionOrder: true,
      optionOrder: true,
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
        questionOrder: true,
        optionOrder: true,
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
        questionOrder: true,
        optionOrder: true,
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

  const orderedTest = applyAttemptQuestionOrder(attempt.test, attempt);
  const questionsById = new Map(
    attempt.test.questions.map((question) => [question.id, question]),
  );
  const answersByQuestion = new Map(
    attempt.answers.map((answer) => [answer.questionId, answer.selectedOption]),
  );
  return {
    ...metadata,
    questions: orderedTest.questions.map((question, index) => {
      const sourceQuestion = questionsById.get(question.id);
      if (!sourceQuestion) {
        throw new OfficialAttemptError(
          "Attempt question snapshot is invalid",
          409,
        );
      }
      const selectedAnswer = answersByQuestion.get(question.id) ?? null;
      const selectedOption = selectedAnswer
        ? (question.options.find((option) => option.id === selectedAnswer.id) ??
          null)
        : null;
      const sourceCorrectOption = sourceQuestion.options.find(
        (option) => option.label === sourceQuestion.correctOptionLabel,
      );
      const correctOption = sourceCorrectOption
        ? (question.options.find(
            (option) => option.id === sourceCorrectOption.id,
          ) ?? null)
        : null;
      return {
        id: question.id,
        displayOrder: index + 1,
        questionText: question.questionText,
        marks: question.marks,
        selectedOption,
        correctOption,
        isCorrect:
          selectedOption !== null &&
          sourceCorrectOption?.id === selectedOption.id,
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
