import type { Request, Response } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, type DbClient } from "../config/db.js";
import { attendance, classes, students, users } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/apiResponse.js";
import { parseListQuery } from "../utils/pagination.js";
import { toAttendanceDto } from "../utils/mappers.js";
import { bulkMarkSchema, markSingleSchema } from "../validators/attendance.validators.js";

function dayStart(dateStr: string): Date {
  const d = new Date(dateStr);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

async function upsertAttendance(
  tx: DbClient,
  params: { studentId: string; classId: string; date: Date; status: string; remarks?: string; markedBy: string },
) {
  const [existing] = await tx
    .select()
    .from(attendance)
    .where(and(eq(attendance.studentId, params.studentId), eq(attendance.date, params.date)))
    .limit(1);

  if (existing) {
    const [updated] = await tx
      .update(attendance)
      .set({ status: params.status, remarks: params.remarks, markedBy: params.markedBy, classId: params.classId, updatedAt: new Date() })
      .where(eq(attendance.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await tx
    .insert(attendance)
    .values({
      studentId: params.studentId,
      classId: params.classId,
      date: params.date,
      status: params.status,
      remarks: params.remarks,
      markedBy: params.markedBy,
    })
    .returning();
  return created;
}

async function fetchAttendanceDto(id: string) {
  const [row] = await db
    .select({ attendance, student: students, user: users, class: classes })
    .from(attendance)
    .leftJoin(students, eq(attendance.studentId, students.id))
    .leftJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(attendance.classId, classes.id))
    .where(eq(attendance.id, id))
    .limit(1);
  if (!row) return null;
  return toAttendanceDto({
    ...row.attendance,
    student: row.student && row.user ? { ...row.student, user: row.user } : null,
    class: row.class,
  });
}

export const markSingle = asyncHandler(async (req: Request, res: Response) => {
  const payload = markSingleSchema.parse(req.body);
  const record = await db.transaction((tx) =>
    upsertAttendance(tx, {
      studentId: payload.studentId,
      classId: payload.classId,
      date: dayStart(payload.date),
      status: payload.status,
      remarks: payload.remarks,
      markedBy: req.user!.sub,
    }),
  );
  const dto = await fetchAttendanceDto(record.id);
  return sendSuccess(res, dto, { message: "Attendance recorded", statusCode: 201 });
});

export const bulkMark = asyncHandler(async (req: Request, res: Response) => {
  const payload = bulkMarkSchema.parse(req.body);
  const date = dayStart(payload.date);

  const count = await db.transaction(async (tx) => {
    for (const record of payload.records) {
      await upsertAttendance(tx, {
        studentId: record.studentId,
        classId: payload.classId,
        date,
        status: record.status,
        remarks: record.remarks,
        markedBy: req.user!.sub,
      });
    }
    return payload.records.length;
  });

  return sendSuccess(res, { count }, { message: "Attendance recorded" });
});

export const studentHistory = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = parseListQuery(req);
  const where = eq(attendance.studentId, req.params.studentId);

  const [rows, [{ count }]] = await Promise.all([
    db
      .select({ attendance, student: students, user: users, class: classes })
      .from(attendance)
      .leftJoin(students, eq(attendance.studentId, students.id))
      .leftJoin(users, eq(students.userId, users.id))
      .leftJoin(classes, eq(attendance.classId, classes.id))
      .where(where)
      .orderBy(desc(attendance.date))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(attendance).where(where),
  ]);

  const dtos = rows.map((r) =>
    toAttendanceDto({ ...r.attendance, student: r.student && r.user ? { ...r.student, user: r.user } : null, class: r.class }),
  );
  return sendSuccess(res, dtos, { meta: buildPaginationMeta(page, limit, count) });
});

export const classAttendance = asyncHandler(async (req: Request, res: Response) => {
  const dateParam = typeof req.query.date === "string" ? req.query.date : undefined;
  const clauses = [eq(attendance.classId, req.params.classId)];
  if (dateParam) clauses.push(eq(attendance.date, dayStart(dateParam)));

  const rows = await db
    .select({ attendance, student: students, user: users, class: classes })
    .from(attendance)
    .leftJoin(students, eq(attendance.studentId, students.id))
    .leftJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(attendance.classId, classes.id))
    .where(and(...clauses))
    .orderBy(desc(attendance.date));

  return sendSuccess(
    res,
    rows.map((r) => toAttendanceDto({ ...r.attendance, student: r.student && r.user ? { ...r.student, user: r.user } : null, class: r.class })),
  );
});

export const summary = asyncHandler(async (req: Request, res: Response) => {
  const [row] = await db
    .select({
      present: sql<number>`count(*) filter (where ${attendance.status} = 'present')::int`,
      absent: sql<number>`count(*) filter (where ${attendance.status} = 'absent')::int`,
      late: sql<number>`count(*) filter (where ${attendance.status} = 'late')::int`,
      excused: sql<number>`count(*) filter (where ${attendance.status} = 'excused')::int`,
      halfDay: sql<number>`count(*) filter (where ${attendance.status} = 'half_day')::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(attendance)
    .where(eq(attendance.studentId, req.params.studentId));

  const total = row?.total ?? 0;
  const present = row?.present ?? 0;
  const percentage = total > 0 ? Math.round((present / total) * 10000) / 100 : 0;

  return sendSuccess(res, {
    studentId: req.params.studentId,
    present,
    absent: row?.absent ?? 0,
    late: row?.late ?? 0,
    excused: row?.excused ?? 0,
    halfDay: row?.halfDay ?? 0,
    total,
    percentage,
  });
});

export const history = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset, classId, status } = parseListQuery(req);
  const clauses = [];
  if (classId) clauses.push(eq(attendance.classId, classId));
  if (status) clauses.push(eq(attendance.status, status));
  const where = clauses.length ? and(...clauses) : undefined;

  const [rows, [{ count }]] = await Promise.all([
    db
      .select({ attendance, student: students, user: users, class: classes })
      .from(attendance)
      .leftJoin(students, eq(attendance.studentId, students.id))
      .leftJoin(users, eq(students.userId, users.id))
      .leftJoin(classes, eq(attendance.classId, classes.id))
      .where(where)
      .orderBy(desc(attendance.date))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(attendance).where(where),
  ]);

  const dtos = rows.map((r) =>
    toAttendanceDto({ ...r.attendance, student: r.student && r.user ? { ...r.student, user: r.user } : null, class: r.class }),
  );
  return sendSuccess(res, dtos, { meta: buildPaginationMeta(page, limit, count) });
});
