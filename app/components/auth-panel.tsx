import Link from "next/link";
import GoogleAuthButton from "./google-auth-button";

export default function AuthPanel({
  mode,
  callbackUrl,
}: {
  mode: "signin" | "signup";
  callbackUrl: string;
}) {
  const isSignup = mode === "signup";

  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-b from-indigo-50/80 to-zinc-50 px-4 py-14 sm:px-6">
      <section className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-7 shadow-xl shadow-indigo-950/5 sm:p-9">
        <div className="mb-7">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">
            Welcome to SSBTFF
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950">
            {isSignup ? "Create your student account" : "Welcome back"}
          </h1>
          <p className="mt-3 leading-6 text-zinc-600">
            {isSignup
              ? "Create an account securely with Google. Your first sign-in creates your student profile."
              : "Sign in securely with Google to continue to your tests and results."}
          </p>
        </div>

        <GoogleAuthButton
          callbackUrl={callbackUrl}
          label={isSignup ? "Continue with Google" : "Sign in with Google"}
        />

        <p className="mt-6 text-center text-sm text-zinc-600">
          {isSignup ? "Already have an account?" : "New to SSBTFF?"}{" "}
          <Link
            className="font-semibold text-indigo-700 hover:text-indigo-900"
            href={
              isSignup
                ? `/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`
                : `/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`
            }
          >
            {isSignup ? "Sign in" : "Create an account"}
          </Link>
        </p>

        <p className="mt-6 border-t border-zinc-100 pt-5 text-center text-xs leading-5 text-zinc-500">
          By continuing, you agree to use SSBTFF respectfully and keep your
          account secure.
        </p>
      </section>
    </main>
  );
}
