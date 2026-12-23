"use client";

import { signOut } from "next-auth/react";

export default function SignOutButton() {
  return (
    <button
      className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950"
      onClick={() => signOut({ redirectTo: "/" })}
      type="button"
    >
      Sign out
    </button>
  );
}
