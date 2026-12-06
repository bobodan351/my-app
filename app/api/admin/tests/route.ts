import { requireAdmin, AuthorizationError } from "@/modules/auth/authorization";
import { createTestSchema } from "@/lib/validations/test";
import { createTest } from "@/services/test.service";
import { Prisma } from "@prisma/client";

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const body = await request.json();
    const validation = createTestSchema.safeParse(body);

    if (!validation.success) {
      return Response.json(
        { error: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const test = await createTest(validation.data);
 
    return Response.json(test, { status: 201 });
  } catch (error) {
if (error instanceof AuthorizationError) {
  return Response.json(
    { error: error.message },
    { status: error.status }
  );
}
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return Response.json(
        { error: "A test with this title already exists for this subject" },
        { status: 409 }
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return Response.json(
        { error: "The selected subject does not exist" },
        { status: 400 }
      );
    }

    throw error;
  }
}
