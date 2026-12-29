import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../config/db.js";
import { announcements, teachers, users } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/apiResponse.js";
import { accountStatusFor, shownStatus } from "../utils/accountStatus.js";
import { ApiError } from "../utils/ApiError.js";
import { parseListQuery } from "../utils/pagination.js";
import { toTeacherDto } from "../utils/mappers.js";
import { hashPassword } from "../utils/password.js";
import { createTeacherSchema, updateTeacherSchema } from "../validators/teacher.validators.js";

const SORT_COLUMNS = {
  createdAt: teachers.createdAt,
  employeeId: teachers.employeeId,
  joiningDate: teachers.joiningDate,
} as const;

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset, search, status, sortBy, sortOrder } = parseListQuery(req);

  const clauses = [];
  if (search) {
    clauses.push(
      or(
        ilike(users.firstName, `%${search}%`),
        ilike(users.lastName, `%${search}%`),
        ilike(teachers.employeeId, `%${search}%`),
      ),
    );
  }
  if (status) clauses.push(eq(teachers.isActive, status === "active"));
  const where = clauses.length ? and(...clauses) : undefined;
  const sortCol = SORT_COLUMNS[sortBy as keyof typeof SORT_COLUMNS] ?? teachers.createdAt;

  const [rows, [{ count }]] = await Promise.all([
    db
      .select({ teacher: teachers, user: users })
      .from(teachers)
      .innerJoin(users, eq(teachers.userId, users.id))
      .where(where)
      .orderBy(sortOrder === "asc" ? asc(sortCol) : desc(sortCol))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(teachers)
      .innerJoin(users, eq(teachers.userId, users.id))
      .where(where),
  ]);

  const dtos = rows.map((r) => toTeacherDto({ ...r.teacher, user: r.user }));
  return sendSuccess(res, dtos, { meta: buildPaginationMeta(page, limit, count) });
});

export const get = asyncHandler(async (req: Request, res: Response) => {
  const [row] = await db
    .select({ teacher: teachers, user: users })
    .from(teachers)
    .innerJoin(users, eq(teachers.userId, users.id))
    .where(eq(teachers.id, req.params.id))
    .limit(1);

  if (!row) throw ApiError.notFound("Teacher not found");
  return sendSuccess(res, toTeacherDto({ ...row.teacher, user: row.user }));
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const payload = createTeacherSchema.parse(req.body);

  const [existingEmail] = await db.select().from(users).where(eq(users.email, payload.email)).limit(1);
  if (existingEmail) throw ApiError.conflict("An account with this email already exists");

  const [existingEmployeeId] = await db
    .select()
    .from(teachers)
    .where(eq(teachers.employeeId, payload.employeeId))
    .limit(1);
  if (existingEmployeeId) throw ApiError.conflict("A teacher with this employee ID already exists");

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
        role: "teacher",
        status: accountStatusFor(payload.status),
      })
      .returning();

    const [teacher] = await tx
      .insert(teachers)
      .values({
        userId: user.id,
        employeeId: payload.employeeId,
        designation: payload.designation,
        department: payload.department,
        qualification: payload.qualification,
        specialization: payload.specialization,
        experience: payload.experienceYears,
        joiningDate: new Date(payload.joiningDate),
        salary: payload.salary != null ? String(payload.salary) : undefined,
        teacherType: payload.teacherType,
        bankName: payload.bankName,
        bankAccountNumber: payload.accountNumber,
        emergencyContactName: payload.emergencyContactName,
        emergencyContactPhone: payload.emergencyContactPhone,
        bio: payload.bio,
        isActive: payload.status === "active",
      })
      .returning();

    return { user, teacher };
  });

  return sendSuccess(res, toTeacherDto({ ...created.teacher, user: created.user }), {
    message: "Teacher created",
    statusCode: 201,
  });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const payload = updateTeacherSchema.parse(req.body);

  const [existing] = await db.select().from(teachers).where(eq(teachers.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Teacher not found");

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
    if (Object.keys(userUpdates).length) {
      userUpdates.updatedAt = new Date();
      await tx.update(users).set(userUpdates).where(eq(users.id, existing.userId));
    }

    const teacherUpdates: Record<string, unknown> = { updatedAt: new Date() };
    if (payload.designation !== undefined) teacherUpdates.designation = payload.designation;
    if (payload.department !== undefined) teacherUpdates.department = payload.department;
    if (payload.qualification !== undefined) teacherUpdates.qualification = payload.qualification;
    if (payload.specialization !== undefined) teacherUpdates.specialization = payload.specialization;
    if (payload.experienceYears !== undefined) teacherUpdates.experience = payload.experienceYears;
    if (payload.joiningDate !== undefined) teacherUpdates.joiningDate = new Date(payload.joiningDate);
    if (payload.salary !== undefined) teacherUpdates.salary = payload.salary != null ? String(payload.salary) : null;
    if (payload.teacherType !== undefined) teacherUpdates.teacherType = payload.teacherType;
    if (payload.bankName !== undefined) teacherUpdates.bankName = payload.bankName;
    if (payload.accountNumber !== undefined) teacherUpdates.bankAccountNumber = payload.accountNumber;
    if (payload.emergencyContactName !== undefined) teacherUpdates.emergencyContactName = payload.emergencyContactName;
    if (payload.emergencyContactPhone !== undefined) teacherUpdates.emergencyContactPhone = payload.emergencyContactPhone;
    if (payload.bio !== undefined) teacherUpdates.bio = payload.bio;
    if (payload.status !== undefined) teacherUpdates.isActive = payload.status === "active";

    await tx.update(teachers).set(teacherUpdates).where(eq(teachers.id, existing.id));
  });

  const [row] = await db
    .select({ teacher: teachers, user: users })
    .from(teachers)
    .innerJoin(users, eq(teachers.userId, users.id))
    .where(eq(teachers.id, existing.id))
    .limit(1);

  return sendSuccess(res, toTeacherDto({ ...row.teacher, user: row.user }), { message: "Teacher updated" });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const [existing] = await db.select().from(teachers).where(eq(teachers.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Teacher not found");
  await db.transaction(async (tx) => {
    // Keep what they announced, but without an author.
    await tx.update(announcements).set({ publishedBy: null }).where(eq(announcements.publishedBy, existing.userId));
    // Deleting the login also deletes the teacher record that belongs to it.
    await tx.delete(users).where(eq(users.id, existing.userId));
  });
  return sendSuccess(res, null, { message: "Teacher removed" });
});
