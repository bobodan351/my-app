"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type LiveSummary = {
  officialInProgress: number;
  practiceInProgress: number;
  activeInLastFiveMinutes: number;
  activeSessions: number;
  recentWindowMinutes: number;
};

export type LiveTest = {
  testId: string;
  title: string;
  subjectName: string;
  status: string;
  started: number;
  completed: number;
  inProgressNow: number;
  invalidated: number;
  completionRate: number;
};

export type LiveAttempt = {
  attemptId: string;
  studentName: string | null;
  studentEmail: string | null;
  testTitle: string;
  kind: "OFFICIAL" | "PRACTICE";
  startedAt: string;
  expiresAt: string;
  lastActivityAt: string;
  secondsRemaining: number;
};

export type LiveSnapshot = {
  generatedAt: string;
  summary: LiveSummary;
  tests: LiveTest[];
  attempts: LiveAttempt[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLiveSnapshot(value: unknown): value is LiveSnapshot {
  return (
    isRecord(value) &&
    value.type === "snapshot" &&
    typeof value.generatedAt === "string" &&
    isRecord(value.summary) &&
    Array.isArray(value.tests) &&
    Array.isArray(value.attempts)
  );
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-950">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

type ConnectionState = "connecting" | "live" | "polling";

const POLL_INTERVAL_MS = 10_000;

export default function LiveActivityPanel({
  initial,
}: {
  initial: LiveSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<LiveSnapshot>(initial);
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [now, setNow] = useState(() => Date.now());
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const attemptsRef = useRef(0);
  const unmountedRef = useRef(false);
  const pollingRef = useRef(false);

  const applySnapshot = useCallback((message: unknown) => {
    if (!isLiveSnapshot(message)) return;
    setSnapshot({
      generatedAt: message.generatedAt,
      summary: message.summary,
      tests: message.tests,
      attempts: message.attempts,
    });
    setNow(Date.now());
  }, []);

  const pollOnce = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/analytics/live", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const body: unknown = await response.json();
      applySnapshot(body);
    } catch {
      // Keep polling; the next tick may succeed.
    }
  }, [applySnapshot]);

  const stopPolling = useCallback(() => {
    pollingRef.current = false;
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const startPolling = useCallback(() => {
    if (pollingRef.current) return;
    pollingRef.current = true;
    setConnection("polling");
    void pollOnce();
    pollTimerRef.current = window.setInterval(() => {
      void pollOnce();
    }, POLL_INTERVAL_MS);
  }, [pollOnce]);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/live/ws`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      startPolling();
      const delay = Math.min(30_000, 1_000 * 2 ** attemptsRef.current);
      attemptsRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(connect, delay);
      return;
    }
    socketRef.current = socket;
    const connectTimeout = window.setTimeout(() => {
      if (socketRef.current === socket && socket.readyState !== WebSocket.OPEN) {
        startPolling();
        socket.close();
      }
    }, 5_000);

    socket.onopen = () => {
      window.clearTimeout(connectTimeout);
      attemptsRef.current = 0;
      stopPolling();
      setConnection("live");
    };
    socket.onmessage = (event) => {
      try {
        applySnapshot(JSON.parse(String(event.data)));
      } catch {
        // Ignore malformed messages.
      }
    };
    socket.onerror = () => {
      // onclose handles reconnection.
    };
    socket.onclose = () => {
      window.clearTimeout(connectTimeout);
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      if (unmountedRef.current) return;
      startPolling();
      const delay = Math.min(30_000, 1_000 * 2 ** attemptsRef.current);
      attemptsRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(connect, delay);
    };
  }, [applySnapshot, startPolling, stopPolling]);

  useEffect(() => {
    unmountedRef.current = false;
    connect();
    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      stopPolling();
      socketRef.current?.close();
    };
  }, [connect, stopPolling]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const { summary, tests, attempts } = snapshot;

  return (
    <section className="mb-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-zinc-950">Live activity</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Updates automatically. Last update{" "}
            {new Date(snapshot.generatedAt).toLocaleTimeString()}.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
            connection === "live"
              ? "bg-emerald-100 text-emerald-900"
              : "bg-amber-100 text-amber-900"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              connection === "live" ? "bg-emerald-600" : "bg-amber-600"
            }`}
          />
          {connection === "live"
            ? "Live"
            : connection === "connecting"
              ? "Connecting…"
              : "Polling (live updates reconnecting)"}
        </span>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          hint="Official attempts with time remaining"
          label="Taking official test now"
          value={summary.officialInProgress}
        />
        <StatCard
          hint="Practice attempts with time remaining"
          label="Taking practice now"
          value={summary.practiceInProgress}
        />
        <StatCard
          hint={`Attempts saved in the last ${summary.recentWindowMinutes} minutes`}
          label="Recently active attempts"
          value={summary.activeInLastFiveMinutes}
        />
        <StatCard
          hint="Un-expired Auth.js sessions (approximate)"
          label="Active sessions"
          value={summary.activeSessions}
        />
      </div>

      <div className="mb-8 overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-100 px-5 py-4 sm:px-6">
          <h3 className="font-semibold text-zinc-950">Participation by test</h3>
        </div>
        {tests.length === 0 ? (
          <p className="p-6 text-sm text-zinc-600">
            No official attempts have been started yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Test</th>
                  <th className="px-5 py-3 font-semibold">Started</th>
                  <th className="px-5 py-3 font-semibold">Completed</th>
                  <th className="px-5 py-3 font-semibold">In progress now</th>
                  <th className="px-5 py-3 font-semibold">Invalidated</th>
                  <th className="px-5 py-3 font-semibold">Completion rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {tests.map((test) => (
                  <tr key={test.testId}>
                    <td className="max-w-[22rem] px-5 py-3">
                      <p className="truncate font-medium text-zinc-950">
                        {test.title}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {test.subjectName} · {test.status.toLowerCase()}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-zinc-800">{test.started}</td>
                    <td className="px-5 py-3 text-zinc-800">{test.completed}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          test.inProgressNow > 0
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {test.inProgressNow}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-zinc-800">{test.invalidated}</td>
                    <td className="px-5 py-3 text-zinc-800">
                      {test.completionRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-100 px-5 py-4 sm:px-6">
          <h3 className="font-semibold text-zinc-950">
            Students in a test right now
          </h3>
          <p className="mt-1 text-xs text-zinc-500">
            Showing up to 50 active attempts, ordered by time remaining.
          </p>
        </div>
        {attempts.length === 0 ? (
          <p className="p-6 text-sm text-zinc-600">
            Nobody is taking a timed attempt at the moment.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="bg-zinc-100 text-xs uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Student</th>
                  <th className="px-5 py-3 font-semibold">Test</th>
                  <th className="px-5 py-3 font-semibold">Kind</th>
                  <th className="px-5 py-3 font-semibold">Started</th>
                  <th className="px-5 py-3 font-semibold">Time left</th>
                  <th className="px-5 py-3 font-semibold">Last activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {attempts.map((attempt) => {
                  const secondsRemaining = Math.max(
                    0,
                    Math.floor(
                      (new Date(attempt.expiresAt).getTime() - now) / 1000,
                    ),
                  );
                  return (
                    <tr key={attempt.attemptId}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-zinc-950">
                          {attempt.studentName || "Unnamed student"}
                        </p>
                        {attempt.studentEmail && (
                          <p className="text-xs text-zinc-500">
                            {attempt.studentEmail}
                          </p>
                        )}
                      </td>
                      <td className="max-w-[18rem] truncate px-5 py-3 text-zinc-800">
                        {attempt.testTitle}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            attempt.kind === "OFFICIAL"
                              ? "bg-indigo-100 text-indigo-800"
                              : "bg-zinc-100 text-zinc-700"
                          }`}
                        >
                          {attempt.kind === "OFFICIAL" ? "Official" : "Practice"}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-sm text-zinc-600">
                        {new Date(attempt.startedAt).toLocaleTimeString()}
                      </td>
                      <td className="px-5 py-3 font-mono text-zinc-800">
                        {formatDuration(secondsRemaining)}
                      </td>
                      <td className="px-5 py-3 text-sm text-zinc-600">
                        {new Date(attempt.lastActivityAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
