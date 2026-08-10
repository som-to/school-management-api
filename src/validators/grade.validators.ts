import { z } from "zod";

export const createGradeSchema = z.object({
  studentId: z.string().uuid(),
  subject: z.string().min(1),
  examType: z.string().min(1),
  examName: z.string().optional(),
  marksObtained: z.number().nonnegative(),
  totalMarks: z.number().positive(),
  remarks: z.string().nullish(),
  term: z.string().min(1),
  academicYear: z.string().min(1),
});

export const updateGradeSchema = createGradeSchema.partial().omit({ studentId: true });
