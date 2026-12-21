import { auth } from "@/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import CreateTestForm from "./test-form";

export const instant = false;

export default async function NewTestPage() {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/api/auth/signin?callbackUrl=%2Fadmin%2Ftests%2Fnew");
  }

  if (session.user.role !== "ADMIN") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-6 py-16">
        <section className="w-full rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-700">
            Admin access required
          </p>
          <h1 className="mt-3 text-3xl font-semibold text-zinc-950">
            You cannot create tests with this account
          </h1>
          <p className="mt-3 text-zinc-600">
            Sign in with an account that has the ADMIN role, then try again.
          </p>
        </section>
      </main>
    );
  }

  const subjects = await db.subject.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return <CreateTestForm initialSubjects={subjects} />;
}
