import { auth } from "@/auth";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import ResultViewer from "./result-viewer";

export const instant = false;

type PageProps = {
  params: Promise<{ attemptId: string }>;
};

export default async function AttemptResultPage({ params }: PageProps) {
  await connection();
  const session = await auth();

  if (!session?.user) {
    redirect("/signin?callbackUrl=%2Fstudent");
  }
  if (session.user.role !== "STUDENT") {
    redirect("/");
  }

  const { attemptId } = await params;
  if (!attemptId || attemptId.length > 100) {
    notFound();
  }

  return <ResultViewer attemptId={attemptId} />;
}
