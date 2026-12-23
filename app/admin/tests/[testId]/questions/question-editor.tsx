"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"] as const;
type OptionLabel = (typeof OPTION_LABELS)[number];

type EditableOption = {
  label: OptionLabel;
  text: string;
};

export type EditableQuestion = {
  questionText: string;
  options: EditableOption[];
  correctOptionLabel: OptionLabel;
  marks: number;
  imageId?: string | null;
  explanation?: string | null;
};

type ApiError = {
  error?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getApiError(response: Response) {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
    return JSON.stringify((body as ApiError).error ?? body);
  } catch {
    return `Request failed with status ${response.status}`;
  }
}

function blankQuestion(): EditableQuestion {
  return {
    questionText: "",
    options: [
      { label: "A", text: "" },
      { label: "B", text: "" },
      { label: "C", text: "" },
      { label: "D", text: "" },
    ],
    correctOptionLabel: "A",
    marks: 1,
    explanation: "",
  };
}

export default function QuestionEditor({
  testId,
  testTitle,
  initialQuestions,
}: {
  testId: string;
  testTitle: string;
  initialQuestions: EditableQuestion[];
}) {
  const router = useRouter();
  const [questions, setQuestions] = useState(initialQuestions);
  const [sourceText, setSourceText] = useState("");
  const [isFormatting, setIsFormatting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState("");
  const [reviewWarning, setReviewWarning] = useState("");
  const [saved, setSaved] = useState(initialQuestions.length > 0);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [published, setPublished] = useState(false);

  function updateQuestion(
    questionIndex: number,
    update: (question: EditableQuestion) => EditableQuestion,
  ) {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex ? update(question) : question,
      ),
    );
    setSaved(false);
    setReviewConfirmed(false);
  }

  function addQuestion() {
    setQuestions((current) =>
      current.length < 100 ? [...current, blankQuestion()] : current,
    );
    setSaved(false);
    setReviewConfirmed(false);
  }

  function addGeneratedQuestion(question: EditableQuestion) {
    setQuestions((current) =>
      current.length < 100 ? [...current, question] : current,
    );
    setSaved(false);
    setReviewConfirmed(false);
  }

  async function formatText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setReviewWarning("");
    setIsFormatting(true);

    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(testId)}/questions/format`,
        {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: sourceText,
        },
      );

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const result: unknown = await response.json();
      if (!isRecord(result) || !Array.isArray(result.questions)) {
        throw new Error("The formatter returned an invalid response.");
      }

      const generated: EditableQuestion[] = result.questions.map((question) => {
        if (!isRecord(question) || !Array.isArray(question.options)) {
          throw new Error("The formatter returned an invalid question.");
        }
        return {
          questionText: String(question.questionText ?? ""),
          options: question.options.map((option) => {
            if (!isRecord(option)) {
              throw new Error("The formatter returned an invalid option.");
            }
            return {
              label: String(option.label) as OptionLabel,
              text: String(option.text ?? ""),
            };
          }),
          correctOptionLabel: String(
            question.correctOptionLabel ?? "A",
          ) as OptionLabel,
          marks: 1,
          explanation: "",
        };
      });

      if (questions.length + generated.length > 100) {
        throw new Error("A test can contain at most 100 questions.");
      }

      generated.forEach(addGeneratedQuestion);
      setReviewWarning(
        typeof result.reviewWarning === "string"
          ? result.reviewWarning
          : "Review every generated answer before saving.",
      );
      setSourceText("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not format the pasted text.",
      );
    } finally {
      setIsFormatting(false);
    }
  }

  async function saveQuestions(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    setIsSaving(true);

    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(testId)}/questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questions }),
        },
      );

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      setSaved(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not save the questions.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function publishTest() {
    setError("");
    setPublished(false);
    setIsPublishing(true);

    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(testId)}/publish`,
        { method: "POST" },
      );

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      setPublished(true);
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not publish test.",
      );
    } finally {
      setIsPublishing(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8">
          <a
            className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
            href="/admin/tests/new"
          >
            ← Back to test creation
          </a>
          <p className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            SSBTFF · Admin
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Edit questions
          </h1>
          <p className="mt-2 text-lg text-zinc-700">{testTitle}</p>
          <p className="mt-2 text-sm text-zinc-600">
            Add questions manually or paste source text to generate questions.
            Review every question and answer before saving.
          </p>
        </header>

        <section className="mb-8 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-semibold text-zinc-950">
            Generate from pasted text
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Generated questions are added to the editor; they are not saved
            until you press “Save questions”.
          </p>
          <form className="mt-5 space-y-4" onSubmit={formatText}>
            <label className="sr-only" htmlFor="source-text">
              Paste source text
            </label>
            <textarea
              id="source-text"
              className="min-h-40 w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              maxLength={25_000}
              onChange={(event) => setSourceText(event.target.value)}
              placeholder="Paste notes or source material here…"
              required
              value={sourceText}
            />
            <button
              className="min-h-11 rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isFormatting || !sourceText.trim()}
              type="submit"
            >
              {isFormatting ? "Formatting questions…" : "Generate questions"}
            </button>
          </form>
        </section>

        {reviewWarning && (
          <p
            className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            role="status"
          >
            {reviewWarning}
          </p>
        )}

        <form className="space-y-6" onSubmit={saveQuestions}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold text-zinc-950">
              Questions ({questions.length})
            </h2>
            <button
              className="min-h-11 rounded-xl border border-indigo-300 bg-white px-4 py-2.5 font-semibold text-indigo-800 transition hover:bg-indigo-50 disabled:opacity-60"
              disabled={questions.length >= 100}
              onClick={addQuestion}
              type="button"
            >
              Add question
            </button>
          </div>

          {questions.length === 0 && (
            <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-zinc-600">
              No questions yet. Add one manually or generate questions from
              pasted text.
            </p>
          )}

          {questions.map((question, questionIndex) => (
            <section
              className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8"
              key={questionIndex}
            >
              <div className="mb-5 flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-zinc-950">
                  Question {questionIndex + 1}
                </h3>
                <button
                  className="text-sm font-medium text-red-700 hover:text-red-900"
                  onClick={() => {
                    setQuestions((current) =>
                      current.filter((_, index) => index !== questionIndex),
                    );
                    setSaved(false);
                    setReviewConfirmed(false);
                  }}
                  type="button"
                >
                  Remove
                </button>
              </div>

              <label
                className="mb-2 block text-sm font-medium text-zinc-800"
                htmlFor={`question-${questionIndex}`}
              >
                Question text
              </label>
              <textarea
                className="min-h-24 w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                id={`question-${questionIndex}`}
                maxLength={5000}
                onChange={(event) =>
                  updateQuestion(questionIndex, (current) => ({
                    ...current,
                    questionText: event.target.value,
                  }))
                }
                required
                value={question.questionText}
              />

              <div className="mt-5 max-w-xs">
                <label
                  className="mb-2 block text-sm font-medium text-zinc-800"
                  htmlFor={`marks-${questionIndex}`}
                >
                  Marks for a correct answer
                </label>
                <input
                  className="w-full rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                  id={`marks-${questionIndex}`}
                  max={100}
                  min={1}
                  onChange={(event) =>
                    updateQuestion(questionIndex, (current) => ({
                      ...current,
                      marks: Number(event.target.value),
                    }))
                  }
                  required
                  type="number"
                  value={question.marks}
                />
                <p className="mt-1 text-xs text-zinc-500">
                  Enter a whole number from 1 to 100. Wrong or unanswered
                  questions earn 0 marks.
                </p>
              </div>

              <fieldset className="mt-5 space-y-3">
                <legend className="mb-3 text-sm font-medium text-zinc-800">
                  Answer options — select the correct answer
                </legend>
                {question.options.map((option, optionIndex) => (
                  <div
                    className="flex items-center gap-3"
                    key={`${questionIndex}-${option.label}`}
                  >
                    <input
                      aria-label={`Mark option ${option.label} as correct for question ${questionIndex + 1}`}
                      checked={question.correctOptionLabel === option.label}
                      className="h-4 w-4 accent-indigo-700"
                      name={`correct-${questionIndex}`}
                      onChange={() =>
                        updateQuestion(questionIndex, (current) => ({
                          ...current,
                          correctOptionLabel: option.label,
                        }))
                      }
                      type="radio"
                    />
                    <span className="w-5 font-semibold text-zinc-700">
                      {option.label}
                    </span>
                    <input
                      aria-label={`Option ${option.label} text for question ${questionIndex + 1}`}
                      className="min-w-0 flex-1 rounded-xl border border-zinc-300 px-4 py-2.5 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                      maxLength={1000}
                      onChange={(event) =>
                        updateQuestion(questionIndex, (current) => ({
                          ...current,
                          options: current.options.map((item, index) =>
                            index === optionIndex
                              ? { ...item, text: event.target.value }
                              : item,
                          ),
                        }))
                      }
                      placeholder={`Option ${option.label}`}
                      required
                      value={option.text}
                    />
                    {question.options.length > 2 && (
                      <button
                        aria-label={`Remove option ${option.label}`}
                        className="rounded-lg px-2 py-1 text-zinc-500 hover:bg-zinc-100 hover:text-red-700"
                        onClick={() =>
                          updateQuestion(questionIndex, (current) => {
                            const options = current.options
                              .filter((_, index) => index !== optionIndex)
                              .map((item, index) => ({
                                ...item,
                                label: OPTION_LABELS[index],
                              }));
                            const correctOptionLabel = options.some(
                              (item) =>
                                item.label === current.correctOptionLabel,
                            )
                              ? current.correctOptionLabel
                              : options[0].label;
                            return {
                              ...current,
                              options,
                              correctOptionLabel,
                            };
                          })
                        }
                        type="button"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <button
                  className="text-sm font-medium text-indigo-700 hover:text-indigo-900 disabled:text-zinc-400"
                  disabled={question.options.length >= 6}
                  onClick={() =>
                    updateQuestion(questionIndex, (current) => ({
                      ...current,
                      options: [
                        ...current.options,
                        {
                          label: OPTION_LABELS[current.options.length],
                          text: "",
                        },
                      ],
                    }))
                  }
                  type="button"
                >
                  + Add option
                </button>
              </fieldset>

              <label
                className="mb-2 mt-5 block text-sm font-medium text-zinc-800"
                htmlFor={`explanation-${questionIndex}`}
              >
                Explanation (optional)
              </label>
              <textarea
                className="min-h-20 w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                id={`explanation-${questionIndex}`}
                onChange={(event) =>
                  updateQuestion(questionIndex, (current) => ({
                    ...current,
                    explanation: event.target.value,
                  }))
                }
                value={question.explanation ?? ""}
              />
            </section>
          ))}

          {error && (
            <p
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}
          {saved && (
            <p
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              role="status"
            >
              Questions saved to the draft.
            </p>
          )}

          <button
            className="min-h-12 w-full rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white transition hover:bg-indigo-800 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSaving || questions.length === 0}
            type="submit"
          >
            {isSaving ? "Saving questions…" : "Save questions"}
          </button>

          <section className="rounded-3xl border border-indigo-200 bg-indigo-50 p-6 sm:p-8">
            <h2 className="text-xl font-semibold text-indigo-950">
              Review and publish
            </h2>
            <p className="mt-2 text-sm leading-6 text-indigo-900">
              Saving keeps this test as a draft. Publishing makes it available
              to students. Review the question wording, every option, and each
              correct answer before publishing.
            </p>
            <label className="mt-5 flex items-start gap-3 text-sm leading-6 text-indigo-950">
              <input
                checked={reviewConfirmed}
                className="mt-1 h-4 w-4 accent-indigo-700"
                disabled={!saved || isSaving || isPublishing}
                onChange={(event) => setReviewConfirmed(event.target.checked)}
                type="checkbox"
              />
              <span>
                I reviewed the saved questions and correct answers, and this
                test is ready for students.
              </span>
            </label>
            <button
              className="mt-5 min-h-12 w-full rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={
                !saved ||
                !reviewConfirmed ||
                questions.length === 0 ||
                isSaving ||
                isPublishing
              }
              onClick={publishTest}
              type="button"
            >
              {isPublishing ? "Publishing test…" : "Publish test"}
            </button>
            {!saved && (
              <p className="mt-3 text-sm text-indigo-900">
                Save your latest question changes before publishing.
              </p>
            )}
          </section>

          {published && (
            <p
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              role="status"
            >
              Test published. It is now available to students.
            </p>
          )}
        </form>
      </div>
    </main>
  );
}
