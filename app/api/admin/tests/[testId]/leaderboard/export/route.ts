import { requireAdmin, AuthorizationError } from "@/modules/auth/authorization";
import { getAdminTestLeaderboard } from "@/services/leaderboard.service";
import {
  parseLeaderboardFilters,
  toCsv,
} from "@/lib/leaderboard-query";

type RouteContext = {
  params: Promise<{ testId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { testId } = await context.params;
    if (!testId || testId.length > 100) {
      return Response.json({ error: "Invalid test ID" }, { status: 400 });
    }

    const url = new URL(request.url);
    const parsed = parseLeaderboardFilters({
      q: url.searchParams.get("q") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
    });

    const firstPage = await getAdminTestLeaderboard(
      testId,
      1,
      parsed.filters,
    );
    if (!firstPage) {
      return Response.json({ error: "Test not found" }, { status: 404 });
    }

    const rows = [...firstPage.rows];
    for (let page = 2; page <= firstPage.totalPages; page += 1) {
      const next = await getAdminTestLeaderboard(testId, page, parsed.filters);
      if (!next) break;
      rows.push(...next.rows);
    }

    const csv = toCsv(
      [
        "Rank",
        "Student",
        "Email",
        "Score",
        "Total marks",
        "Percentage",
        "Time taken (seconds)",
        "Submitted at",
      ],
      rows.map((row) => [
        row.rank,
        row.studentName,
        row.studentEmail,
        row.score,
        row.totalMarks,
        row.percentage,
        row.timeTakenSeconds,
        row.submittedAt.toISOString(),
      ]),
    );

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="leaderboard-${testId}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
