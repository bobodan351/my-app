import { db } from "@/lib/db";
import { AuthorizationError, requireUser } from "@/modules/auth/authorization";

export async function DELETE() {
  try {
    const user = await requireUser();
    const existing = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new AuthorizationError("Account not found", 401);
    }

    await db.user.delete({ where: { id: user.id } });
    return Response.json({ deleted: true }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
