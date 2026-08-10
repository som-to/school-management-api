import type { Request, Response } from "express";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../config/db.js";
import { classes, teachers, users } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { parseListQuery } from "../utils/pagination.js";
import { toClassDto } from "../utils/mappers.js";
import { createClassSchema, updateClassSchema } from "../validators/class.validators.js";

const SORT_COLUMNS = {
  createdAt: classes.createdAt,
  name: classes.name,
  code: classes.code,
} as const;

async function fetchClassRow(id: string) {
  const [row] = await db
    .select({ cls: classes, teacher: teachers, teacherUser: users })
    .from(classes)
    .leftJoin(teachers, eq(classes.classTeacherId, teachers.id))
    .leftJoin(users, eq(teachers.userId, users.id))
    .where(eq(classes.id, id))
    .limit(1);
  if (!row) return null;
  return toClassDto({
    ...row.cls,
    classTeacher: row.teacher && row.teacherUser ? { ...row.teacher, user: row.teacherUser } : null,
  });
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset, search, status, sortBy, sortOrder } = parseListQuery(req);

  const clauses = [];
  if (search) clauses.push(or(ilike(classes.name, `%${search}%`), ilike(classes.code, `%${search}%`)));
  if (status) clauses.push(eq(classes.status, status));
  const where = clauses.length ? and(...clauses) : undefined;
  const sortCol = SORT_COLUMNS[sortBy as keyof typeof SORT_COLUMNS] ?? classes.createdAt;

  const [rows, [{ count }]] = await Promise.all([
    db
      .select({ cls: classes, teacher: teachers, teacherUser: users })
      .from(classes)
      .leftJoin(teachers, eq(classes.classTeacherId, teachers.id))
      .leftJoin(users, eq(teachers.userId, users.id))
      .where(where)
      .orderBy(sortOrder === "asc" ? asc(sortCol) : desc(sortCol))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(classes).where(where),
  ]);

  const dtos = rows.map((r) =>
    toClassDto({ ...r.cls, classTeacher: r.teacher && r.teacherUser ? { ...r.teacher, user: r.teacherUser } : null }),
  );
  return sendSuccess(res, dtos, { meta: buildPaginationMeta(page, limit, count) });
});

export const get = asyncHandler(async (req: Request, res: Response) => {
  const dto = await fetchClassRow(req.params.id);
  if (!dto) throw ApiError.notFound("Class not found");
  return sendSuccess(res, dto);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const payload = createClassSchema.parse(req.body);

  const [existingCode] = await db.select().from(classes).where(eq(classes.code, payload.code)).limit(1);
  if (existingCode) throw ApiError.conflict("A class with this code already exists");

  const [created] = await db
    .insert(classes)
    .values({
      name: payload.name,
      code: payload.code,
      section: payload.section,
      academicYear: payload.academicYear,
      grade: payload.grade,
      capacity: payload.capacity,
      currentStrength: payload.currentStrength ?? 0,
      classTeacherId: payload.classTeacherId,
      classroom: payload.classroom,
      status: payload.status,
    })
    .returning();

  const dto = await fetchClassRow(created.id);
  return sendSuccess(res, dto, { message: "Class created", statusCode: 201 });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const payload = updateClassSchema.parse(req.body);

  const [existing] = await db.select().from(classes).where(eq(classes.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Class not found");

  await db
    .update(classes)
    .set({ ...payload, updatedAt: new Date() })
    .where(eq(classes.id, existing.id));

  const dto = await fetchClassRow(existing.id);
  return sendSuccess(res, dto, { message: "Class updated" });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const [existing] = await db.select().from(classes).where(eq(classes.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Class not found");
  await db.delete(classes).where(eq(classes.id, existing.id));
  return sendSuccess(res, null, { message: "Class removed" });
});
