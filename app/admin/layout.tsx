import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex-1">
      <div className="border-b border-zinc-200 bg-white">
        <nav
          aria-label="Admin navigation"
          className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-2 sm:px-6"
        >
          <Link
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            href="/admin/tests"
          >
            Test management
          </Link>
          <Link
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            href="/admin/tests/new"
          >
            Create test
          </Link>
          <Link
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            href="/admin/leaderboards"
          >
            Leaderboards
          </Link>
          <Link
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            href="/admin/analytics"
          >
            Analytics
          </Link>
        </nav>
      </div>
      {children}
    </div>
  );
}
