import type { Request, Response } from "express";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { db, type DbClient } from "../config/db.js";
import { exams, grades, students, subjects, users } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { assertCanViewStudent } from "../utils/studentAccess.js";
import { parseListQuery } from "../utils/pagination.js";
import { toGradeDto } from "../utils/mappers.js";
import { createGradeSchema, updateGradeSchema } from "../validators/grade.validators.js";

// Keep this the same as GRADING_SCALE in the web app (src/lib/constants.ts).
function letterGrade(percentage: number): { grade: string; gradePoint: number } {
  if (percentage >= 90) return { grade: "A+", gradePoint: 4.0 };
  if (percentage >= 80) return { grade: "A", gradePoint: 4.0 };
  if (percentage >= 70) return { grade: "B+", gradePoint: 3.5 };
  if (percentage >= 60) return { grade: "B", gradePoint: 3.0 };
  if (percentage >= 55) return { grade: "C+", gradePoint: 2.5 };
  if (percentage >= 50) return { grade: "C", gradePoint: 2.0 };
  if (percentage >= 40) return { grade: "D", gradePoint: 1.0 };
  return { grade: "F", gradePoint: 0.0 };
}

function assertMarksFit(marksObtained: number, totalMarks: number) {
  if (marksObtained > totalMarks) throw ApiError.badRequest("Marks obtained can't be more than the total marks");
}

function slugCode(name: string) {
  return (
    name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 40) || "SUBJ"
  );
}

async function resolveSubjectId(tx: DbClient, name: string): Promise<string> {
  const [existing] = await tx.select().from(subjects).where(ilike(subjects.name, name)).limit(1);
  if (existing) return existing.id;

  const baseCode = slugCode(name);
  let code = baseCode;
  for (let i = 0; ; i++) {
    const [clash] = await tx.select().from(subjects).where(eq(subjects.code, code)).limit(1);
    if (!clash) break;
    code = `${baseCode}-${i + 1}`;
  }
  const [created] = await tx.insert(subjects).values({ name, code }).returning();
  return created.id;
}

async function resolveExamId(
  tx: DbClient,
  params: { type: string; name?: string; term: string; academicYear: string },
): Promise<string> {
  const examName = params.name?.trim() || params.type;
  const [existing] = await tx
    .select()
    .from(exams)
    .where(
      and(
        eq(exams.type, params.type),
        eq(exams.term, params.term),
        eq(exams.academicYear, params.academicYear),
        ilike(exams.name, examName),
      ),
    )
    .limit(1);
  if (existing) return existing.id;

  const [created] = await tx
    .insert(exams)
    .values({
      name: examName,
      type: params.type,
      examDate: new Date(),
      term: params.term,
      academicYear: params.academicYear,
    })
    .returning();
  return created.id;
}

async function fetchGradeDto(id: string) {
  const [row] = await db
    .select({ grade: grades, student: students, user: users, subject: subjects, exam: exams })
    .from(grades)
    .leftJoin(students, eq(grades.studentId, students.id))
    .leftJoin(users, eq(students.userId, users.id))
    .leftJoin(subjects, eq(grades.subjectId, subjects.id))
    .leftJoin(exams, eq(grades.examId, exams.id))
    .where(eq(grades.id, id))
    .limit(1);
  if (!row) return null;
  return toGradeDto({
    ...row.grade,
    student: row.student && row.user ? { ...row.student, user: row.user } : null,
    subject: row.subject,
    exam: row.exam,
  });
}

export const add = asyncHandler(async (req: Request, res: Response) => {
  const payload = createGradeSchema.parse(req.body);
  assertMarksFit(payload.marksObtained, payload.totalMarks);
  const percentage = Math.round((payload.marksObtained / payload.totalMarks) * 10000) / 100;
  const { grade, gradePoint } = letterGrade(percentage);

  const created = await db.transaction(async (tx) => {
    const subjectId = await resolveSubjectId(tx, payload.subject);
    const examId = await resolveExamId(tx, {
      type: payload.examType,
      name: payload.examName,
      term: payload.term,
      academicYear: payload.academicYear,
    });

    const [row] = await tx
      .insert(grades)
      .values({
        studentId: payload.studentId,
        examId,
        subjectId,
        marksObtained: String(payload.marksObtained),
        totalMarks: String(payload.totalMarks),
        percentage: String(percentage),
        grade,
        gradePoint: String(gradePoint),
        remarks: payload.remarks,
        gradedBy: req.user!.sub,
        gradedAt: new Date(),
        status: "graded",
      })
      .returning();
    return row;
  });

  const dto = await fetchGradeDto(created.id);
  return sendSuccess(res, dto, { message: "Grade recorded", statusCode: 201 });
});

export const studentGrades = asyncHandler(async (req: Request, res: Response) => {
  await assertCanViewStudent(req.user!, req.params.studentId);
  const { page, limit, offset } = parseListQuery(req);
  const where = eq(grades.studentId, req.params.studentId);

  const [rows, [{ count }]] = await Promise.all([
    db
      .select({ grade: grades, student: students, user: users, subject: subjects, exam: exams })
      .from(grades)
      .leftJoin(students, eq(grades.studentId, students.id))
      .leftJoin(users, eq(students.userId, users.id))
      .leftJoin(subjects, eq(grades.subjectId, subjects.id))
      .leftJoin(exams, eq(grades.examId, exams.id))
      .where(where)
      .orderBy(desc(grades.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(grades).where(where),
  ]);

  const dtos = rows.map((r) =>
    toGradeDto({ ...r.grade, student: r.student && r.user ? { ...r.student, user: r.user } : null, subject: r.subject, exam: r.exam }),
  );
  return sendSuccess(res, dtos, { meta: buildPaginationMeta(page, limit, count) });
});

export const examGrades = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset } = parseListQuery(req);
  const examType = req.params.examType;

  const [rows, [{ count }]] = await Promise.all([
    db
      .select({ grade: grades, student: students, user: users, subject: subjects, exam: exams })
      .from(grades)
      .innerJoin(exams, eq(grades.examId, exams.id))
      .leftJoin(students, eq(grades.studentId, students.id))
      .leftJoin(users, eq(students.userId, users.id))
      .leftJoin(subjects, eq(grades.subjectId, subjects.id))
      .where(eq(exams.type, examType))
      .orderBy(desc(grades.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(grades)
      .innerJoin(exams, eq(grades.examId, exams.id))
      .where(eq(exams.type, examType)),
  ]);

  const dtos = rows.map((r) =>
    toGradeDto({ ...r.grade, student: r.student && r.user ? { ...r.student, user: r.user } : null, subject: r.subject, exam: r.exam }),
  );
  return sendSuccess(res, dtos, { meta: buildPaginationMeta(page, limit, count) });
});

export const gpa = asyncHandler(async (req: Request, res: Response) => {
  await assertCanViewStudent(req.user!, req.params.studentId);
  const [row] = await db
    .select({
      gpa: sql<number>`coalesce(avg(${grades.gradePoint}), 0)::float`,
      totalSubjects: sql<number>`count(*)::int`,
    })
    .from(grades)
    .where(and(eq(grades.studentId, req.params.studentId), sql`${grades.gradePoint} is not null`));

  return sendSuccess(res, {
    studentId: req.params.studentId,
    gpa: Math.round((row?.gpa ?? 0) * 100) / 100,
    totalSubjects: row?.totalSubjects ?? 0,
  });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const payload = updateGradeSchema.parse(req.body);
  const [existing] = await db.select().from(grades).where(eq(grades.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Grade not found");

  await db.transaction(async (tx) => {
    const updates: Record<string, unknown> = { updatedAt: new Date() };

    const marksObtained = payload.marksObtained ?? Number(existing.marksObtained ?? 0);
    const totalMarks = payload.totalMarks ?? Number(existing.totalMarks ?? 100);
    if (payload.marksObtained !== undefined || payload.totalMarks !== undefined) {
      assertMarksFit(marksObtained, totalMarks);
      const percentage = Math.round((marksObtained / totalMarks) * 10000) / 100;
      const { grade, gradePoint } = letterGrade(percentage);
      updates.marksObtained = String(marksObtained);
      updates.totalMarks = String(totalMarks);
      updates.percentage = String(percentage);
      updates.grade = grade;
      updates.gradePoint = String(gradePoint);
    }
    if (payload.remarks !== undefined) updates.remarks = payload.remarks;
    if (payload.subject !== undefined) updates.subjectId = await resolveSubjectId(tx, payload.subject);
    if (payload.examType !== undefined || payload.term !== undefined || payload.academicYear !== undefined) {
      updates.examId = await resolveExamId(tx, {
        type: payload.examType ?? "unit_test",
        name: payload.examName,
        term: payload.term ?? "",
        academicYear: payload.academicYear ?? "",
      });
    }

    await tx.update(grades).set(updates).where(eq(grades.id, existing.id));
  });

  const dto = await fetchGradeDto(existing.id);
  return sendSuccess(res, dto, { message: "Grade updated" });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const [existing] = await db.select().from(grades).where(eq(grades.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Grade not found");
  await db.delete(grades).where(eq(grades.id, existing.id));
  return sendSuccess(res, null, { message: "Grade removed" });
});
