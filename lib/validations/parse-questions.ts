import { z } from "zod";

export const MAX_RAW_TEXT_LENGTH = 20_000;

export const parseQuestionsInputSchema = z.object({
  rawText: z
    .string()
    .trim()
    .min(1, "rawText cannot be empty.")
    .max(
      MAX_RAW_TEXT_LENGTH,
      `rawText must be ${MAX_RAW_TEXT_LENGTH.toLocaleString()} characters or fewer.`,
    ),
});

export type ParseQuestionsInput = z.infer<typeof parseQuestionsInputSchema>;
