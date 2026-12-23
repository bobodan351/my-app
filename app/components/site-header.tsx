import Link from "next/link";
import { auth } from "@/auth";
import { connection } from "next/server";
import SignOutButton from "./sign-out-button";

export default async function SiteHeader() {
  await connection();
  const session = await auth();

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          className="flex items-center gap-2 font-bold tracking-tight text-zinc-950"
          href="/"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-700 text-sm text-white">
            SS
          </span>
          <span>SSBTFF</span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="flex items-center gap-1 sm:gap-3"
        >
          {session?.user ? (
            <>
              <Link
                className="hidden max-w-48 truncate text-sm text-zinc-500 hover:text-zinc-900 sm:inline"
                href="/account"
              >
                {session.user.name ?? session.user.email}
              </Link>
              <Link
                className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                href="/account"
              >
                Account
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <Link
                className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                href="/signin"
              >
                Sign in
              </Link>
              <Link
                className="hidden rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800 sm:inline-flex"
                href="/signup"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
