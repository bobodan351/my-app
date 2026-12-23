import { auth } from "@/auth";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";

export const instant = false;

export default async function Home() {
  await connection();
  const session = await auth();
  if (session?.user) {
    redirect(session.user.role === "ADMIN" ? "/admin/tests" : "/student");
  }

  return (
    <main className="flex flex-1 items-center bg-gradient-to-b from-indigo-50/80 to-zinc-50 px-4 py-14 sm:px-6">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
        <section>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            SSBTFF
          </p>
          <h1 className="mt-4 max-w-2xl text-4xl font-bold tracking-tight text-zinc-950 sm:text-6xl">
            Practice with confidence. See your progress.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-zinc-600">
            Take focused assessments, review your results, and build confidence
            one question at a time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-indigo-700 px-6 py-3 font-semibold text-white hover:bg-indigo-800"
              href="/signin"
            >
              Sign in
            </Link>
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-zinc-300 bg-white px-6 py-3 font-semibold text-zinc-800 hover:bg-zinc-50"
              href="/signup"
            >
              Create student account
            </Link>
          </div>
        </section>
        <aside className="rounded-3xl border border-indigo-100 bg-white p-7 shadow-xl shadow-indigo-950/5 sm:p-9">
          <h2 className="text-xl font-semibold text-zinc-950">
            A clear path to progress
          </h2>
          <ol className="mt-6 space-y-5">
            {[
              ["Choose", "Open a published test from your student workspace."],
              ["Focus", "Answer at your own pace within the test time limit."],
              ["Improve", "Review your score and learn from your answers."],
            ].map(([title, detail], index) => (
              <li className="flex gap-4" key={title}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-800">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-zinc-950">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-zinc-600">
                    {detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </main>
  );
}
