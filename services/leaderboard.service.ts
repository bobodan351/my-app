import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

const PAGE_SIZE = 50;

export type LeaderboardFilters = {
  search?: string;
  from?: Date;
  to?: Date;
};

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

export async function getAdminTestLeaderboard(
  testId: string,
  page = 1,
  filters: LeaderboardFilters = {},
) {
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
  const search = filters.search?.trim();
  const searchPattern = search ? `%${search.replace(/[\\%_]/g, "\\$&")}%` : null;
  const from = filters.from ?? null;
  const to = filters.to ?? null;

  const [totalAttempts, rows] = await Promise.all([
    db.$queryRaw<{ total: bigint }[]>(Prisma.sql`
      SELECT COUNT(*)::bigint AS "total"
      FROM "OfficialAttempt" AS attempt
      INNER JOIN "User" AS student ON student."id" = attempt."userId"
      WHERE attempt."testId" = ${testId}
        AND attempt."kind" = 'OFFICIAL'::"AttemptKind"
        AND attempt."status" = 'SUBMITTED'::"AttemptStatus"
        AND attempt."score" IS NOT NULL
        AND attempt."totalMarks" IS NOT NULL
        AND attempt."submittedAt" IS NOT NULL
        ${searchPattern ? Prisma.sql`AND (student."name" ILIKE ${searchPattern} OR student."email" ILIKE ${searchPattern})` : Prisma.empty}
        ${from ? Prisma.sql`AND attempt."submittedAt" >= ${from}` : Prisma.empty}
        ${to ? Prisma.sql`AND attempt."submittedAt" <= ${to}` : Prisma.empty}
    `),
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
        ${searchPattern ? Prisma.sql`AND (student."name" ILIKE ${searchPattern} OR student."email" ILIKE ${searchPattern})` : Prisma.empty}
        ${from ? Prisma.sql`AND attempt."submittedAt" >= ${from}` : Prisma.empty}
        ${to ? Prisma.sql`AND attempt."submittedAt" <= ${to}` : Prisma.empty}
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
    totalAttempts: Number(totalAttempts[0]?.total ?? BigInt(0)),
    totalPages: Math.max(
      1,
      Math.ceil(Number(totalAttempts[0]?.total ?? BigInt(0)) / PAGE_SIZE),
    ),
    rows: rows.map((row, index) => ({
      ...row,
      rank: offset + index + 1,
      percentage:
        row.totalMarks > 0 ? Math.round((row.score / row.totalMarks) * 100) : 0,
    })),
  };
}

function buildGeneralLeaderboardFilter(filters: LeaderboardFilters) {
  const search = filters.search?.trim();
  const searchPattern = search ? `%${search.replace(/[\\%_]/g, "\\$&")}%` : null;

  const conditions: Prisma.Sql[] = [
    Prisma.sql`attempt."kind" = 'OFFICIAL'::"AttemptKind"`,
    Prisma.sql`attempt."status" = 'SUBMITTED'::"AttemptStatus"`,
    Prisma.sql`attempt."score" IS NOT NULL`,
    Prisma.sql`attempt."totalMarks" > 0`,
    Prisma.sql`(student."role" = 'STUDENT'::"Role" OR (student."role" = 'ADMIN'::"Role" AND student."includeInLeaderboard" = true))`,
  ];

  if (searchPattern) {
    conditions.push(
      Prisma.sql`(student."name" ILIKE ${searchPattern} OR student."email" ILIKE ${searchPattern})`,
    );
  }
  if (filters.from) {
    conditions.push(Prisma.sql`attempt."submittedAt" >= ${filters.from}`);
  }
  if (filters.to) {
    conditions.push(Prisma.sql`attempt."submittedAt" <= ${filters.to}`);
  }

  return Prisma.join(conditions, " AND ");
}

export async function getAdminGeneralLeaderboard(
  page = 1,
  filters: LeaderboardFilters = {},
) {
  const offset = (page - 1) * PAGE_SIZE;
  const filterSql = buildGeneralLeaderboardFilter(filters);
  const [totalStudents, rows] = await Promise.all([
    db.$queryRaw<{ total: bigint }[]>(Prisma.sql`
      SELECT COUNT(*)::bigint AS "total"
      FROM (
        SELECT attempt."userId"
        FROM "OfficialAttempt" AS attempt
        INNER JOIN "User" AS student ON student."id" = attempt."userId"
        WHERE ${filterSql}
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
      WHERE ${filterSql}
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
