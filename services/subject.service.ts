import { db } from "@/lib/db";

export async function createSubject(name: string) {
  return db.subject.create({
    data: { name },
  });
}