import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex-1">
      <div className="border-b border-zinc-200 bg-white">
        <nav
          aria-label="Student navigation"
          className="mx-auto flex max-w-7xl gap-2 px-4 py-2 sm:px-6"
        >
          <Link
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            href="/student"
          >
            My tests
          </Link>
          <Link
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            href="/student/results"
          >
            My results
          </Link>
        </nav>
      </div>
      {children}
    </div>
  );
}
