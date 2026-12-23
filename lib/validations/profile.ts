import { z } from "zod";

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    emailNotifications: z.boolean(),
    resultNotifications: z.boolean(),
    includeInLeaderboard: z.boolean().optional(),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
