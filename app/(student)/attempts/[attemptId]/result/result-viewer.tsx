"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type ReviewQuestion = {
  id: string;
  displayOrder: number;
  questionText: string;
  marks: number;
  selectedOption: { id: string; label: string; text: string } | null;
  correctOption: { id: string; label: string; text: string } | null;
  isCorrect: boolean;
  explanation: string | null;
};

type AttemptResult = {
  id: string;
  kind: "OFFICIAL" | "PRACTICE";
  status: "SUBMITTED";
  testTitle: string;
  submittedAt: string;
  score: number;
  totalMarks: number;
  percentage: number;
  timeTakenSeconds: number;
  windowEndsAt: string | null;
  isReviewAvailable: boolean;
  questions?: ReviewQuestion[];
};

type Filter = "ALL" | "INCORRECT" | "UNANSWERED";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOption(
  value: unknown,
): value is NonNullable<ReviewQuestion["selectedOption"]> {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.label === "string" &&
    typeof value.text === "string"
  );
}

function isReviewQuestion(value: unknown): value is ReviewQuestion {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.displayOrder === "number" &&
    typeof value.questionText === "string" &&
    typeof value.marks === "number" &&
    (value.selectedOption === null || isOption(value.selectedOption)) &&
    (value.correctOption === null || isOption(value.correctOption)) &&
    typeof value.isCorrect === "boolean" &&
    (value.explanation === null || typeof value.explanation === "string")
  );
}

function isAttemptResult(value: unknown): value is AttemptResult {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    (value.kind === "OFFICIAL" || value.kind === "PRACTICE") &&
    value.status === "SUBMITTED" &&
    typeof value.testTitle === "string" &&
    typeof value.submittedAt === "string" &&
    typeof value.score === "number" &&
    typeof value.totalMarks === "number" &&
    typeof value.percentage === "number" &&
    typeof value.timeTakenSeconds === "number" &&
    (value.windowEndsAt === null || typeof value.windowEndsAt === "string") &&
    typeof value.isReviewAvailable === "boolean" &&
    (value.questions === undefined ||
      (Array.isArray(value.questions) &&
        value.questions.every(isReviewQuestion)))
  );
}

export default function ResultViewer({ attemptId }: { attemptId: string }) {
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadResult = useCallback(async () => {
    setError("");
    setIsLoading(true);
    try {
      const response = await fetch(
        `/api/student/attempts/${encodeURIComponent(attemptId)}/result`,
        { cache: "no-store" },
      );
      const body: unknown = await response.json();
      if (!response.ok) {
        const message =
          isRecord(body) && typeof body.error === "string"
            ? body.error
            : `Request failed with status ${response.status}`;
        throw new Error(message);
      }
      if (!isAttemptResult(body)) {
        throw new Error("The server returned an invalid result.");
      }
      setResult(body);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not load the result.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadResult();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadResult]);

  const reviewQuestions = result?.questions ?? [];
  const filteredQuestions = reviewQuestions.filter((question) => {
    if (filter === "INCORRECT") {
      return !question.isCorrect && question.selectedOption !== null;
    }
    if (filter === "UNANSWERED") {
      return question.selectedOption === null;
    }
    return true;
  });
  const timeMinutes = Math.floor((result?.timeTakenSeconds ?? 0) / 60);
  const timeSeconds = (result?.timeTakenSeconds ?? 0) % 60;

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-4xl">
        <Link
          className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
          href="/"
        >
          ← All tests
        </Link>

        {isLoading && (
          <p
            className="mt-8 rounded-2xl bg-white p-6 text-zinc-700"
            role="status"
          >
            Loading your result…
          </p>
        )}

        {error && (
          <div
            className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6 text-red-950"
            role="alert"
          >
            <p>{error}</p>
            <button
              className="mt-4 min-h-10 rounded-lg bg-red-800 px-4 py-2 font-semibold text-white hover:bg-red-900"
              onClick={() => void loadResult()}
              type="button"
            >
              Try again
            </button>
          </div>
        )}

        {result && (
          <>
            <header className="mt-6 rounded-3xl bg-indigo-950 p-7 text-white shadow-sm sm:p-10">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-200">
                {result.kind === "OFFICIAL"
                  ? "Official result"
                  : "Practice result"}
              </p>
              <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">
                {result.testTitle}
              </h1>
              <div className="mt-7 grid gap-5 sm:grid-cols-3">
                <div>
                  <p className="text-sm text-indigo-200">Score</p>
                  <p className="mt-1 text-2xl font-bold">
                    {result.score} / {result.totalMarks}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-indigo-200">Percentage</p>
                  <p className="mt-1 text-2xl font-bold">
                    {result.percentage}%
                  </p>
                </div>
                <div>
                  <p className="text-sm text-indigo-200">Time taken</p>
                  <p className="mt-1 text-2xl font-bold">
                    {timeMinutes}:{String(timeSeconds).padStart(2, "0")}
                  </p>
                </div>
              </div>
              <p className="mt-6 text-sm text-indigo-200">
                Submitted {new Date(result.submittedAt).toLocaleString()}
              </p>
            </header>

            {!result.isReviewAvailable ? (
              <section className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
                <h2 className="text-lg font-semibold">
                  Detailed review is locked
                </h2>
                <p className="mt-2 leading-6">
                  Correct answers and explanations are withheld until the shared
                  test window closes.
                </p>
                {result.windowEndsAt && (
                  <p className="mt-3 font-semibold">
                    Review unlocks:{" "}
                    {new Date(result.windowEndsAt).toLocaleString()}
                  </p>
                )}
                <button
                  className="mt-5 min-h-10 rounded-lg border border-amber-500 px-4 py-2 font-semibold hover:bg-amber-100"
                  disabled={isLoading}
                  onClick={() => void loadResult()}
                  type="button"
                >
                  Refresh review availability
                </button>
              </section>
            ) : (
              <section className="mt-8">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-2xl font-semibold text-zinc-950">
                    Question review
                  </h2>
                  <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
                    Show
                    <select
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-2"
                      onChange={(event) =>
                        setFilter(
                          event.target.value === "INCORRECT" ||
                            event.target.value === "UNANSWERED"
                            ? event.target.value
                            : "ALL",
                        )
                      }
                      value={filter}
                    >
                      <option value="ALL">All questions</option>
                      <option value="INCORRECT">Incorrect answers</option>
                      <option value="UNANSWERED">Unanswered</option>
                    </select>
                  </label>
                </div>
                {filteredQuestions.length === 0 ? (
                  <p className="rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-700">
                    No questions match this filter.
                  </p>
                ) : (
                  <ol className="space-y-5">
                    {filteredQuestions.map((question) => (
                      <li
                        className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8"
                        key={question.id}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-semibold leading-7 text-zinc-950">
                            {question.displayOrder}. {question.questionText}
                          </h3>
                          <span
                            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                              question.isCorrect
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-red-100 text-red-900"
                            }`}
                          >
                            {question.isCorrect
                              ? `Correct · ${question.marks} mark${question.marks === 1 ? "" : "s"}`
                              : "Review"}
                          </span>
                        </div>
                        <p className="mt-4 text-sm text-zinc-700">
                          Your answer:{" "}
                          <span className="font-medium">
                            {question.selectedOption
                              ? `${question.selectedOption.label}. ${question.selectedOption.text}`
                              : "Not answered"}
                          </span>
                        </p>
                        <p className="mt-2 text-sm text-emerald-800">
                          Correct answer:{" "}
                          <span className="font-semibold">
                            {question.correctOption
                              ? `${question.correctOption.label}. ${question.correctOption.text}`
                              : "Unavailable"}
                          </span>
                        </p>
                        {question.explanation && (
                          <p className="mt-4 border-t border-zinc-100 pt-4 text-sm leading-6 text-zinc-600">
                            <span className="font-semibold text-zinc-800">
                              Explanation:{" "}
                            </span>
                            {question.explanation}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
