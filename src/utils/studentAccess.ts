import { eq } from "drizzle-orm";
import { db } from "../config/db.js";
import { students } from "../models/schema.js";
import { ApiError } from "./ApiError.js";
import type { AccessTokenPayload } from "./jwt.js";

/**
 * The student record that belongs to a logged-in user, or null if there is none.
 * Parent accounts always get null: the database does not link parents to students yet.
 */
export async function findOwnStudentId(userId: string): Promise<string | null> {
  const [student] = await db
    .select({ id: students.id })
    .from(students)
    .where(eq(students.userId, userId))
    .limit(1);
  return student?.id ?? null;
}

/** Staff may view any student's records; everyone else may only view their own. */
export async function assertCanViewStudent(user: AccessTokenPayload, studentId: string): Promise<void> {
  if (user.role === "admin" || user.role === "teacher") return;
  if ((await findOwnStudentId(user.sub)) !== studentId) {
    throw ApiError.forbidden("You can only view your own records");
  }
}
