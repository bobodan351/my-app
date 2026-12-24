import type { Metadata } from "next";
import { auth } from "@/auth";
import AuthPanel from "@/app/components/auth-panel";
import { getSafeCallbackPath } from "@/lib/auth-callback";
import { connection } from "next/server";
import { redirect } from "next/navigation";

export const instant = false;

export const metadata: Metadata = {
  title: "Create your student account",
  description:
    "Create a free SSBTFF student account and start practising Nigerian CBT exam questions for JAMB, WAEC, NECO and Post-UTME.",
  alternates: { canonical: "/signup" },
};

type PageProps = {
  searchParams: Promise<{ callbackUrl?: string }>;
};

export default async function SignUpPage({ searchParams }: PageProps) {
  await connection();
  const [session, query] = await Promise.all([auth(), searchParams]);
  if (session?.user) {
    redirect(session.user.role === "ADMIN" ? "/admin/tests" : "/student");
  }

  return (
    <AuthPanel
      callbackUrl={getSafeCallbackPath(query.callbackUrl)}
      mode="signup"
    />
  );
}
