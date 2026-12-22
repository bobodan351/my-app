"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export default function AttemptLauncher({
  endpoint,
  label,
}: {
  endpoint: string;
  label: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [isStarting, setIsStarting] = useState(false);

  async function startAttempt() {
    setError("");
    setIsStarting(true);
    try {
      const response = await fetch(endpoint, { method: "POST" });
      const body: unknown = await response.json();
      if (!response.ok) {
        const message =
          isRecord(body) && typeof body.error === "string"
            ? body.error
            : `Request failed with status ${response.status}`;
        throw new Error(message);
      }

      if (
        !isRecord(body) ||
        !isRecord(body.attempt) ||
        typeof body.attempt.id !== "string"
      ) {
        throw new Error("The server returned an invalid attempt.");
      }

      router.push(`/attempts/${encodeURIComponent(body.attempt.id)}`);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not start the test.",
      );
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <div className="mt-6">
      {error && (
        <p
          className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {error}
        </p>
      )}
      <button
        className="min-h-12 w-full rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isStarting}
        onClick={startAttempt}
        type="button"
      >
        {isStarting ? "Preparing your attempt…" : label}
      </button>
    </div>
  );
}
