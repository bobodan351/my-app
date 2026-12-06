import { db } from "@/lib/db";

type CreateTestInput = {
  title: string;
  subjectId: string;
  timeLimitMinutes: number;
  fullTimeWindowMinutes: number;
};

export async function createTest(input: CreateTestInput) {
  return db.test.create({
    data: {
      title: input.title,
      subjectId: input.subjectId,
      timeLimitMinutes: input.timeLimitMinutes,
      fullTimeWindowMinutes: input.fullTimeWindowMinutes,
    },
  });
}