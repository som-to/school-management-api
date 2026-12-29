import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { and, desc, eq, lt, ne, sql } from "drizzle-orm";
import { db } from "../config/db.js";
import { classes, fees, students, users } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { assertCanViewStudent, findOwnStudentId } from "../utils/studentAccess.js";
import { parseListQuery } from "../utils/pagination.js";
import { toFeeDto } from "../utils/mappers.js";
import { createFeeSchema, recordPaymentSchema } from "../validators/fee.validators.js";

function feeSelect() {
  return db
    .select({ fee: fees, student: students, user: users, class: classes })
    .from(fees)
    .leftJoin(students, eq(fees.studentId, students.id))
    .leftJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(fees.classId, classes.id));
}

function toDto(row: { fee: typeof fees.$inferSelect; student: typeof students.$inferSelect | null; user: typeof users.$inferSelect | null; class: typeof classes.$inferSelect | null }) {
  return toFeeDto({
    ...row.fee,
    student: row.student && row.user ? { ...row.student, user: row.user } : null,
    class: row.class,
  });
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset, status, classId } = parseListQuery(req);
  const clauses = [];
  if (status) clauses.push(eq(fees.status, status));
  if (classId) clauses.push(eq(fees.classId, classId));
  if (req.user!.role !== "admin") {
    const ownStudentId = await findOwnStudentId(req.user!.sub);
    if (!ownStudentId) return sendSuccess(res, [], { meta: buildPaginationMeta(page, limit, 0) });
    clauses.push(eq(fees.studentId, ownStudentId));
  }
  const where = clauses.length ? and(...clauses) : undefined;

  const [rows, [{ count }]] = await Promise.all([
    feeSelect().where(where).orderBy(desc(fees.createdAt)).limit(limit).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(fees).where(where),
  ]);

  return sendSuccess(res, rows.map(toDto), { meta: buildPaginationMeta(page, limit, count) });
});

export const get = asyncHandler(async (req: Request, res: Response) => {
  const [row] = await feeSelect().where(eq(fees.id, req.params.id)).limit(1);
  if (!row) throw ApiError.notFound("Fee not found");
  // Same answer as a missing fee, so the reply doesn't reveal that it exists.
  if (req.user!.role !== "admin" && row.fee.studentId !== (await findOwnStudentId(req.user!.sub))) {
    throw ApiError.notFound("Fee not found");
  }
  return sendSuccess(res, toDto(row));
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const payload = createFeeSchema.parse(req.body);
  const totalAmount = payload.amount - payload.discount + payload.fine;

  const [student] = await db.select().from(students).where(eq(students.id, payload.studentId)).limit(1);
  if (!student) throw ApiError.notFound("Student not found");

  const [created] = await db
    .insert(fees)
    .values({
      studentId: payload.studentId,
      classId: student.currentClassId,
      type: payload.feeType,
      description: payload.description,
      amount: String(payload.amount),
      discount: String(payload.discount),
      fine: String(payload.fine),
      totalAmount: String(totalAmount),
      amountPaid: "0",
      balance: String(totalAmount),
      status: "pending",
      dueDate: new Date(payload.dueDate),
      academicYear: payload.academicYear,
      term: payload.term,
    })
    .returning();

  const [row] = await feeSelect().where(eq(fees.id, created.id)).limit(1);
  return sendSuccess(res, toDto(row), { message: "Fee created", statusCode: 201 });
});

export const recordPayment = asyncHandler(async (req: Request, res: Response) => {
  const payload = recordPaymentSchema.parse(req.body);
  const receiptNumber = `RCPT-${Date.now().toString(36).toUpperCase()}`;

  const feeId = await db.transaction(async (tx) => {
    // Lock the fee so two payments at the same moment can't both use the old balance.
    const [existing] = await tx.select().from(fees).where(eq(fees.id, req.params.feeId)).limit(1).for("update");
    if (!existing) throw ApiError.notFound("Fee not found");
    if (payload.amount > Number(existing.balance)) {
      throw ApiError.badRequest(`Payment can't be more than the balance of ${existing.balance}`);
    }

    const amountPaid = Number(existing.amountPaid ?? 0) + payload.amount;
    const totalAmount = Number(existing.totalAmount);
    const balance = Math.max(0, Math.round((totalAmount - amountPaid) * 100) / 100);

    await tx
      .update(fees)
      .set({
        amountPaid: String(amountPaid),
        balance: String(balance),
        status: balance <= 0 ? "paid" : "partial",
        paidDate: new Date(),
        receiptNumber,
        paymentMode: payload.paymentMode,
        transactionId: payload.transactionId,
        updatedAt: new Date(),
      })
      .where(eq(fees.id, existing.id));
    return existing.id;
  });

  return sendSuccess(
    res,
    {
      id: randomUUID(),
      feeId,
      amount: payload.amount,
      paymentMode: payload.paymentMode,
      transactionId: payload.transactionId ?? null,
      receiptNumber,
      paidAt: new Date().toISOString(),
      recordedByName: undefined,
    },
    { message: "Payment recorded", statusCode: 201 },
  );
});

export const studentFees = asyncHandler(async (req: Request, res: Response) => {
  await assertCanViewStudent(req.user!, req.params.studentId);
  const { page, limit, offset } = parseListQuery(req);
  const where = eq(fees.studentId, req.params.studentId);

  const [rows, [{ count }]] = await Promise.all([
    feeSelect().where(where).orderBy(desc(fees.createdAt)).limit(limit).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(fees).where(where),
  ]);

  return sendSuccess(res, rows.map(toDto), { meta: buildPaginationMeta(page, limit, count) });
});

export const overdue = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = parseListQuery(req);
  const where = and(ne(fees.status, "paid"), ne(fees.status, "waived"), lt(fees.dueDate, new Date()));

  const [rows, [{ count }]] = await Promise.all([
    feeSelect().where(where).orderBy(desc(fees.dueDate)).limit(limit).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(fees).where(where),
  ]);

  return sendSuccess(res, rows.map(toDto), { meta: buildPaginationMeta(page, limit, count) });
});

export const summary = asyncHandler(async (_req: Request, res: Response) => {
  const [row] = await db
    .select({
      totalCollected: sql<number>`coalesce(sum(${fees.amountPaid}), 0)::float`,
      totalPending: sql<number>`coalesce(sum(${fees.balance}) filter (where ${fees.status} in ('pending','partial')), 0)::float`,
      totalOverdue: sql<number>`coalesce(sum(${fees.balance}) filter (where ${fees.status} != 'paid' and ${fees.status} != 'waived' and ${fees.dueDate} < now()), 0)::float`,
      totalWaived: sql<number>`coalesce(sum(${fees.totalAmount}) filter (where ${fees.status} = 'waived'), 0)::float`,
      paidCount: sql<number>`count(*) filter (where ${fees.status} = 'paid')::int`,
      pendingCount: sql<number>`count(*) filter (where ${fees.status} in ('pending','partial'))::int`,
      overdueCount: sql<number>`count(*) filter (where ${fees.status} != 'paid' and ${fees.status} != 'waived' and ${fees.dueDate} < now())::int`,
    })
    .from(fees);

  return sendSuccess(res, row);
});
