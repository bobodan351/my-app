import { AuthorizationError, requireAdmin } from "@/modules/auth/authorization";
import { getAdminTestLeaderboard } from "@/services/leaderboard.service";
import { parseLeaderboardFilters } from "@/lib/leaderboard-query";
import { z } from "zod";

const pageSchema = z.coerce.number().int().min(1).max(100_000).default(1);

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
    const page = pageSchema.safeParse(url.searchParams.get("page") ?? "1");
    if (!page.success) {
      return Response.json({ error: "Invalid page number" }, { status: 400 });
    }
    const parsed = parseLeaderboardFilters({
      q: url.searchParams.get("q") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
    });

    const leaderboard = await getAdminTestLeaderboard(
      testId,
      page.data,
      parsed.filters,
    );
    if (!leaderboard) {
      return Response.json({ error: "Test not found" }, { status: 404 });
    }

    return Response.json(leaderboard, {
      status: 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
