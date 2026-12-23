import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { db } from "@/lib/db";

const PUBLISHED_TESTS_TAG = "published-tests";

export async function getPublishedTests() {
  "use cache: remote";

  cacheLife("minutes");
  cacheTag(PUBLISHED_TESTS_TAG);

  return db.test.findMany({
    where: {
      OR: [
        { status: "PUBLISHED" },
        { status: "ARCHIVED", publishedAt: { not: null } },
      ],
    },
    orderBy: { publishedAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      timeLimitMinutes: true,
      fullTimeWindowMinutes: true,
      publishedAt: true,
      subject: {
        select: {
          id: true,
          name: true,
        },
      },
      _count: {
        select: { questions: true },
      },
    },
  });
}

export function invalidatePublishedTests() {
  revalidateTag(PUBLISHED_TESTS_TAG, { expire: 0 });
}