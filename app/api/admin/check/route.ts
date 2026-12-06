import {
  AuthorizationError,
  requireAdmin,
} from "@/modules/auth/authorization";

export async function GET() {
  try {
    const user = await requireAdmin();

    return Response.json({
      message: "Admin access granted",
      userId: user.id,
      role: user.role,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { error: error.message },
        { status: error.status }
      );
    }

    throw error;
  }
}