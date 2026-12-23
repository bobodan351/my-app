"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function UnpublishTestButton({
  testId,
  title,
}: {
  testId: string;
  title: string;
}) {
  const router = useRouter();
  const [isUnpublishing, setIsUnpublishing] = useState(false);
  const [error, setError] = useState("");

  async function unpublishTest() {
    if (
      !window.confirm(
        `Unpublish “${title}”? It will return to draft and in-progress official attempts will be invalidated.`,
      )
    ) {
      return;
    }

    setError("");
    setIsUnpublishing(true);
    try {
      const response = await fetch(
        `/api/admin/tests/${encodeURIComponent(testId)}/unpublish`,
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
            : `Could not unpublish test (status ${response.status}).`;
        throw new Error(message);
      }
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not unpublish test.",
      );
    } finally {
      setIsUnpublishing(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-50 disabled:cursor-wait disabled:opacity-60"
        disabled={isUnpublishing}
        onClick={unpublishTest}
        type="button"
      >
        {isUnpublishing ? "Unpublishing…" : "Unpublish"}
      </button>
      {error && (
        <p className="max-w-48 text-xs text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
