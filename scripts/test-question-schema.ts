import { QuestionOutputSchema } from "../lib/validations/question";

const validQuestion = {
  questions: [
    {
      questionText: "What is 2 + 2?",
      options: [
        { label: "A", text: "3" },
        { label: "B", text: "4" },
        { label: "C", text: "5" },
      ],
      correctOptionLabel: "B",
      marks: 1,
      imageId: null,
      explanation: null,
    },
  ],
};

const invalidQuestion = {
  questions: [
    {
      questionText: "What is 2 + 2?",
      options: [
        { label: "A", text: "3" },
        { label: "C", text: "4" },
      ],
      correctOptionLabel: "C",
      marks: 1,
    },
  ],
};

const validResult = QuestionOutputSchema.safeParse(validQuestion);
const invalidResult = QuestionOutputSchema.safeParse(invalidQuestion);
const customMarksResult = QuestionOutputSchema.safeParse({
  questions: [{ ...validQuestion.questions[0], marks: 7 }],
});
const zeroMarksResult = QuestionOutputSchema.safeParse({
  questions: [{ ...validQuestion.questions[0], marks: 0 }],
});
const fractionalMarksResult = QuestionOutputSchema.safeParse({
  questions: [{ ...validQuestion.questions[0], marks: 1.5 }],
});
const excessiveMarksResult = QuestionOutputSchema.safeParse({
  questions: [{ ...validQuestion.questions[0], marks: 101 }],
});

console.log("Valid question:", validResult.success);
console.log("Invalid question:", invalidResult.success);
console.log("Custom marks:", customMarksResult.success);
console.log("Zero marks:", zeroMarksResult.success);
console.log("Fractional marks:", fractionalMarksResult.success);
console.log("Excessive marks:", excessiveMarksResult.success);

if (
  !validResult.success ||
  invalidResult.success ||
  !customMarksResult.success ||
  zeroMarksResult.success ||
  fractionalMarksResult.success ||
  excessiveMarksResult.success
) {
  if (!invalidResult.success) {
    console.log(invalidResult.error.flatten());
  }
  if (!excessiveMarksResult.success) {
    console.log(excessiveMarksResult.error.flatten());
  }
  process.exitCode = 1;
}
