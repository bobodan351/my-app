"use client";

import { signIn } from "next-auth/react";

export default function GoogleAuthButton({
  callbackUrl,
  label,
}: {
  callbackUrl: string;
  label: string;
}) {
  return (
    <button
      className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white transition hover:bg-indigo-800 focus:outline-none focus:ring-4 focus:ring-indigo-200"
      onClick={() => signIn("google", { callbackUrl })}
      type="button"
    >
      <span
        aria-hidden="true"
        className="grid h-6 w-6 place-items-center rounded bg-white text-sm font-bold text-indigo-700"
      >
        G
      </span>
      {label}
    </button>
  );
}
