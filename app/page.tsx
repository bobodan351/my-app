import type { Metadata } from "next";
import { auth } from "@/auth";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import {
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/seo";

export const instant = false;

export const metadata: Metadata = {
  title: {
    absolute: SITE_TITLE,
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: "website",
    locale: "en_NG",
    countryName: "Nigeria",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

const EXAMS_COVERED = [
  {
    id: "jamb-utme",
    name: "JAMB UTME",
    detail:
      "Practise realistic JAMB UTME CBT past questions with timed mock exams and instant answer review.",
  },
  {
    id: "waec",
    name: "WAEC (SSCE & GCE)",
    detail:
      "WAEC past questions and CBT practice for SSCE and GCE candidates across core subjects.",
  },
  {
    id: "neco",
    name: "NECO",
    detail:
      "NECO CBT practice and past questions to prepare for the June/July internal and external exams.",
  },
  {
    id: "nabteb",
    name: "NABTEB",
    detail:
      "NABTEB past questions and CBT mock exams for technical and vocational candidates.",
  },
  {
    id: "post-utme",
    name: "Post-UTME",
    detail:
      "University-specific Post-UTME CBT practice for top federal and state universities.",
  },
  {
    id: "nursing",
    name: "School of Nursing",
    detail:
      "School of Nursing entrance exam practice covering English, Mathematics, Biology, Chemistry and Physics.",
  },
  {
    id: "scholarship",
    name: "Scholarship & Aptitude",
    detail:
      "Scholarship and aptitude test practice for Nigerian undergraduate and secondary school scholarships.",
  },
];

const POST_UTME_UNIVERSITIES = [
  { id: "unilag-post-utme", name: "UNILAG", full: "University of Lagos" },
  { id: "ui-post-utme", name: "UI", full: "University of Ibadan" },
  { id: "oau-post-utme", name: "OAU", full: "Obafemi Awolowo University" },
  { id: "unn-post-utme", name: "UNN", full: "University of Nigeria, Nsukka" },
  { id: "abu-post-utme", name: "ABU", full: "Ahmadu Bello University" },
  { id: "lasu-post-utme", name: "LASU", full: "Lagos State University" },
  { id: "uniben-post-utme", name: "UNIBEN", full: "University of Benin" },
  { id: "uniport-post-utme", name: "UNIPORT", full: "University of Port Harcourt" },
  { id: "unilorin-post-utme", name: "UNILORIN", full: "University of Ilorin" },
  { id: "futa-post-utme", name: "FUTA", full: "Federal University of Technology, Akure" },
];

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en-NG",
    },
    {
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
    },
    {
      "@type": "ItemList",
      "@id": `${SITE_URL}/#exams`,
      name: "Nigerian CBT exams covered by SSBTFF",
      itemListElement: EXAMS_COVERED.map((exam, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: exam.name,
        description: exam.detail,
        url: `${SITE_URL}/#${exam.id}`,
      })),
    },
  ],
};

export default async function Home() {
  await connection();
  const session = await auth();
  if (session?.user) {
    redirect(session.user.role === "ADMIN" ? "/admin/tests" : "/student");
  }

  return (
    <main className="flex flex-1 flex-col bg-gradient-to-b from-indigo-50/80 to-zinc-50 px-4 py-14 sm:px-6">
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        type="application/ld+json"
      />
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
        <section>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-700">
            SSBTFF
          </p>
          <h1 className="mt-4 max-w-2xl text-4xl font-bold tracking-tight text-zinc-950 sm:text-6xl">
            Nigerian CBT Exam Simulator for JAMB, WAEC, NECO &amp; Post-UTME
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-zinc-600">
            Practise realistic Nigerian CBT past questions, take timed mock
            exams, review every answer, and track your progress — all in one
            place.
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

      <section
        aria-labelledby="exams-covered"
        className="mx-auto mt-16 w-full max-w-6xl"
      >
        <h2
          className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl"
          id="exams-covered"
        >
          Exams covered
        </h2>
        <p className="mt-2 max-w-3xl text-zinc-600">
          One Nigerian CBT exam simulator for JAMB UTME, WAEC, NECO, NABTEB,
          Post-UTME, School of Nursing, and scholarship aptitude tests.
        </p>
        <ul className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {EXAMS_COVERED.map((exam) => (
            <li
              className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm"
              id={exam.id}
              key={exam.id}
            >
              <h3 className="text-lg font-semibold text-zinc-950">
                {exam.name}
              </h3>
              <p className="mt-2 text-sm leading-6 text-zinc-600">
                {exam.detail}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="post-utme-universities"
        className="mx-auto mt-14 w-full max-w-6xl"
      >
        <h2
          className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl"
          id="post-utme-universities"
        >
          Post-UTME CBT practice by university
        </h2>
        <p className="mt-2 max-w-3xl text-zinc-600">
          Prepare for university-specific Post-UTME screening with CBT practice
          modelled on each school&apos;s past questions.
        </p>
        <ul className="mt-7 flex flex-wrap gap-3">
          {POST_UTME_UNIVERSITIES.map((university) => (
            <li
              className="rounded-full border border-indigo-200 bg-white px-4 py-2 text-sm font-medium text-indigo-900"
              key={university.id}
            >
              <span className="font-semibold">{university.name}</span> Post-UTME
              <span className="sr-only"> ({university.full})</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
