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
