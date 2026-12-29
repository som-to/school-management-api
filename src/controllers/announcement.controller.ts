import type { Request, Response } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../config/db.js";
import { announcements, classes, users } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess, buildPaginationMeta } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { parseListQuery } from "../utils/pagination.js";
import { toAnnouncementDto } from "../utils/mappers.js";
import { createAnnouncementSchema, updateAnnouncementSchema } from "../validators/announcement.validators.js";

function announcementSelect() {
  return db
    .select({ announcement: announcements, targetClass: classes, author: users })
    .from(announcements)
    .leftJoin(classes, eq(announcements.targetClassId, classes.id))
    .leftJoin(users, eq(announcements.publishedBy, users.id));
}

function isStaff(req: Request) {
  return req.user!.role === "admin" || req.user!.role === "teacher";
}

function toDto(row: {
  announcement: typeof announcements.$inferSelect;
  targetClass: typeof classes.$inferSelect | null;
  author: typeof users.$inferSelect | null;
}) {
  return toAnnouncementDto({ ...row.announcement, targetClass: row.targetClass, author: row.author });
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, offset, status } = parseListQuery(req);
  const clauses = [];
  // Drafts are only for staff.
  if (status === "published" || !isStaff(req)) clauses.push(eq(announcements.isPublished, true));
  else if (status === "draft") clauses.push(eq(announcements.isPublished, false));
  const where = clauses.length ? and(...clauses) : undefined;

  const [rows, [{ count }]] = await Promise.all([
    announcementSelect().where(where).orderBy(desc(announcements.createdAt)).limit(limit).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(announcements).where(where),
  ]);

  return sendSuccess(res, rows.map(toDto), { meta: buildPaginationMeta(page, limit, count) });
});

export const get = asyncHandler(async (req: Request, res: Response) => {
  const [row] = await announcementSelect().where(eq(announcements.id, req.params.id)).limit(1);
  if (!row || (!row.announcement.isPublished && !isStaff(req))) throw ApiError.notFound("Announcement not found");
  return sendSuccess(res, toDto(row));
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const payload = createAnnouncementSchema.parse(req.body);
  const isPublished = payload.status === "published";

  const [created] = await db
    .insert(announcements)
    .values({
      title: payload.title,
      content: payload.content,
      type: payload.type,
      priority: payload.priority,
      targetAudience: payload.targetAudience,
      targetClassId: payload.targetClassId,
      expiresAt: payload.expiresAt ? new Date(payload.expiresAt) : undefined,
      isImportant: payload.isImportant,
      isPublished,
      publishedBy: req.user!.sub,
      publishedAt: isPublished ? new Date() : undefined,
    })
    .returning();

  const [row] = await announcementSelect().where(eq(announcements.id, created.id)).limit(1);
  return sendSuccess(res, toDto(row), { message: "Announcement created", statusCode: 201 });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const payload = updateAnnouncementSchema.parse(req.body);
  const [existing] = await db.select().from(announcements).where(eq(announcements.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Announcement not found");

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (payload.title !== undefined) updates.title = payload.title;
  if (payload.content !== undefined) updates.content = payload.content;
  if (payload.type !== undefined) updates.type = payload.type;
  if (payload.priority !== undefined) updates.priority = payload.priority;
  if (payload.targetAudience !== undefined) updates.targetAudience = payload.targetAudience;
  if (payload.targetClassId !== undefined) updates.targetClassId = payload.targetClassId;
  if (payload.expiresAt !== undefined) updates.expiresAt = payload.expiresAt ? new Date(payload.expiresAt) : null;
  if (payload.isImportant !== undefined) updates.isImportant = payload.isImportant;
  if (payload.status !== undefined) {
    updates.isPublished = payload.status === "published";
    if (payload.status === "published" && !existing.isPublished) updates.publishedAt = new Date();
  }

  await db.update(announcements).set(updates).where(eq(announcements.id, existing.id));
  const [row] = await announcementSelect().where(eq(announcements.id, existing.id)).limit(1);
  return sendSuccess(res, toDto(row), { message: "Announcement updated" });
});

export const publish = asyncHandler(async (req: Request, res: Response) => {
  const [existing] = await db.select().from(announcements).where(eq(announcements.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Announcement not found");

  await db
    .update(announcements)
    .set({ isPublished: true, publishedAt: new Date(), updatedAt: new Date() })
    .where(eq(announcements.id, existing.id));

  const [row] = await announcementSelect().where(eq(announcements.id, existing.id)).limit(1);
  return sendSuccess(res, toDto(row), { message: "Announcement published" });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const [existing] = await db.select().from(announcements).where(eq(announcements.id, req.params.id)).limit(1);
  if (!existing) throw ApiError.notFound("Announcement not found");
  await db.delete(announcements).where(eq(announcements.id, existing.id));
  return sendSuccess(res, null, { message: "Announcement removed" });
});
