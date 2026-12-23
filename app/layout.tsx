import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import SiteHeader from "./components/site-header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "SSBTFF",
    template: "%s | SSBTFF",
  },
  description: "Prepare, practise, and track your progress with SSBTFF.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-50 text-zinc-950">
        <Suspense
          fallback={
            <header className="min-h-16 border-b border-zinc-200 bg-white" />
          }
        >
          <SiteHeader />
        </Suspense>
        {children}
        <footer className="mt-auto border-t border-zinc-200 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-5 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>SSBTFF</span>
            <span>Practice with purpose. Track your progress.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
