import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/config/db.js";
import { users } from "../src/models/schema.js";
import { MISSING_ID, anyone, as, createAnnouncement, createClass, createStudent, createUser } from "./helpers/factories.js";

describe("students", () => {
  const form = (classId: string, change = {}) => ({
    admissionNumber: "ADM-1001",
    admissionDate: "2025-09-08",
    firstName: "Chinedu",
    lastName: "Eze",
    email: "chinedu@example.com",
    classId,
    ...change,
  });
  const strength = async (admin: Parameters<typeof as>[0], id: string) =>
    (await as(admin).get(`/classes/${id}`)).body.data.currentStrength;

  it("keeps the class size right when a student joins, moves and leaves", async () => {
    const admin = await createUser("admin");
    const first = await createClass();
    const second = await createClass();

    const created = await as(admin).post("/students", form(first.id));
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ firstName: "Chinedu", className: first.name, status: "active" });
    expect(await strength(admin, first.id)).toBe(1);

    const { id } = created.body.data;
    await as(admin).put(`/students/${id}`, { classId: second.id });
    expect([await strength(admin, first.id), await strength(admin, second.id)]).toEqual([0, 1]);

    await as(admin).delete(`/students/${id}`);
    expect(await strength(admin, second.id)).toBe(0);
    expect((await as(admin).get(`/students/${id}`)).status).toBe(404);
  });

  it("refuses a repeated email or admission number", async () => {
    const admin = await createUser("admin");
    const { id } = await createClass();
    await as(admin).post("/students", form(id));
    expect((await as(admin).post("/students", form(id, { admissionNumber: "ADM-1002" }))).status).toBe(409);
    expect((await as(admin).post("/students", form(id, { email: "other@example.com" }))).status).toBe(409);
  });

  it("saves nothing when the class does not exist", async () => {
    const admin = await createUser("admin");
    expect((await as(admin).post("/students", form(MISSING_ID))).status).toBe(409);
    expect((await as(admin).get("/students")).body.meta.total).toBe(0);
    // The login made in the same step must be undone too.
    expect(await db.select().from(users).where(eq(users.email, "chinedu@example.com"))).toEqual([]);
  });

  it("splits the list into pages and searches by admission number", async () => {
    const teacher = await createUser("teacher");
    for (const n of [1, 2, 3]) await createStudent({ admissionNumber: `PAGE-${n}` });

    const page = await as(teacher).get("/students?limit=2&page=2&sortBy=admissionNumber&sortOrder=asc");
    expect(page.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
    expect(page.body.data.map((s: { admissionNumber: string }) => s.admissionNumber)).toEqual(["PAGE-3"]);

    const search = await as(teacher).get("/students?search=page-2");
    expect(search.body.data).toHaveLength(1);
  });
});

describe("teachers", () => {
  it("creates a teacher account and refuses a repeated employee ID", async () => {
    const admin = await createUser("admin");
    const form = {
      employeeId: "EMP-1",
      firstName: "Bola",
      lastName: "Ade",
      email: "bola@example.com",
      designation: "Teacher",
      joiningDate: "2025-01-10",
    };
    const created = await as(admin).post("/teachers", form);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ employeeId: "EMP-1", email: "bola@example.com" });
    expect((await as(admin).post("/teachers", { ...form, email: "new@example.com" })).status).toBe(409);
  });
});

describe("classes", () => {
  it("refuses a repeated code, and deleting a class that has students", async () => {
    const admin = await createUser("admin");
    const cls = await createClass({ code: "JSS1A" });
    await createStudent({ currentClassId: cls.id });
    const repeat = await as(admin).post("/classes", { name: "JSS 1", code: "JSS1A", academicYear: "2025/2026" });
    expect(repeat.status).toBe(409);
    expect((await as(admin).delete(`/classes/${cls.id}`)).status).toBe(409);
  });
});

describe("attendance", () => {
  it("replaces the day's mark instead of adding a second one", async () => {
    const teacher = await createUser("teacher");
    const cls = await createClass();
    const { student } = await createStudent({ currentClassId: cls.id });
    const mark = (date: string, status: string) =>
      as(teacher).post("/attendance", { classId: cls.id, studentId: student.id, date, status });

    await mark("2026-01-12", "absent");
    const second = await mark("2026-01-12T09:30:00Z", "present");
    expect(second.status).toBe(201);
    await mark("2026-01-13", "late");

    const { data } = (await as(teacher).get(`/attendance/summary/${student.id}`)).body;
    expect(data).toMatchObject({ present: 1, absent: 0, late: 1, total: 2, percentage: 50 });
  });

  it("marks a whole class at once, or nobody if one record is wrong", async () => {
    const teacher = await createUser("teacher");
    const cls = await createClass();
    const a = (await createStudent()).student;
    const b = (await createStudent()).student;
    const mark = (date: string, ids: string[]) =>
      as(teacher).post("/attendance/bulk", {
        classId: cls.id,
        date,
        records: ids.map((studentId) => ({ studentId, status: "present" })),
      });
    const saved = async (date: string) =>
      (await as(teacher).get(`/attendance/class/${cls.id}?date=${date}`)).body.data.length;

    expect((await mark("2026-01-12", [a.id, b.id])).body.data.count).toBe(2);
    expect(await saved("2026-01-12")).toBe(2);

    expect((await mark("2026-01-13", [a.id, MISSING_ID])).status).toBe(409);
    expect(await saved("2026-01-13")).toBe(0);
  });
});

describe("announcements", () => {
  it("hides drafts from students and parents until they are published", async () => {
    const teacher = await createUser("teacher");
    const draft = await createAnnouncement();

    for (const viewer of [await createUser("student"), await createUser("parent")]) {
      expect((await as(viewer).get("/announcements?status=draft")).body.data).toEqual([]);
      expect((await as(viewer).get(`/announcements/${draft.id}`)).status).toBe(404);
    }
    expect((await as(teacher).get("/announcements?status=draft")).body.data).toHaveLength(1);

    await as(teacher).patch(`/announcements/${draft.id}/publish`);
    const student = await createUser("student");
    const seen = await as(student).get(`/announcements/${draft.id}`);
    expect(seen.body.data).toMatchObject({ status: "published", title: draft.title });
    expect(seen.body.data.publishedAt).not.toBeNull();
  });
});

describe("unknown routes", () => {
  it("answers 404 in the usual reply format", async () => {
    expect((await anyone.get("/nope")).body).toMatchObject({ success: false, data: null });
    expect((await anyone.get("/nope")).status).toBe(404);
  });
});
