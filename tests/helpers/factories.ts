import request from "supertest";
import { app } from "../../src/app.js";
import { db } from "../../src/config/db.js";
import { announcements, classes, fees, students, users } from "../../src/models/schema.js";
import { signAccessToken } from "../../src/utils/jwt.js";
import { hashPassword } from "../../src/utils/password.js";

export type Role = "admin" | "teacher" | "student" | "parent";

export const PASSWORD = "Correct-Horse-9";
export const MISSING_ID = "00000000-0000-4000-8000-000000000000";

// Hashing is slow on purpose, so do it once and share the result.
const passwordHash = hashPassword(PASSWORD);

let counter = 0;
const next = () => ++counter;

export async function createUser(role: Role, overrides: Partial<typeof users.$inferInsert> = {}) {
  const n = next();
  const [user] = await db
    .insert(users)
    .values({
      firstName: "Ada",
      lastName: `Tester${n}`,
      email: `${role}${n}@example.com`,
      password: await passwordHash,
      role,
      status: "active",
      ...overrides,
    })
    .returning();
  return user;
}

export async function createClass(overrides: Partial<typeof classes.$inferInsert> = {}) {
  const n = next();
  const [row] = await db
    .insert(classes)
    .values({ name: `JSS ${n}`, code: `JSS-${n}`, academicYear: "2025/2026", ...overrides })
    .returning();
  return row;
}

/** A student record together with the login that owns it. */
export async function createStudent(overrides: Partial<typeof students.$inferInsert> = {}) {
  const user = await createUser("student");
  const [student] = await db
    .insert(students)
    .values({ userId: user.id, admissionNumber: `ADM-${next()}`, admissionDate: new Date("2025-09-08"), ...overrides })
    .returning();
  return { user, student };
}

export async function createFee(studentId: string, overrides: Partial<typeof fees.$inferInsert> = {}) {
  const [fee] = await db
    .insert(fees)
    .values({
      studentId,
      type: "Tuition Fee",
      amount: "50000",
      totalAmount: "50000",
      balance: "50000",
      dueDate: new Date("2099-01-31"),
      ...overrides,
    })
    .returning();
  return fee;
}

export async function createAnnouncement(overrides: Partial<typeof announcements.$inferInsert> = {}) {
  const [row] = await db
    .insert(announcements)
    .values({ title: "Mid-term break", content: "School closes on Friday.", ...overrides })
    .returning();
  return row;
}

type Method = "get" | "post" | "put" | "patch" | "delete";

/** Sends requests logged in as the given user, or logged out when there is none. */
export function as(user?: { id: string; role: Role }) {
  const send = (method: Method) => (path: string, body?: object) => {
    const req = request(app)[method](`/api${path}`);
    if (user) req.set("Authorization", `Bearer ${signAccessToken({ sub: user.id, role: user.role })}`);
    return body ? req.send(body) : req;
  };
  return { get: send("get"), post: send("post"), put: send("put"), patch: send("patch"), delete: send("delete") };
}

export const anyone = as();
