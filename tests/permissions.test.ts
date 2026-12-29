import { beforeEach, describe, expect, it } from "vitest";
import { MISSING_ID as ID, anyone, as, createUser, type Role } from "./helpers/factories.js";

type Method = "get" | "post" | "put" | "patch" | "delete";

const EVERYONE: Role[] = ["admin", "teacher", "student", "parent"];
const STAFF: Role[] = ["admin", "teacher"];
const ADMIN: Role[] = ["admin"];
const FEE_VIEWERS: Role[] = ["admin", "student", "parent"];

// Who may use each protected route. Add a line here when you add a route.
const ROUTES: [Method, string, Role[]][] = [
  ["get", "/auth/profile", EVERYONE],
  ["patch", "/auth/profile", EVERYONE],
  ["post", "/auth/change-password", EVERYONE],

  ["get", "/dashboard/stats", EVERYONE],

  ["get", "/students", STAFF],
  ["get", "/students/statistics", STAFF],
  ["get", `/students/class/${ID}`, STAFF],
  ["get", `/students/${ID}`, STAFF],

  ["get", "/teachers", ADMIN],
  ["get", `/teachers/${ID}`, ADMIN],
  ["post", "/teachers", ADMIN],
  ["put", `/teachers/${ID}`, ADMIN],
  ["delete", `/teachers/${ID}`, ADMIN],

  ["get", "/classes", STAFF],
  ["get", `/classes/${ID}`, STAFF],

  ["get", "/attendance", STAFF],
  ["post", "/attendance", STAFF],
  ["post", "/attendance/bulk", STAFF],
  ["get", `/attendance/student/${ID}`, STAFF],
  ["get", `/attendance/class/${ID}`, STAFF],
  ["get", `/attendance/summary/${ID}`, STAFF],

  ["post", "/grades", STAFF],
  ["get", "/grades/exam/Project", STAFF],
  ["put", `/grades/${ID}`, STAFF],
  ["delete", `/grades/${ID}`, STAFF],

  ["get", "/fees", FEE_VIEWERS],
  ["get", `/fees/${ID}`, FEE_VIEWERS],
  ["get", "/fees/overdue", ADMIN],
  ["get", "/fees/summary", ADMIN],
  ["post", "/fees", ADMIN],
  ["post", `/fees/${ID}/pay`, ADMIN],

  ["get", "/announcements", EVERYONE],
  ["get", `/announcements/${ID}`, EVERYONE],
  ["post", "/announcements", STAFF],
  ["put", `/announcements/${ID}`, STAFF],
  ["patch", `/announcements/${ID}/publish`, STAFF],
  ["delete", `/announcements/${ID}`, STAFF],
];

// The app shows teachers a read-only view of students and classes, but the API
// lets them make changes. Until that is settled, only check who is always refused.
const STAFF_CHANGES: [Method, string][] = [
  ["post", "/students"],
  ["put", `/students/${ID}`],
  ["delete", `/students/${ID}`],
  ["post", "/classes"],
  ["put", `/classes/${ID}`],
  ["delete", `/classes/${ID}`],
];

describe("who can use each route", () => {
  let users: Record<Role, { id: string; role: Role }>;

  beforeEach(async () => {
    users = {
      admin: await createUser("admin"),
      teacher: await createUser("teacher"),
      student: await createUser("student"),
      parent: await createUser("parent"),
    };
  });

  it.each(ROUTES)("%s %s", async (method, path, allowed) => {
    expect((await anyone[method](path)).status, "logged out").toBe(401);

    for (const role of EVERYONE) {
      const { status } = await as(users[role])[method](path);
      if (allowed.includes(role)) {
        // The id is made up and the body is empty, so 400 and 404 mean "let in".
        expect([200, 400, 404], role).toContain(status);
      } else {
        expect(status, role).toBe(403);
      }
    }
  });

  it.each(STAFF_CHANGES)("%s %s", async (method, path) => {
    expect((await anyone[method](path)).status, "logged out").toBe(401);
    expect((await as(users.student)[method](path)).status, "student").toBe(403);
    expect((await as(users.parent)[method](path)).status, "parent").toBe(403);
    expect([400, 404], "admin").toContain((await as(users.admin)[method](path)).status);
  });
});
