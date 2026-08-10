import type { Request } from "express";

export interface ParsedListQuery {
  page: number;
  limit: number;
  offset: number;
  search?: string;
  status?: string;
  classId?: string;
  sortBy?: string;
  sortOrder: "asc" | "desc";
}

export function parseListQuery(req: Request): ParsedListQuery {
  const q = req.query;
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
  return {
    page,
    limit,
    offset: (page - 1) * limit,
    search: typeof q.search === "string" && q.search.trim() ? q.search.trim() : undefined,
    status: typeof q.status === "string" && q.status.trim() ? q.status.trim() : undefined,
    classId: typeof q.classId === "string" && q.classId.trim() ? q.classId.trim() : undefined,
    sortBy: typeof q.sortBy === "string" ? q.sortBy : undefined,
    sortOrder: q.sortOrder === "asc" ? "asc" : "desc",
  };
}
