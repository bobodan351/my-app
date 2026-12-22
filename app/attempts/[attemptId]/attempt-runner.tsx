"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Question = {
  id: string;
  questionText: string;
  displayOrder: number;
  marks: number;
  options: { id: string; label: string; text: string }[];
};

type AnswerMap = Record<string, string | null>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getErrorMessage(response: Response) {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    return `Request failed with status ${response.status}`;
  }
  return `Request failed with status ${response.status}`;
}

export default function AttemptRunner({
  attemptId,
  attemptKind,
  expiresAt,
  initialAnswers,
  questions,
  testTitle,
}: {
  attemptId: string;
  attemptKind: "OFFICIAL" | "PRACTICE";
  expiresAt: string;
  initialAnswers: AnswerMap;
  questions: Question[];
  testTitle: string;
}) {
  const router = useRouter();
  const answersRef = useRef<AnswerMap>(initialAnswers);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const saveTimerRef = useRef<number | null>(null);
  const timerSubmitStarted = useRef(false);
  const [answers, setAnswers] = useState(initialAnswers);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000)),
  );
  const [saveError, setSaveError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  const unanswered = questions
    .filter((question) => !answers[question.id])
    .map((question) => question.displayOrder);
  const answeredCount = questions.length - unanswered.length;

  const persistAnswers = useCallback(
    async (snapshot: AnswerMap) => {
      const response = await fetch(
        `/api/student/attempts/${encodeURIComponent(attemptId)}/answers`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            answers: questions.map((question) => ({
              questionId: question.id,
              selectedOptionId: snapshot[question.id] ?? null,
            })),
          }),
        },
      );
      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }
      setSaveError("");
    },
    [attemptId, questions],
  );

  const queueSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const queued = saveQueueRef.current
        .catch(() => undefined)
        .then(() => persistAnswers(answersRef.current));
      saveQueueRef.current = queued;
      queued.catch((reason: unknown) => {
        setSaveError(
          reason instanceof Error ? reason.message : "Could not save answers.",
        );
      });
      saveTimerRef.current = null;
    }, 4_000);
  }, [persistAnswers]);

  const submitAttempt = useCallback(async () => {
    if (isSubmitting) {
      return;
    }
    setSubmitError("");
    setIsSubmitting(true);

    try {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      await saveQueueRef.current.catch(() => undefined);
      try {
        await persistAnswers(answersRef.current);
      } catch {
        // Submission still finalizes the last answer state already saved on the server.
      }

      const response = await fetch(
        `/api/student/attempts/${encodeURIComponent(attemptId)}/submit`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      router.push(`/attempts/${encodeURIComponent(attemptId)}/result`);
    } catch (reason) {
      setSubmitError(
        reason instanceof Error
          ? reason.message
          : "Submission did not complete. Check your connection and retry.",
      );
    } finally {
      setIsSubmitting(false);
      setShowConfirmation(false);
    }
  }, [attemptId, isSubmitting, persistAnswers, router]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000),
      );
      setRemainingSeconds(remaining);
      if (remaining === 0 && !timerSubmitStarted.current) {
        timerSubmitStarted.current = true;
        void submitAttempt();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, submitAttempt]);

  function chooseAnswer(questionId: string, optionId: string) {
    const next = { ...answersRef.current, [questionId]: optionId };
    answersRef.current = next;
    setAnswers(next);
    queueSave();
  }

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="sticky top-0 z-10 mb-7 rounded-2xl border border-zinc-200 bg-white/95 p-4 shadow-sm backdrop-blur sm:flex sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-700">
              {attemptKind === "OFFICIAL" ? "Official attempt" : "Practice"}
            </p>
            <h1 className="mt-1 text-xl font-semibold text-zinc-950">
              {testTitle}
            </h1>
          </div>
          <p
            aria-live="polite"
            className={`mt-3 font-mono text-lg font-bold tabular-nums sm:mt-0 ${
              remainingSeconds <= 60 ? "text-red-700" : "text-zinc-900"
            }`}
          >
            Time left: {String(minutes).padStart(2, "0")}:
            {String(seconds).padStart(2, "0")}
          </p>
        </header>

        {saveError && (
          <p
            className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            role="alert"
          >
            Your latest answer may not have synced: {saveError}. It will retry
            when you submit.
          </p>
        )}

        <div className="mb-5 flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-950">
          <span>
            Answered {answeredCount} of {questions.length}
          </span>
          <span>Answers sync automatically every few seconds</span>
        </div>

        <div className="space-y-5">
          {questions.map((question) => (
            <fieldset
              className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8"
              key={question.id}
            >
              <legend className="max-w-full font-semibold leading-7 text-zinc-950">
                <span className="mr-2 text-indigo-700">
                  {question.displayOrder}.
                </span>
                {question.questionText}
              </legend>
              <div className="mt-4 space-y-3">
                {question.options.map((option) => (
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                      answers[question.id] === option.id
                        ? "border-indigo-500 bg-indigo-50"
                        : "border-zinc-200 hover:bg-zinc-50"
                    }`}
                    key={option.id}
                  >
                    <input
                      checked={answers[question.id] === option.id}
                      className="mt-1 h-4 w-4 accent-indigo-700"
                      disabled={remainingSeconds === 0 || isSubmitting}
                      name={`question-${question.id}`}
                      onChange={() => chooseAnswer(question.id, option.id)}
                      type="radio"
                    />
                    <span className="font-semibold text-zinc-700">
                      {option.label}.
                    </span>
                    <span className="text-zinc-800">{option.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>

        {submitError && (
          <div
            className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950"
            role="alert"
          >
            <p>
              Submission could not be confirmed. Your saved answers are safe;
              retrying submission is safe if the first request reached the
              server.
            </p>
            <p className="mt-2">{submitError}</p>
            <button
              className="mt-3 min-h-10 rounded-lg bg-red-800 px-4 py-2 font-semibold text-white hover:bg-red-900 disabled:opacity-60"
              disabled={isSubmitting}
              onClick={() => void submitAttempt()}
              type="button"
            >
              {isSubmitting ? "Retrying…" : "Retry submission"}
            </button>
          </div>
        )}

        <button
          className="mt-7 min-h-12 w-full rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting || remainingSeconds === 0}
          onClick={() => setShowConfirmation(true)}
          type="button"
        >
          Submit test
        </button>

        {showConfirmation && (
          <div
            aria-labelledby="submit-confirmation-title"
            aria-modal="true"
            className="fixed inset-0 z-20 flex items-center justify-center bg-zinc-950/50 p-4"
            role="dialog"
          >
            <section className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl sm:p-8">
              <h2
                className="text-2xl font-semibold text-zinc-950"
                id="submit-confirmation-title"
              >
                Submit this test?
              </h2>
              <p className="mt-3 leading-6 text-zinc-600">
                You answered {answeredCount} of {questions.length} questions.
              </p>
              {unanswered.length > 0 ? (
                <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">
                  Unanswered question{unanswered.length === 1 ? "" : "s"}:{" "}
                  <span className="font-semibold">{unanswered.join(", ")}</span>
                </p>
              ) : (
                <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
                  You have answered every question.
                </p>
              )}
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  className="min-h-11 rounded-xl border border-zinc-300 px-4 py-2.5 font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-60"
                  disabled={isSubmitting}
                  onClick={() => setShowConfirmation(false)}
                  type="button"
                >
                  Keep working
                </button>
                <button
                  className="min-h-11 rounded-xl bg-emerald-700 px-4 py-2.5 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isSubmitting}
                  onClick={() => void submitAttempt()}
                  type="button"
                >
                  {isSubmitting ? "Submitting…" : "Confirm submission"}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
