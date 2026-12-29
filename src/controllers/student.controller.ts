import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../config/db.js";
import { students, users, classes } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/apiResponse.js";
import { accountStatusFor, shownStatus } from "../utils/accountStatus.js";
import { ApiError } from "../utils/ApiError.js";
import { parseListQuery } from "../utils/pagination.js";
import { toStudentDto } from "../utils/mappers.js";
import { hashPassword } from "../utils/password.js";
import { createStudentSchema, updateStudentSchema } from "../validators/student.validators.js";

const SORT_COLUMNS = {
  createdAt: students.createdAt,
  admissionNumber: students.admissionNumber,
  admissionDate: students.admissionDate,
} as const;

function studentWhere(search?: string, status?: string, classId?: string) {
  const clauses = [];
  if (search) {
    clauses.push(
      or(
        ilike(users.firstName, `%${search}%`),
        ilike(users.lastName, `%${search}%`),
        ilike(students.admissionNumber, `%${search}%`),
      ),
    );
  }
  if (status) clauses.push(eq(students.isActive, status === "active"));
  if (classId) clauses.push(eq(students.currentClassId, classId));
  return clauses.length ? and(...clauses) : undefined;
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset, search, status, classId, sortBy, sortOrder } = parseListQuery(req);
  const where = studentWhere(search, status, classId);
  const sortCol = SORT_COLUMNS[sortBy as keyof typeof SORT_COLUMNS] ?? students.createdAt;

  const [rows, [{ count }]] = await Promise.all([
    db
      .select({ student: students, user: users, currentClass: classes })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .leftJoin(classes, eq(students.currentClassId, classes.id))
      .where(where)
      .orderBy(sortOrder === "asc" ? asc(sortCol) : desc(sortCol))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .where(where),
  ]);

  const dtos = rows.map((r) => toStudentDto({ ...r.student, user: r.user, currentClass: r.currentClass }));
  return sendSuccess(res, dtos, { meta: buildPaginationMeta(page, limit, count) });
});

export const get = asyncHandler(async (req: Request, res: Response) => {
  const [row] = await db
    .select({ student: students, user: users, currentClass: classes })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.currentClassId, classes.id))
    .where(eq(students.id, req.params.id))
    .limit(1);

  if (!row) throw ApiError.notFound("Student not found");
  return sendSuccess(res, toStudentDto({ ...row.student, user: row.user, currentClass: row.currentClass }));
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const payload = createStudentSchema.parse(req.body);

  const [existingEmail] = await db.select().from(users).where(eq(users.email, payload.email)).limit(1);
  if (existingEmail) throw ApiError.conflict("An account with this email already exists");

  const [existingAdmission] = await db
    .select()
    .from(students)
    .where(eq(students.admissionNumber, payload.admissionNumber))
    .limit(1);
  if (existingAdmission) throw ApiError.conflict("A student with this admission number already exists");

  const tempPassword = randomBytes(9).toString("base64url");
  const hashed = await hashPassword(tempPassword);

  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        firstName: payload.firstName,
        lastName: payload.lastName,
        email: payload.email,
        phone: payload.phone,
        password: hashed,
        role: "student",
        status: accountStatusFor(payload.status),
        gender: payload.gender ?? undefined,
        dateOfBirth: payload.dateOfBirth ? new Date(payload.dateOfBirth) : undefined,
        address: payload.address,
      })
      .returning();

    const [student] = await tx
      .insert(students)
      .values({
        userId: user.id,
        admissionNumber: payload.admissionNumber,
        admissionDate: new Date(payload.admissionDate),
        currentClassId: payload.classId,
        section: payload.section,
        rollNumber: payload.rollNumber,
        bloodGroup: payload.bloodGroup,
        fatherName: payload.fatherName,
        fatherOccupation: payload.fatherOccupation,
        fatherPhone: payload.fatherPhone,
        motherName: payload.motherName,
        motherOccupation: payload.motherOccupation,
        motherPhone: payload.motherPhone,
        guardianName: payload.guardianName,
        guardianRelation: payload.guardianRelation,
        guardianPhone: payload.guardianPhone,
        medicalConditions: payload.medicalConditions,
        allergies: payload.allergies,
        emergencyContactName: payload.emergencyContactName,
        emergencyContactPhone: payload.emergencyContactPhone,
        transportMode: payload.transportMode,
        busRoute: payload.busRoute,
        isActive: payload.status === "active",
      })
      .returning();

    await tx
      .update(classes)
      .set({ currentStrength: sql`${classes.currentStrength} + 1` })
      .where(eq(classes.id, payload.classId));

    return { user, student };
  });

  const [cls] = await db.select().from(classes).where(eq(classes.id, payload.classId)).limit(1);
  return sendSuccess(
    res,
    toStudentDto({ ...created.student, user: created.user, currentClass: cls }),
    { message: "Student created", statusCode: 201 },
  );
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const payload = updateStudentSchema.parse(req.body);

  const [existing] = await db.select().from(students).where(eq(students.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Student not found");

  await db.transaction(async (tx) => {
    const userUpdates: Record<string, unknown> = {};
    if (payload.status !== undefined) {
      // The edit form always sends a status, so only touch the login when it really changed.
      const [account] = await tx.select({ status: users.status }).from(users).where(eq(users.id, existing.userId));
      if (payload.status !== shownStatus(existing.isActive, account.status)) {
        userUpdates.status = accountStatusFor(payload.status);
      }
    }
    if (payload.firstName !== undefined) userUpdates.firstName = payload.firstName;
    if (payload.lastName !== undefined) userUpdates.lastName = payload.lastName;
    if (payload.phone !== undefined) userUpdates.phone = payload.phone;
    if (payload.address !== undefined) userUpdates.address = payload.address;
    if (payload.gender !== undefined) userUpdates.gender = payload.gender;
    if (payload.dateOfBirth !== undefined) {
      userUpdates.dateOfBirth = payload.dateOfBirth ? new Date(payload.dateOfBirth) : null;
    }
    if (Object.keys(userUpdates).length) {
      userUpdates.updatedAt = new Date();
      await tx.update(users).set(userUpdates).where(eq(users.id, existing.userId));
    }

    const studentUpdates: Record<string, unknown> = { updatedAt: new Date() };
    for (const key of [
      "rollNumber",
      "section",
      "bloodGroup",
      "fatherName",
      "fatherOccupation",
      "fatherPhone",
      "motherName",
      "motherOccupation",
      "motherPhone",
      "guardianName",
      "guardianRelation",
      "guardianPhone",
      "medicalConditions",
      "allergies",
      "emergencyContactName",
      "emergencyContactPhone",
      "transportMode",
      "busRoute",
    ] as const) {
      if (payload[key] !== undefined) studentUpdates[key] = payload[key];
    }
    if (payload.admissionDate !== undefined) studentUpdates.admissionDate = new Date(payload.admissionDate);
    if (payload.status !== undefined) studentUpdates.isActive = payload.status === "active";
    if (payload.classId !== undefined && payload.classId !== existing.currentClassId) {
      studentUpdates.currentClassId = payload.classId;
      await tx
        .update(classes)
        .set({ currentStrength: sql`${classes.currentStrength} + 1` })
        .where(eq(classes.id, payload.classId));
      if (existing.currentClassId) {
        await tx
          .update(classes)
          .set({ currentStrength: sql`greatest(${classes.currentStrength} - 1, 0)` })
          .where(eq(classes.id, existing.currentClassId));
      }
    }

    await tx.update(students).set(studentUpdates).where(eq(students.id, existing.id));
  });

  const [row] = await db
    .select({ student: students, user: users, currentClass: classes })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.currentClassId, classes.id))
    .where(eq(students.id, existing.id))
    .limit(1);

  return sendSuccess(res, toStudentDto({ ...row.student, user: row.user, currentClass: row.currentClass }), {
    message: "Student updated",
  });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const [existing] = await db.select().from(students).where(eq(students.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Student not found");

  await db.transaction(async (tx) => {
    // Deleting the login also deletes the student record that belongs to it.
    await tx.delete(users).where(eq(users.id, existing.userId));
    if (existing.currentClassId) {
      await tx
        .update(classes)
        .set({ currentStrength: sql`greatest(${classes.currentStrength} - 1, 0)` })
        .where(eq(classes.id, existing.currentClassId));
    }
  });
  return sendSuccess(res, null, { message: "Student removed" });
});

export const byClass = asyncHandler(async (req: Request, res: Response) => {
  const rows = await db
    .select({ student: students, user: users, currentClass: classes })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.currentClassId, classes.id))
    .where(eq(students.currentClassId, req.params.classId));

  return sendSuccess(res, rows.map((r) => toStudentDto({ ...r.student, user: r.user, currentClass: r.currentClass })));
});

export const statistics = asyncHandler(async (_req: Request, res: Response) => {
  const [totals] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${students.isActive} = true)::int`,
      inactive: sql<number>`count(*) filter (where ${students.isActive} = false)::int`,
    })
    .from(students);

  const byGenderRows = await db
    .select({ gender: users.gender, count: sql<number>`count(*)::int` })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .groupBy(users.gender);

  const byClassRows = await db
    .select({ className: classes.name, count: sql<number>`count(*)::int` })
    .from(students)
    .innerJoin(classes, eq(students.currentClassId, classes.id))
    .groupBy(classes.name);

  const byGender = { male: 0, female: 0, other: 0 };
  for (const row of byGenderRows) {
    if (row.gender === "male" || row.gender === "female" || row.gender === "other") {
      byGender[row.gender] = row.count;
    }
  }

  return sendSuccess(res, {
    total: totals?.total ?? 0,
    active: totals?.active ?? 0,
    inactive: totals?.inactive ?? 0,
    suspended: 0,
    byClass: byClassRows,
    byGender,
  });
});
