"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ArchiveTestButton({
  testId,
  title,
}: {
  testId: string;
  title: string;
}) {
  const router = useRouter();
  const [isArchiving, setIsArchiving] = useState(false);
  const [error, setError] = useState("");

  async function archiveTest() {
    if (
      !window.confirm(
        `Archive “${title}”? It will leave the active tests list. Existing results and leaderboard history will be kept.`,
      )
    ) {
      return;
    }

    setError("");
    setIsArchiving(true);
    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(testId)}/archive`,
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
            : `Could not archive test (status ${response.status}).`;
        throw new Error(message);
      }
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not archive test.",
      );
    } finally {
      setIsArchiving(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-50 disabled:cursor-wait disabled:opacity-60"
        disabled={isArchiving}
        onClick={archiveTest}
        type="button"
      >
        {isArchiving ? "Archiving…" : "Archive"}
      </button>
      {error && (
        <p className="max-w-48 text-xs text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
