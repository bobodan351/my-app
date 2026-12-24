import { AuthorizationError, requireAdmin } from "@/modules/auth/authorization";
import { getLiveSnapshot } from "@/services/analytics.service";

export async function GET() {
  try {
    await requireAdmin();
    const snapshot = await getLiveSnapshot();
    return Response.json(snapshot, {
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
