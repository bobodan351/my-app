"use client";

import { useState, type FormEvent } from "react";

type Subject = {
  id: string;
  name: string;
};

type ApiError = {
  error?: unknown;
};

type CreateTestResult = {
  id: string;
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

export default function CreateTestForm({
  initialSubjects,
}: {
  initialSubjects: Subject[];
}) {
  const [subjects, setSubjects] = useState(initialSubjects);
  const [subjectName, setSubjectName] = useState("");
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState(initialSubjects[0]?.id ?? "");
  const [timeLimit, setTimeLimit] = useState("30");
  const [windowLimit, setWindowLimit] = useState("60");
  const [questionCount, setQuestionCount] = useState("");
  const [resultReleasePolicy, setResultReleasePolicy] = useState<
    "AFTER_WINDOW_CLOSE" | "IMMEDIATE"
  >("AFTER_WINDOW_CLOSE");
  const [isAddingSubject, setIsAddingSubject] = useState(false);
  const [isCreatingTest, setIsCreatingTest] = useState(false);
  const [error, setError] = useState("");
  const [createdTest, setCreatedTest] = useState<CreateTestResult | null>(null);

  async function addSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsAddingSubject(true);

    try {
      const response = await fetch("/api/admin/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: subjectName }),
      });

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const result: unknown = await response.json();
      if (
        !isRecord(result) ||
        typeof result.id !== "string" ||
        typeof result.name !== "string"
      ) {
        throw new Error("The server returned an invalid subject response.");
      }

      const subject = { id: result.id, name: result.name };
      setSubjects((current) =>
        [...current, subject].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setSubjectId(subject.id);
      setSubjectName("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not create subject.",
      );
    } finally {
      setIsAddingSubject(false);
    }
  }

  async function createTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setCreatedTest(null);
    setIsCreatingTest(true);

    try {
      const response = await fetch("/api/admin/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          subjectId,
          timeLimitMinutes: Number(timeLimit),
          fullTimeWindowMinutes: Number(windowLimit),
          questionCount: questionCount.trim() ? Number(questionCount) : null,
          resultReleasePolicy,
        }),
      });

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const result: unknown = await response.json();
      if (!isRecord(result) || typeof result.id !== "string") {
        throw new Error("The server returned an invalid test response.");
      }

      setCreatedTest({ id: result.id });
      setTitle("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not create test.",
      );
    } finally {
      setIsCreatingTest(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            Test Driller · Admin
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-zinc-950">
            Create a test
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-zinc-600">
            Create a draft first. You can add and review its questions before
            publishing it for students.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
          <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-semibold text-zinc-950">
              Test details
            </h2>
            <form className="mt-6 space-y-5" onSubmit={createTest}>
              <div>
                <label
                  className="mb-2 block text-sm font-medium text-zinc-800"
                  htmlFor="test-title"
                >
                  Test name
                </label>
                <input
                  id="test-title"
                  maxLength={200}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="For example, Biology - Cell Structure"
                  required
                  value={title}
                  className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label
                  className="mb-2 block text-sm font-medium text-zinc-800"
                  htmlFor="test-subject"
                >
                  Subject
                </label>
                <select
                  id="test-subject"
                  onChange={(event) => setSubjectId(event.target.value)}
                  required
                  value={subjectId}
                  disabled={subjects.length === 0}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 disabled:bg-zinc-100"
                >
                  {subjects.length === 0 ? (
                    <option value="">Add a subject first</option>
                  ) : (
                    subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    className="mb-2 block text-sm font-medium text-zinc-800"
                    htmlFor="time-limit"
                  >
                    Time allowed (minutes)
                  </label>
                  <input
                    id="time-limit"
                    min={1}
                    onChange={(event) => setTimeLimit(event.target.value)}
                    required
                    type="number"
                    value={timeLimit}
                    className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label
                    className="mb-2 block text-sm font-medium text-zinc-800"
                    htmlFor="window-limit"
                  >
                    Official test window (minutes)
                  </label>
                  <input
                    id="window-limit"
                    min={1}
                    onChange={(event) => setWindowLimit(event.target.value)}
                    required
                    type="number"
                    value={windowLimit}
                    className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                  />
                </div>
              </div>

              <div>
                <label
                  className="mb-2 block text-sm font-medium text-zinc-800"
                  htmlFor="question-count"
                >
                  Questions per student (optional)
                </label>
                <input
                  id="question-count"
                  min={1}
                  onChange={(event) => setQuestionCount(event.target.value)}
                  placeholder="All questions"
                  type="number"
                  value={questionCount}
                  className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                />
                <p className="mt-2 text-sm leading-6 text-zinc-600">
                  Leave blank to draw all questions. Set a number to randomly
                  draw that many from the saved question bank for each student.
                </p>
              </div>

              <div>
                <label
                  className="mb-2 block text-sm font-medium text-zinc-800"
                  htmlFor="result-release-policy"
                >
                  When students can review correct answers
                </label>
                <select
                  id="result-release-policy"
                  onChange={(event) =>
                    setResultReleasePolicy(
                      event.target.value === "IMMEDIATE"
                        ? "IMMEDIATE"
                        : "AFTER_WINDOW_CLOSE",
                    )
                  }
                  value={resultReleasePolicy}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-zinc-950 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                >
                  <option value="AFTER_WINDOW_CLOSE">
                    After the shared test window closes
                  </option>
                  <option value="IMMEDIATE">
                    Immediately after submission
                  </option>
                </select>
                <p className="mt-2 text-sm leading-6 text-zinc-600">
                  Practice attempts always show review immediately. Official
                  attempts use this release setting.
                </p>
              </div>

              {error && (
                <p
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                  role="alert"
                >
                  {error}
                </p>
              )}

              {createdTest && (
                <div
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"
                  role="status"
                >
                  <p className="font-semibold">Draft created successfully.</p>
                  <p className="mt-1 break-all">
                    Test ID: <code>{createdTest.id}</code>
                  </p>
                  <a
                    className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white hover:bg-emerald-900"
                    href={`/admin/tests/${encodeURIComponent(createdTest.id)}/questions`}
                  >
                    Add and edit questions
                  </a>
                </div>
              )}

              <button
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white transition hover:bg-indigo-800 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={
                  isCreatingTest ||
                  subjects.length === 0 ||
                  !subjectId ||
                  !title.trim()
                }
                type="submit"
              >
                {isCreatingTest ? "Creating draft…" : "Create draft test"}
              </button>
            </form>
          </section>

          <aside className="space-y-6">
            <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-semibold text-zinc-950">
                Add a subject
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-600">
                Create a subject if it isn’t already in the list.
              </p>
              <form className="mt-5 space-y-3" onSubmit={addSubject}>
                <label className="sr-only" htmlFor="subject-name">
                  Subject name
                </label>
                <input
                  id="subject-name"
                  maxLength={100}
                  onChange={(event) => setSubjectName(event.target.value)}
                  placeholder="For example, Biology"
                  required
                  value={subjectName}
                  className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                />
                <button
                  className="min-h-11 w-full rounded-xl border border-zinc-300 px-4 py-2.5 font-medium text-zinc-800 transition hover:bg-zinc-50 focus:outline-none focus:ring-4 focus:ring-zinc-100 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isAddingSubject || !subjectName.trim()}
                  type="submit"
                >
                  {isAddingSubject ? "Adding subject…" : "Add subject"}
                </button>
              </form>
            </section>

            <section className="rounded-3xl bg-indigo-950 p-6 text-indigo-50 shadow-sm sm:p-7">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-200">
                Before students can take it
              </p>
              <ol className="mt-4 space-y-3 text-sm leading-6">
                <li>1. Create the draft.</li>
                <li>2. Add and check its questions and correct answers.</li>
                <li>3. Publish it when it is ready.</li>
              </ol>
              <p className="mt-4 text-xs leading-5 text-indigo-200">
                A draft is not visible in the student test list.
              </p>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
