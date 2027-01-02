import type { Request, Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "../config/db.js";
import { attendance, classes, fees, students, teachers } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const overview = asyncHandler(async (req: Request, res: Response) => {
  const [[studentRow], [teacherRow], [classRow], [feeRow], attendanceRows] = await Promise.all([
    db.select({ count: sql<number>`count(*) filter (where ${students.isActive} = true)::int` }).from(students),
    db.select({ count: sql<number>`count(*) filter (where ${teachers.isActive} = true)::int` }).from(teachers),
    db.select({ count: sql<number>`count(*) filter (where ${classes.status} = 'active')::int` }).from(classes),
    db
      .select({
        collected: sql<number>`coalesce(sum(${fees.amountPaid}), 0)::float`,
        pending: sql<number>`coalesce(sum(${fees.balance}) filter (where ${fees.status} in ('pending','partial')), 0)::float`,
        // Unpaid but not late yet, so the chart doesn't count late fees twice.
        notYetDue: sql<number>`coalesce(sum(${fees.balance}) filter (where ${fees.status} in ('pending','partial') and ${fees.dueDate} >= now()), 0)::float`,
        overdue: sql<number>`coalesce(sum(${fees.balance}) filter (where ${fees.status} != 'paid' and ${fees.status} != 'waived' and ${fees.dueDate} < now()), 0)::float`,
      })
      .from(fees),
    db
      .select({
        label: sql<string>`to_char(${attendance.date}::date, 'Dy')`,
        present: sql<number>`count(*) filter (where ${attendance.status} = 'present')::int`,
        absent: sql<number>`count(*) filter (where ${attendance.status} = 'absent')::int`,
        late: sql<number>`count(*) filter (where ${attendance.status} = 'late')::int`,
      })
      .from(attendance)
      .where(sql`${attendance.date} >= now() - interval '7 days'`)
      .groupBy(sql`${attendance.date}::date`)
      .orderBy(sql`${attendance.date}::date`),
  ]);

  return sendSuccess(res, {
    totalStudents: studentRow?.count ?? 0,
    totalTeachers: teacherRow?.count ?? 0,
    activeClasses: classRow?.count ?? 0,
    attendanceWeekly: attendanceRows,
    // The school's money totals are only for admins.
    ...(req.user!.role === "admin" && {
      feesCollected: feeRow?.collected ?? 0,
      feesPending: feeRow?.pending ?? 0,
      feesOverdue: feeRow?.overdue ?? 0,
      feeBreakdown: {
        collected: feeRow?.collected ?? 0,
        pending: feeRow?.notYetDue ?? 0,
        overdue: feeRow?.overdue ?? 0,
      },
    }),
  });
});
