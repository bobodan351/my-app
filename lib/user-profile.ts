import { auth } from "@/auth";
import { db } from "@/lib/db";

export type CurrentUserProfile = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: "STUDENT" | "ADMIN";
  emailNotifications: boolean;
  resultNotifications: boolean;
  includeInLeaderboard: boolean;
};

function serializeUser(user: {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: "STUDENT" | "ADMIN";
  emailNotifications: boolean;
  resultNotifications: boolean;
  includeInLeaderboard: boolean;
}): CurrentUserProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    role: user.role,
    emailNotifications: user.emailNotifications,
    resultNotifications: user.resultNotifications,
    includeInLeaderboard: user.includeInLeaderboard,
  };
}

export async function getCurrentUserProfile() {
  const session = await auth();
  if (!session?.user) {
    return null;
  }
  const user = await db.user.findUnique({
    where: { id: session.user.id },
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
  return user ? serializeUser(user) : null;
}
