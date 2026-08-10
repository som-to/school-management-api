import { z } from "zod";

export const createAnnouncementSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  type: z.enum(["general", "academic", "emergency", "event", "holiday"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  targetAudience: z.enum(["all", "students", "teachers", "parents", "class"]),
  targetClassId: z.string().uuid().nullish(),
  expiresAt: z.string().nullish(),
  isImportant: z.boolean().optional().default(false),
  status: z.enum(["draft", "published"]).optional().default("draft"),
});

export const updateAnnouncementSchema = createAnnouncementSchema.partial();
