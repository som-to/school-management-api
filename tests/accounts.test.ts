import { describe, expect, it } from "vitest";
import { PASSWORD, anyone, as, createAnnouncement, createClass, createUser } from "./helpers/factories.js";

const PERSON = { firstName: "Bola", lastName: "Ade", email: "bola@example.com" };

/** Adds a person through the API, gives them a known password and logs them in. */
async function addPerson(kind: "students" | "teachers") {
  const admin = as(await createUser("admin"));
  const details =
    kind === "students"
      ? { admissionNumber: "ADM-1", admissionDate: "2025-09-08", classId: (await createClass()).id }
      : { employeeId: "EMP-1", designation: "Teacher", joiningDate: "2025-01-10" };
  const { id, userId } = (await admin.post(`/${kind}`, { ...PERSON, ...details })).body.data;

  await anyone.post("/auth/forgot-password", { email: PERSON.email });
  await anyone.post("/auth/reset-password", { token: await resetToken(userId), password: PASSWORD });
  const { refreshToken } = (await logIn()).body.data;

  const self = as({ id: userId, role: kind === "students" ? "student" : "teacher" });
  return {
    admin,
    userId,
    path: `/${kind}/${id}`,
    canStillBrowse: async () => (await self.get("/auth/profile")).status === 200,
    canRefresh: async () => (await anyone.post("/auth/refresh-token", { refreshToken })).status === 200,
  };
}

const logIn = () => anyone.post("/auth/login", { email: PERSON.email, password: PASSWORD });

async function resetToken(userId: string) {
  const { db } = await import("../src/config/db.js");
  const user = await db.query.users.findFirst({ where: (users, { eq }) => eq(users.id, userId) });
  return user!.passwordResetToken!;
}

describe.each(["students", "teachers"] as const)("logins of %s", (kind) => {
  it.each(["suspended", "inactive"])("shuts out someone made %s, until they are active again", async (status) => {
    const person = await addPerson(kind);
    expect(await person.canStillBrowse()).toBe(true);

    expect((await person.admin.put(person.path, { status })).body.data.status).toBe(status);
    expect(await person.canStillBrowse()).toBe(false);
    expect(await person.canRefresh()).toBe(false);
    expect((await logIn()).status).toBe(403);

    // Editing something else must not let them back in.
    await person.admin.put(person.path, { firstName: "Tola", status });
    expect(await person.canStillBrowse()).toBe(false);

    await person.admin.put(person.path, { status: "active" });
    expect(await person.canStillBrowse()).toBe(true);
    expect((await logIn()).status).toBe(200);
  });

  it("removes the login together with the record", async () => {
    const person = await addPerson(kind);
    expect((await person.admin.delete(person.path)).status).toBe(200);
    expect(await person.canStillBrowse()).toBe(false);
    expect(await person.canRefresh()).toBe(false);
    expect((await logIn()).status).toBe(401);
  });
});

describe("people who keep their login", () => {
  it.each([
    ["students", "graduated"],
    ["teachers", "on_leave"],
  ] as const)("keeps it for %s who are %s, even after a later edit", async (kind, status) => {
    const person = await addPerson(kind);
    const shown = (await person.admin.put(person.path, { status })).body.data.status;
    // The edit form sends back the status it was shown.
    await person.admin.put(person.path, { firstName: "Tola", status: shown });
    expect(await person.canStillBrowse()).toBe(true);
  });
});

describe("deleting a teacher", () => {
  it("keeps their announcements", async () => {
    const person = await addPerson("teachers");
    const news = await createAnnouncement({ publishedBy: person.userId, isPublished: true });
    await person.admin.delete(person.path);
    expect((await person.admin.get(`/announcements/${news.id}`)).body.data).toMatchObject({ title: news.title });
  });
});
