import { z } from "zod";

export const createSubjectSchema = z.object({
  name: z.string().trim().min(1, "Subject name is required").max(100),
});