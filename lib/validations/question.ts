import { z } from "zod";

const OptionLabelSchema = z.enum(["A", "B", "C", "D", "E", "F"]);

const QuestionOptionSchema = z.object({
  label: OptionLabelSchema,
  text: z
    .string()
    .trim()
    .min(1, "Option text cannot be empty")
    .max(1000, "option text is too long"),
});

const QuestionSchema = z
  .object({
    questionText: z
      .string()
      .trim()
      .min(1, "Question text cannot be empty")
      .max(5000, "Question Text is too long"),

    options: z
      .array(QuestionOptionSchema)
      .min(2, "Every question must have at least two options")
      .max(6, "Every question can have at most six options"),

    correctOptionLabel: OptionLabelSchema,

    marks: z
      .number()
      .int("Marks must be a whole number")
      .min(1, "Each question must be worth at least 1 mark")
      .max(100, "A question can be worth at most 100 marks"),

    imageId: z.string().nullable().optional(),

    explanation: z.string().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const labels = data.options.map((option) => option.label);
    const expectedLabels = ["A", "B", "C", "D", "E", "F"] as const;

    if (!labels.includes(data.correctOptionLabel)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Correct option must match one of the provided options",
        path: ["correctOptionLabel"],
      });
    }

    if (new Set(labels).size !== labels.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Option labels must be unique",
        path: ["options"],
      });
    }

    const labelsAreSequential = labels.every(
      (label, index) => label === expectedLabels[index],
    );

    if (!labelsAreSequential) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Option labels must start at A and continue sequentially",
        path: ["options"],
      });
    }
  });

export const QuestionOutputSchema = z.object({
  questions: z
    .array(QuestionSchema)
    .min(1, "At least one question is required")
    .max(100, "At most 100 questions are allowed"),
});

export type QuestionOutput = z.infer<typeof QuestionOutputSchema>;
export type QuestionItem = z.infer<typeof QuestionSchema>;
