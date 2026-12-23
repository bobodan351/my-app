import { db } from "@/lib/db";
import { updateProfileSchema } from "@/lib/validations/profile";
import { AuthorizationError, requireUser } from "@/modules/auth/authorization";

export async function GET() {
  try {
    const user = await requireUser();
    const profile = await db.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        emailNotifications: true,
        resultNotifications: true,
        includeInLeaderboard: true,
      },
    });
    if (!profile) {
      return Response.json({ error: "Account not found" }, { status: 404 });
    }
    return Response.json(profile, {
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

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const validation = updateProfileSchema.safeParse(body);
    if (!validation.success) {
      return Response.json(
        { error: validation.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const data = validation.data;
    const profile = await db.user.update({
      where: { id: user.id },
      data: {
        name: data.name,
        emailNotifications: data.emailNotifications,
        resultNotifications: data.resultNotifications,
        ...(data.includeInLeaderboard !== undefined
          ? { includeInLeaderboard: data.includeInLeaderboard }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        emailNotifications: true,
        resultNotifications: true,
        includeInLeaderboard: true,
      },
    });

    return Response.json(profile, { status: 200 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
