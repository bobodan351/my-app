import type { Metadata } from "next";
import { auth } from "@/auth";
import AuthPanel from "@/app/components/auth-panel";
import { getSafeCallbackPath } from "@/lib/auth-callback";
import { connection } from "next/server";
import { redirect } from "next/navigation";

export const instant = false;

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to SSBTFF to practise JAMB UTME, WAEC, NECO and Post-UTME CBT past questions and track your progress.",
  alternates: { canonical: "/signin" },
};

type PageProps = {
  searchParams: Promise<{ callbackUrl?: string }>;
};

export default async function SignInPage({ searchParams }: PageProps) {
  await connection();
  const [session, query] = await Promise.all([auth(), searchParams]);
  if (session?.user) {
    redirect(session.user.role === "ADMIN" ? "/admin/tests" : "/student");
  }

  return (
    <AuthPanel
      callbackUrl={getSafeCallbackPath(query.callbackUrl)}
      mode="signin"
    />
  );
}
