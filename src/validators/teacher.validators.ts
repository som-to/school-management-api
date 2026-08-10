import { z } from "zod";

export const createTeacherSchema = z.object({
  employeeId: z.string().min(1),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().nullish(),
  designation: z.string().min(1),
  department: z.string().optional().default(""),
  qualification: z.string().optional().default(""),
  specialization: z.string().nullish(),
  experienceYears: z.number().int().nonnegative().optional().default(0),
  joiningDate: z.string().min(1),
  salary: z.number().nullish(),
  teacherType: z.enum(["full_time", "part_time", "contract", "visiting"]).optional().default("full_time"),
  bankName: z.string().nullish(),
  accountNumber: z.string().nullish(),
  emergencyContactName: z.string().nullish(),
  emergencyContactPhone: z.string().nullish(),
  bio: z.string().nullish(),
  status: z.enum(["active", "inactive", "on_leave", "suspended"]).optional().default("active"),
});

export const updateTeacherSchema = createTeacherSchema.partial();
