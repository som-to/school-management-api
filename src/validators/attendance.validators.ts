import { z } from "zod";

export const markSingleSchema = z.object({
  classId: z.string().uuid(),
  date: z.string().min(1),
  studentId: z.string().uuid(),
  status: z.enum(["present", "absent", "late", "excused", "half_day"]),
  remarks: z.string().optional(),
});

export const bulkMarkSchema = z.object({
  classId: z.string().uuid(),
  date: z.string().min(1),
  records: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(["present", "absent", "late", "excused", "half_day"]),
        remarks: z.string().optional(),
      }),
    )
    .min(1),
});
