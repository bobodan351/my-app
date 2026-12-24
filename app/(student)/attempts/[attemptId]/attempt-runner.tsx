"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_ATTEMPT_VIOLATIONS } from "@/lib/exam-guard";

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
  initialViolationCount,
  questions,
  testTitle,
}: {
  attemptId: string;
  attemptKind: "OFFICIAL" | "PRACTICE";
  expiresAt: string;
  initialAnswers: AnswerMap;
  initialViolationCount: number;
  questions: Question[];
  testTitle: string;
}) {
  const router = useRouter();
  const answersRef = useRef<AnswerMap>(initialAnswers);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const saveTimerRef = useRef<number | null>(null);
  const timerSubmitStarted = useRef(false);
  const submitSucceededRef = useRef(false);
  const guardActiveRef = useRef(attemptKind === "OFFICIAL");
  const violationInFlightRef = useRef(false);
  const lastViolationAtRef = useRef(0);
  const [answers, setAnswers] = useState(initialAnswers);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000)),
  );
  const [saveError, setSaveError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const questionRefs = useRef<Array<HTMLElement | null>>([]);
  const [timerWarningDismissed, setTimerWarningDismissed] = useState(false);
  const [violationCount, setViolationCount] = useState(initialViolationCount);
  const [violationNotice, setViolationNotice] = useState<string | null>(null);
  const [hasEnteredExam, setHasEnteredExam] = useState(
    attemptKind !== "OFFICIAL",
  );
  const [guardError, setGuardError] = useState("");
  const [isAutoSubmitted, setIsAutoSubmitted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isOfficial = attemptKind === "OFFICIAL";
  const violationsRemaining = Math.max(
    0,
    MAX_ATTEMPT_VIOLATIONS - violationCount,
  );

  const currentQuestion = questions[currentIndex] ?? questions[0];
  const flaggedCount = questions.filter(
    (question) => flaggedIds[question.id],
  ).length;

  const jumpToQuestion = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(questions.length - 1, index));
      setCurrentIndex(clamped);
      const target = questionRefs.current[clamped];
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [questions.length],
  );

  const jumpToNextUnanswered = useCallback(() => {
    if (questions.length === 0) return;
    for (let offset = 1; offset <= questions.length; offset += 1) {
      const index = (currentIndex + offset) % questions.length;
      if (!answersRef.current[questions[index].id]) {
        jumpToQuestion(index);
        return;
      }
    }
  }, [currentIndex, jumpToQuestion, questions]);

  const toggleFlag = useCallback(
    (questionId: string) => {
      setFlaggedIds((current) => ({
        ...current,
        [questionId]: !current[questionId],
      }));
    },
    [],
  );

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

      submitSucceededRef.current = true;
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

  const reportViolation = useCallback(
    async (reason: string) => {
      if (!isOfficial || !guardActiveRef.current) return;
      if (violationInFlightRef.current || isSubmitting) return;
      if (timerSubmitStarted.current) return;
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1_500) return;
      lastViolationAtRef.current = now;
      violationInFlightRef.current = true;
      try {
        const response = await fetch(
          `/api/student/attempts/${encodeURIComponent(attemptId)}/violations`,
          { method: "POST" },
        );
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok || !isRecord(body)) {
          throw new Error("Could not record the violation.");
        }
        const count =
          typeof body.violationCount === "number"
            ? body.violationCount
            : violationCount + 1;
        setViolationCount(count);

        if (count >= MAX_ATTEMPT_VIOLATIONS) {
          guardActiveRef.current = false;
          setViolationNotice(null);
          setIsAutoSubmitted(true);
          await submitAttempt();
          if (!submitSucceededRef.current) {
            setIsAutoSubmitted(false);
            guardActiveRef.current = true;
            setViolationNotice(
              "Your test reached the warning limit, but submission could not be confirmed. Retry submission before continuing.",
            );
          }
          return;
        }

        setViolationNotice(
          `${reason} Warning ${count} of ${MAX_ATTEMPT_VIOLATIONS}. ` +
            `If this happens ${MAX_ATTEMPT_VIOLATIONS - count} more time${
              MAX_ATTEMPT_VIOLATIONS - count === 1 ? "" : "s"
            }, your test will be submitted automatically.`,
        );
      } catch {
        setViolationNotice(
          `${reason} This could not be recorded — check your connection.`,
        );
      } finally {
        violationInFlightRef.current = false;
      }
    },
    [attemptId, isOfficial, isSubmitting, submitAttempt, violationCount],
  );

  async function requestFullscreen() {
    setGuardError("");
    const element = document.documentElement;
    const request =
      element.requestFullscreen ??
      (element as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      }).webkitRequestFullscreen;
    let entered = false;
    if (request) {
      try {
        await request.call(element);
        entered = Boolean(document.fullscreenElement);
      } catch {
        // Fullscreen may be unavailable (e.g. iOS Safari); continue anyway.
      }
    } else {
      setGuardError(
        "Fullscreen is not available on this device. The test still runs, and switching tabs or leaving the page will be recorded.",
      );
    }
    setIsFullscreen(entered);
    guardActiveRef.current = true;
    setHasEnteredExam(true);
  }

  useEffect(() => {
    if (!isOfficial || !hasEnteredExam || isAutoSubmitted) return;

    function handleBlockedInteraction(event: Event) {
      event.preventDefault();
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        void reportViolation("You left the test tab.");
      }
    }

    function handleFullscreenChange() {
      const fullscreen = Boolean(document.fullscreenElement);
      setIsFullscreen(fullscreen);
      if (!fullscreen && guardActiveRef.current) {
        void reportViolation("You exited fullscreen.");
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      const blocked =
        key === "f12" ||
        ((event.ctrlKey || event.metaKey) &&
          ["c", "x", "v", "a", "p", "s", "u"].includes(key)) ||
        ((event.ctrlKey || event.metaKey) &&
          event.shiftKey &&
          ["i", "j", "k", "c"].includes(key)) ||
        (event.metaKey &&
          event.altKey &&
          ["i", "j", "c", "u"].includes(key));
      if (blocked) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    document.addEventListener("contextmenu", handleBlockedInteraction);
    document.addEventListener("copy", handleBlockedInteraction);
    document.addEventListener("cut", handleBlockedInteraction);
    document.addEventListener("paste", handleBlockedInteraction);
    document.addEventListener("selectstart", handleBlockedInteraction);
    document.addEventListener("dragstart", handleBlockedInteraction);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("contextmenu", handleBlockedInteraction);
      document.removeEventListener("copy", handleBlockedInteraction);
      document.removeEventListener("cut", handleBlockedInteraction);
      document.removeEventListener("paste", handleBlockedInteraction);
      document.removeEventListener("selectstart", handleBlockedInteraction);
      document.removeEventListener("dragstart", handleBlockedInteraction);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange,
      );
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [hasEnteredExam, isAutoSubmitted, isOfficial, reportViolation]);

  useEffect(() => {
    if (attemptKind !== "OFFICIAL") return;
    return () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, [attemptKind]);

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

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (remainingSeconds > 0 && !isSubmitting) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isSubmitting, remainingSeconds]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (showConfirmation) {
        if (event.key === "Escape") {
          setShowConfirmation(false);
        }
        return;
      }
      if (remainingSeconds === 0 || isSubmitting) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        jumpToQuestion(currentIndex + 1);
      } else if (key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        jumpToQuestion(currentIndex - 1);
      } else if (key === "f") {
        event.preventDefault();
        if (currentQuestion) toggleFlag(currentQuestion.id);
      } else if (key === "u") {
        event.preventDefault();
        jumpToNextUnanswered();
      } else if (key === "n") {
        event.preventDefault();
        const unanswered = questions.find(
          (question) => !answersRef.current[question.id],
        );
        if (unanswered) {
          jumpToQuestion(
            questions.findIndex((question) => question.id === unanswered.id),
          );
        }
      } else if (["1", "2", "3", "4", "5", "6"].includes(event.key)) {
        event.preventDefault();
        const optionIndex = Number(event.key) - 1;
        const option = currentQuestion?.options[optionIndex];
        if (option) {
          const next = {
            ...answersRef.current,
            [currentQuestion.id]: option.id,
          };
          answersRef.current = next;
          setAnswers(next);
          queueSave();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    currentIndex,
    currentQuestion,
    isSubmitting,
    jumpToNextUnanswered,
    jumpToQuestion,
    queueSave,
    questions,
    remainingSeconds,
    showConfirmation,
    toggleFlag,
  ]);

  function chooseAnswer(questionId: string, optionId: string) {
    const next = { ...answersRef.current, [questionId]: optionId };
    answersRef.current = next;
    setAnswers(next);
    queueSave();
  }

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  if (isOfficial && !hasEnteredExam) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10">
        <section className="w-full max-w-lg rounded-3xl border border-indigo-200 bg-white p-7 shadow-sm sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-700">
            Official attempt
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-zinc-950">
            {testTitle}
          </h1>
          <ul className="mt-5 space-y-2 text-sm leading-6 text-zinc-700">
            <li>• The test opens in fullscreen. Leaving fullscreen is recorded.</li>
            <li>
              • Switching tabs or leaving this page {MAX_ATTEMPT_VIOLATIONS}{" "}
              times submits your test automatically.
            </li>
            <li>• Copying, pasting, and selecting text are disabled.</li>
            <li>• Keep this device connected; answers save automatically.</li>
          </ul>
          {guardError && (
            <p
              className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              role="alert"
            >
              {guardError}
            </p>
          )}
          {violationCount > 0 && (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {violationCount} of {MAX_ATTEMPT_VIOLATIONS} warnings already
              recorded on this attempt.
            </p>
          )}
          <button
            className="mt-6 min-h-12 w-full rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white transition hover:bg-indigo-800"
            onClick={() => void requestFullscreen()}
            type="button"
          >
            Enter fullscreen &amp; start
          </button>
        </section>
      </main>
    );
  }

  return (
    <main
      className="min-h-screen bg-zinc-50 px-4 py-8 sm:px-6 lg:py-12"
      style={{
        userSelect: isOfficial ? "none" : undefined,
        WebkitUserSelect: isOfficial ? "none" : undefined,
        WebkitTouchCallout: isOfficial ? "none" : undefined,
      }}
    >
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

        {isOfficial && violationCount > 0 && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-950"
            role="status"
          >
            <p>
              <span className="font-semibold">Exam rules:</span>{" "}
              {violationCount} of {MAX_ATTEMPT_VIOLATIONS} warnings recorded (
              {violationsRemaining} remaining).
            </p>
          </div>
        )}

        {violationNotice && isOfficial && !isAutoSubmitted && (
          <div
            aria-modal="true"
            className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/70 p-4"
            role="alertdialog"
          >
            <section className="w-full max-w-lg rounded-3xl border border-red-300 bg-white p-6 shadow-xl sm:p-8">
              <h2 className="text-xl font-semibold text-red-800">
                Warning {violationCount} of {MAX_ATTEMPT_VIOLATIONS}
              </h2>
              <p className="mt-3 leading-6 text-zinc-700">{violationNotice}</p>
              {!isFullscreen && (
                <p className="mt-3 text-sm text-zinc-600">
                  Return to fullscreen to keep taking the test.
                </p>
              )}
              <button
                className="mt-6 min-h-11 w-full rounded-xl bg-indigo-700 px-5 py-2.5 font-semibold text-white hover:bg-indigo-800"
                onClick={() => {
                  setViolationNotice(null);
                  if (!isFullscreen) {
                    void requestFullscreen();
                  }
                }}
                type="button"
              >
                {isFullscreen ? "Continue test" : "Return to fullscreen"}
              </button>
            </section>
          </div>
        )}

        {isAutoSubmitted && (
          <div
            aria-modal="true"
            className="fixed inset-0 z-30 flex items-center justify-center bg-zinc-950/70 p-4"
            role="alertdialog"
          >
            <section className="w-full max-w-lg rounded-3xl border border-red-300 bg-white p-6 shadow-xl sm:p-8">
              <h2 className="text-xl font-semibold text-red-800">
                Test submitted
              </h2>
              <p className="mt-3 leading-6 text-zinc-700">
                You reached {MAX_ATTEMPT_VIOLATIONS} warnings, so your test was
                submitted automatically. Redirecting to your result…
              </p>
            </section>
          </div>
        )}

        {remainingSeconds <= 300 &&
          remainingSeconds > 0 &&
          !timerWarningDismissed && (
            <div
              className="mb-5 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
              role="alert"
            >
              <p>
                <span className="font-semibold">Time warning:</span>{" "}
                {remainingSeconds <= 60
                  ? "Less than a minute left."
                  : "Five minutes or less remaining."}{" "}
                The test submits automatically when the timer reaches zero.
              </p>
              <button
                className="min-h-9 rounded-lg border border-amber-500 px-3 py-1.5 text-xs font-semibold hover:bg-amber-100"
                onClick={() => setTimerWarningDismissed(true)}
                type="button"
              >
                Dismiss
              </button>
            </div>
          )}

        <section
          aria-label="Question navigation"
          className="mb-5 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-zinc-900">
              Questions
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                disabled={unanswered.length === 0}
                onClick={jumpToNextUnanswered}
                type="button"
              >
                Jump to unanswered
              </button>
              <button
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                onClick={() => jumpToQuestion(0)}
                type="button"
              >
                Back to first
              </button>
            </div>
          </div>
          <ol className="mt-3 flex flex-wrap gap-2">
            {questions.map((question, index) => {
              const answered = Boolean(answers[question.id]);
              const flagged = Boolean(flaggedIds[question.id]);
              return (
                <li key={question.id}>
                  <button
                    aria-current={
                      index === currentIndex ? "true" : undefined
                    }
                    aria-label={`Question ${question.displayOrder}${answered ? ", answered" : ", unanswered"}${flagged ? ", flagged" : ""}`}
                    className={`relative min-h-10 min-w-10 rounded-lg border px-2 text-sm font-semibold transition ${
                      index === currentIndex ? "ring-2 ring-indigo-400 ring-offset-1" : ""
                    } ${
                      answered
                        ? "border-indigo-300 bg-indigo-50 text-indigo-900"
                        : "border-zinc-300 bg-white text-zinc-700"
                    }`}
                    onClick={() => jumpToQuestion(index)}
                    type="button"
                  >
                    {question.displayOrder}
                    {flagged && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-1 -top-1 block h-3 w-3 rounded-full bg-amber-500"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-xs text-zinc-500">
            Keyboard: <kbd className="font-mono">J</kbd>/<kbd className="font-mono">↓</kbd>{" "}
            next, <kbd className="font-mono">K</kbd>/<kbd className="font-mono">↑</kbd>{" "}
            previous, <kbd className="font-mono">U</kbd> or{" "}
            <kbd className="font-mono">N</kbd> next unanswered,{" "}
            <kbd className="font-mono">F</kbd> flag,{" "}
            <kbd className="font-mono">1</kbd>–<kbd className="font-mono">6</kbd> choose
            option.
          </p>
          {flaggedCount > 0 && (
            <p className="mt-2 text-xs font-medium text-amber-800">
              {flaggedCount} flagged {flaggedCount === 1 ? "question" : "questions"}.
            </p>
          )}
        </section>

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
          {questions.map((question, index) => {
            const flagged = Boolean(flaggedIds[question.id]);
            return (
            <fieldset
              className={`scroll-mt-36 rounded-3xl border bg-white p-6 shadow-sm sm:p-8 ${
                flagged ? "border-amber-400 ring-2 ring-amber-200" : "border-zinc-200"
              }`}
              key={question.id}
              ref={(element) => {
                questionRefs.current[index] = element;
              }}
            >
              <legend className="max-w-full font-semibold leading-7 text-zinc-950">
                <span className="mr-2 text-indigo-700">
                  {question.displayOrder}.
                </span>
                {question.questionText}
              </legend>
              <div className="mt-2 flex justify-end">
                <button
                  aria-pressed={flagged}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    flagged
                      ? "border-amber-500 bg-amber-100 text-amber-900"
                      : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
                  }`}
                  onClick={() => toggleFlag(question.id)}
                  type="button"
                >
                  {flagged ? "Flagged for review" : "Flag for review"}
                </button>
              </div>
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
            );
          })}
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
