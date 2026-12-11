import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { db } from "@/lib/db";

const result = NextAuth({
  debug: process.env.NODE_ENV !== "production",
  adapter: PrismaAdapter(db),
  providers: [Google],
  callbacks: {
    session({ session, user }) {
      session.user = {
        ...session.user,
        id: user.id,
        role: user.role,
      };
      return session;
    },
  },
});

export const { handlers, auth } = result;
