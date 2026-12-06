import {
  AuthorizationError,
  requireAdmin,
} from "@/modules/auth/authorization";
import { createSubjectSchema } from "@/lib/validations/subject";
import { createSubject } from "@/services/subject.service";
import { Prisma } from "@prisma/client";

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const body = await request.json();
    const validation = createSubjectSchema.safeParse(body);

    if (!validation.success) {
      return Response.json(
        { error: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const subject = await createSubject(validation.data.name);

    return Response.json(subject, { status: 201 });
  }  catch (error) {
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
        { error: "A subject with this name already exists" },
        { status: 409 }
      );
    }

    throw error;
  }
}