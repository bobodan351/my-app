"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeleteTestButton({
  testId,
  title,
  hasAttempts,
}: {
  testId: string;
  title: string;
  hasAttempts: boolean;
}) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  async function deleteTest() {
    if (
      !window.confirm(
        `Permanently delete “${title}”? This cannot be undone.`,
      )
    ) {
      return;
    }

    setError("");
    setIsDeleting(true);
    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(testId)}/delete`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : `Could not delete test (status ${response.status}).`;
        throw new Error(message);
      }
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not delete test.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isDeleting || hasAttempts}
        title={
          hasAttempts
            ? "Tests with student attempts cannot be deleted"
            : undefined
        }
        onClick={deleteTest}
        type="button"
      >
        {isDeleting ? "Deleting…" : "Delete"}
      </button>
      {error && (
        <p className="max-w-48 text-xs text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
