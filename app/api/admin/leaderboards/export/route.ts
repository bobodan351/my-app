import { requireAdmin, AuthorizationError } from "@/modules/auth/authorization";
import { getAdminGeneralLeaderboard } from "@/services/leaderboard.service";
import { parseLeaderboardFilters, toCsv } from "@/lib/leaderboard-query";

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const url = new URL(request.url);
    const parsed = parseLeaderboardFilters({
      q: url.searchParams.get("q") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
    });

    const firstPage = await getAdminGeneralLeaderboard(1, parsed.filters);
    const rows = [...firstPage.rows];
    for (let page = 2; page <= firstPage.totalPages; page += 1) {
      const next = await getAdminGeneralLeaderboard(page, parsed.filters);
      rows.push(...next.rows);
    }

    const csv = toCsv(
      [
        "Rank",
        "Student",
        "Email",
        "Average percentage",
        "Tests completed",
        "Total points",
      ],
      rows.map((row) => [
        row.rank,
        row.studentName,
        row.studentEmail,
        row.averagePercentage,
        row.completedTests,
        row.totalPoints,
      ]),
    );

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="general-leaderboard.csv"',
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
