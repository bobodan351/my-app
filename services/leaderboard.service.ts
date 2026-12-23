import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

const PAGE_SIZE = 50;

type GeneralLeaderboardRow = {
  userId: string;
  studentName: string | null;
  studentEmail: string | null;
  averagePercentage: number;
  completedTests: number;
  totalPoints: number;
};

type LeaderboardRow = {
  attemptId: string;
  studentName: string | null;
  studentEmail: string | null;
  score: number;
  totalMarks: number;
  startedAt: Date;
  submittedAt: Date;
  timeTakenSeconds: number;
};

export async function getAdminTestLeaderboard(testId: string, page = 1) {
  const test = await db.test.findUnique({
    where: { id: testId },
    select: {
      id: true,
      title: true,
      status: true,
      subject: { select: { name: true } },
    },
  });

  if (!test) {
    return null;
  }

  const offset = (page - 1) * PAGE_SIZE;
  const [totalAttempts, rows] = await Promise.all([
    db.officialAttempt.count({
      where: {
        testId,
        kind: "OFFICIAL",
        status: "SUBMITTED",
        score: { not: null },
        totalMarks: { not: null },
        submittedAt: { not: null },
      },
    }),
    db.$queryRaw<LeaderboardRow[]>(Prisma.sql`
      SELECT
        attempt."id" AS "attemptId",
        student."name" AS "studentName",
        student."email" AS "studentEmail",
        attempt."score" AS "score",
        attempt."totalMarks" AS "totalMarks",
        attempt."startedAt" AS "startedAt",
        attempt."submittedAt" AS "submittedAt",
        FLOOR(EXTRACT(EPOCH FROM (attempt."submittedAt" - attempt."startedAt")))::int
          AS "timeTakenSeconds"
      FROM "OfficialAttempt" AS attempt
      INNER JOIN "User" AS student ON student."id" = attempt."userId"
      WHERE attempt."testId" = ${testId}
        AND attempt."kind" = 'OFFICIAL'::"AttemptKind"
        AND attempt."status" = 'SUBMITTED'::"AttemptStatus"
        AND attempt."score" IS NOT NULL
        AND attempt."totalMarks" IS NOT NULL
        AND attempt."submittedAt" IS NOT NULL
      ORDER BY
        (100.0 * attempt."score" / NULLIF(attempt."totalMarks", 0)) DESC,
        attempt."score" DESC,
        (attempt."submittedAt" - attempt."startedAt") ASC,
        attempt."submittedAt" ASC,
        attempt."id" ASC
      LIMIT ${PAGE_SIZE}
      OFFSET ${offset}
    `),
  ]);

  return {
    test,
    page,
    pageSize: PAGE_SIZE,
    totalAttempts,
    totalPages: Math.max(1, Math.ceil(totalAttempts / PAGE_SIZE)),
    rows: rows.map((row, index) => ({
      ...row,
      rank: offset + index + 1,
      percentage:
        row.totalMarks > 0 ? Math.round((row.score / row.totalMarks) * 100) : 0,
    })),
  };
}

export async function getAdminGeneralLeaderboard(page = 1) {
  const offset = (page - 1) * PAGE_SIZE;
  const [totalStudents, rows] = await Promise.all([
    db.$queryRaw<{ total: bigint }[]>(Prisma.sql`
      SELECT COUNT(*)::bigint AS "total"
      FROM (
        SELECT attempt."userId"
        FROM "OfficialAttempt" AS attempt
        INNER JOIN "User" AS student ON student."id" = attempt."userId"
        WHERE attempt."kind" = 'OFFICIAL'::"AttemptKind"
          AND attempt."status" = 'SUBMITTED'::"AttemptStatus"
          AND attempt."score" IS NOT NULL
          AND attempt."totalMarks" > 0
          AND student."role" = 'STUDENT'::"Role"
        GROUP BY attempt."userId"
      ) AS ranked_students
    `),
    db.$queryRaw<GeneralLeaderboardRow[]>(Prisma.sql`
      SELECT
        student."id" AS "userId",
        student."name" AS "studentName",
        student."email" AS "studentEmail",
        ROUND(AVG(100.0 * attempt."score" / attempt."totalMarks")::numeric, 1)::float8
          AS "averagePercentage",
        COUNT(*)::int AS "completedTests",
        SUM(attempt."score")::int AS "totalPoints"
      FROM "OfficialAttempt" AS attempt
      INNER JOIN "User" AS student ON student."id" = attempt."userId"
      WHERE attempt."kind" = 'OFFICIAL'::"AttemptKind"
        AND attempt."status" = 'SUBMITTED'::"AttemptStatus"
        AND attempt."score" IS NOT NULL
        AND attempt."totalMarks" > 0
        AND student."role" = 'STUDENT'::"Role"
      GROUP BY student."id", student."name", student."email"
      ORDER BY
        "averagePercentage" DESC,
        "completedTests" DESC,
        "totalPoints" DESC,
        student."id" ASC
      LIMIT ${PAGE_SIZE}
      OFFSET ${offset}
    `),
  ]);

  const total = Number(totalStudents[0]?.total ?? BigInt(0));
  return {
    page,
    pageSize: PAGE_SIZE,
    totalStudents: total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((row, index) => ({
      ...row,
      rank: offset + index + 1,
    })),
  };
}

export async function getAdminLeaderboardTestOptions(page = 1) {
  const offset = (page - 1) * PAGE_SIZE;
  const [totalTests, tests] = await Promise.all([
    db.test.count(),
    db.test.findMany({
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip: offset,
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        status: true,
        publishedAt: true,
        updatedAt: true,
        subject: { select: { name: true } },
        _count: {
          select: {
            questions: true,
            officialAttempts: {
              where: {
                kind: "OFFICIAL",
                status: "SUBMITTED",
                score: { not: null },
              },
            },
          },
        },
      },
    }),
  ]);

  return {
    page,
    pageSize: PAGE_SIZE,
    totalTests,
    totalPages: Math.max(1, Math.ceil(totalTests / PAGE_SIZE)),
    tests,
  };
}
