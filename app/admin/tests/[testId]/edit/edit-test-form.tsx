"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Subject = { id: string; name: string };

export type EditableTest = {
  id: string;
  title: string;
  subjectId: string;
  timeLimitMinutes: number;
  fullTimeWindowMinutes: number;
  questionCount: number | null;
  resultReleasePolicy: "AFTER_WINDOW_CLOSE" | "IMMEDIATE";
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
    return `Request failed with status ${response.status}`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}

export default function EditTestForm({
  test,
  subjects,
}: {
  test: EditableTest;
  subjects: Subject[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(test.title);
  const [subjectId, setSubjectId] = useState(test.subjectId);
  const [timeLimit, setTimeLimit] = useState(String(test.timeLimitMinutes));
  const [windowLimit, setWindowLimit] = useState(
    String(test.fullTimeWindowMinutes),
  );
  const [questionCount, setQuestionCount] = useState(
    test.questionCount === null ? "" : String(test.questionCount),
  );
  const [resultReleasePolicy, setResultReleasePolicy] = useState<
    "AFTER_WINDOW_CLOSE" | "IMMEDIATE"
  >(test.resultReleasePolicy);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function saveTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    setIsSaving(true);

    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(test.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            subjectId,
            timeLimitMinutes: Number(timeLimit),
            fullTimeWindowMinutes: Number(windowLimit),
            questionCount: questionCount.trim() ? Number(questionCount) : null,
            resultReleasePolicy,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      setSaved(true);
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not save the test.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="mt-6 space-y-5" onSubmit={saveTest}>
      <div>
        <label
          className="mb-2 block text-sm font-medium text-zinc-800"
          htmlFor="edit-test-title"
        >
          Test name
        </label>
        <input
          className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
          id="edit-test-title"
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
          required
          value={title}
        />
      </div>

      <div>
        <label
          className="mb-2 block text-sm font-medium text-zinc-800"
          htmlFor="edit-test-subject"
        >
          Subject
        </label>
        <select
          className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
          id="edit-test-subject"
          onChange={(event) => setSubjectId(event.target.value)}
          required
          value={subjectId}
        >
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            className="mb-2 block text-sm font-medium text-zinc-800"
            htmlFor="edit-time-limit"
          >
            Time allowed (minutes)
          </label>
          <input
            className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            id="edit-time-limit"
            min={1}
            onChange={(event) => setTimeLimit(event.target.value)}
            required
            type="number"
            value={timeLimit}
          />
        </div>
        <div>
          <label
            className="mb-2 block text-sm font-medium text-zinc-800"
            htmlFor="edit-window-limit"
          >
            Official test window (minutes)
          </label>
          <input
            className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            id="edit-window-limit"
            min={1}
            onChange={(event) => setWindowLimit(event.target.value)}
            required
            type="number"
            value={windowLimit}
          />
        </div>
      </div>

      <div>
        <label
          className="mb-2 block text-sm font-medium text-zinc-800"
          htmlFor="edit-question-count"
        >
          Questions per student (optional)
        </label>
        <input
          className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
          id="edit-question-count"
          min={1}
          onChange={(event) => setQuestionCount(event.target.value)}
          placeholder="All questions"
          type="number"
          value={questionCount}
        />
      </div>

      <div>
        <label
          className="mb-2 block text-sm font-medium text-zinc-800"
          htmlFor="edit-result-release-policy"
        >
          When students can review correct answers
        </label>
        <select
          className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
          id="edit-result-release-policy"
          onChange={(event) =>
            setResultReleasePolicy(
              event.target.value === "IMMEDIATE"
                ? "IMMEDIATE"
                : "AFTER_WINDOW_CLOSE",
            )
          }
          value={resultReleasePolicy}
        >
          <option value="AFTER_WINDOW_CLOSE">
            After the shared test window closes
          </option>
          <option value="IMMEDIATE">Immediately after submission</option>
        </select>
      </div>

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
          Test details saved.
        </p>
      )}

      <button
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSaving || !title.trim() || !subjectId}
        type="submit"
      >
        {isSaving ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
