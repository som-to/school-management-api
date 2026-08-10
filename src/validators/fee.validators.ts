import { z } from "zod";

export const createFeeSchema = z.object({
  studentId: z.string().uuid(),
  feeType: z.string().min(1),
  description: z.string().optional(),
  amount: z.number().positive(),
  discount: z.number().nonnegative().optional().default(0),
  fine: z.number().nonnegative().optional().default(0),
  dueDate: z.string().min(1),
  academicYear: z.string().min(1),
  term: z.string().min(1),
});

export const recordPaymentSchema = z.object({
  amount: z.number().positive(),
  paymentMode: z.enum(["cash", "card", "bank_transfer", "cheque", "online", "pos"]),
  transactionId: z.string().optional(),
});
