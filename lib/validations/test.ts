import { z } from "zod";

export const createTestSchema = z.object({
  title: z.string().trim().min(1, "Test title is required").max(200),
  subjectId: z.string().trim().min(1, "Subject is required"),
  timeLimitMinutes: z
    .number()
    .int("Time limit must be a whole number")
    .min(1, "Time limit must be at least 1 minute"),
  fullTimeWindowMinutes: z
    .number()
    .int("Full time window must be a whole number")
    .min(1, "Full time window must be at least 1 minute")
    .default(60),
  questionCount: z
    .number()
    .int("Question count must be a whole number")
    .min(1, "Question count must be at least 1")
    .nullable()
    .optional(),
  resultReleasePolicy: z
    .enum(["AFTER_WINDOW_CLOSE", "IMMEDIATE"])
    .default("AFTER_WINDOW_CLOSE"),
});

export const updateTestSchema = createTestSchema;

export type UpdateTestInput = z.infer<typeof updateTestSchema>;
