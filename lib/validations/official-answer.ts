import { z } from "zod";

const OfficialAnswerInputSchema = z
  .object({
    questionId: z.string().trim().min(1).max(100),
    selectedOptionId: z.string().trim().min(1).max(100).nullable(),
  })
  .strict();

export const SyncOfficialAnswersSchema = z
  .object({
    answers: z
      .array(OfficialAnswerInputSchema)
      .min(1, "At least one answer is required")
      .max(100, "A batch can contain at most 100 answers"),
  })
  .strict()
  .superRefine(({ answers }, ctx) => {
    const seenQuestionIds = new Set<string>();

    answers.forEach(({ questionId }, index) => {
      if (seenQuestionIds.has(questionId)) {
        ctx.addIssue({
          code: "custom",
          message: "A question can appear only once in an answer batch",
          path: ["answers", index, "questionId"],
        });
      }

      seenQuestionIds.add(questionId);
    });
  });

export type SyncOfficialAnswersInput = z.infer<
  typeof SyncOfficialAnswersSchema
>;
