import { requireUser, AuthorizationError } from "@/modules/auth/authorization";

import { db } from "@/lib/db";

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role !== "STUDENT") {
      throw new AuthorizationError("Forbidden", 403);
    }
    const tests = await db.test.findMany({
      where: {
        status: "PUBLISHED",
      },
      orderBy: {
        publishedAt: "desc",
      },
      select: {
        id: true,
        title: true,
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
          select: {
            questions: true,
          },
        },
      },
    });

    return Response.json(tests, { status: 200 });
  } catch (error) {
    
    if (error instanceof AuthorizationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
