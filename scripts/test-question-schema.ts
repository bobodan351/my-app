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

console.log("Valid question:", validResult.success);
console.log("Invalid question:", invalidResult.success);

if (!invalidResult.success) {
  console.log(invalidResult.error.flatten());
}