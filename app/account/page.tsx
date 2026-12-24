import type { Metadata } from "next";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import AccountPanel from "@/app/components/account-panel";
import { getCurrentUserProfile } from "@/lib/user-profile";

export const instant = false;

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Faccount");
  }

  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect("/");
  }

  return (
    <main className="min-h-[70vh] px-4 py-10 sm:px-6 lg:py-14">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
            Account
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
            Account settings
          </h1>
          <p className="mt-2 text-zinc-600">
            Update your display name, notification preferences, and manage your
            account.
          </p>
        </header>

        <AccountPanel profile={profile} />

        <div className="mt-8">
          <Link
            className="text-sm font-medium text-indigo-700 hover:text-indigo-900"
            href={profile.role === "ADMIN" ? "/admin/tests" : "/student"}
          >
            ← Back to workspace
          </Link>
        </div>
      </div>
    </main>
  );
}
