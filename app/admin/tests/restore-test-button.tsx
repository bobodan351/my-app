"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RestoreTestButton({
  testId,
  title,
}: {
  testId: string;
  title: string;
}) {
  const router = useRouter();
  const [isRestoring, setIsRestoring] = useState(false);
  const [error, setError] = useState("");

  async function restoreTest() {
    if (
      !window.confirm(
        `Restore “${title}”? It will return to its previous status (published or draft).`,
      )
    ) {
      return;
    }

    setError("");
    setIsRestoring(true);
    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(testId)}/restore`,
        { method: "POST" },
      );
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : `Could not restore test (status ${response.status}).`;
        throw new Error(message);
      }
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not restore test.",
      );
    } finally {
      setIsRestoring(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-60"
        disabled={isRestoring}
        onClick={restoreTest}
        type="button"
      >
        {isRestoring ? "Restoring…" : "Restore"}
      </button>
      {error && (
        <p className="max-w-48 text-xs text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
