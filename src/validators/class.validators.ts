import { z } from "zod";

export const createClassSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  section: z.string().optional().default(""),
  academicYear: z.string().min(1),
  grade: z.coerce.number().int().optional(),
  capacity: z.number().int().positive().optional().default(50),
  currentStrength: z.number().int().nonnegative().optional(),
  classTeacherId: z.string().uuid().nullish(),
  classroom: z.string().nullish(),
  status: z.enum(["active", "inactive", "archived"]).optional().default("active"),
});

export const updateClassSchema = createClassSchema.partial();
