import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { db } from "../src/config/db.js";
import { users } from "../src/models/schema.js";
import { signAccessToken, signRefreshToken } from "../src/utils/jwt.js";
import { PASSWORD, anyone, as, createUser } from "./helpers/factories.js";

const findUser = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0];

describe("sign-up", () => {
  const form = { firstName: "Ada", lastName: "Obi", email: "ada@example.com", password: PASSWORD, role: "student" };

  it.each(["student", "parent"])("creates a %s account", async (role) => {
    const res = await anyone.post("/auth/register", { ...form, role });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: form.email, role, emailVerified: false });
  });

  it.each(["admin", "teacher"])("refuses to create a %s account", async (role) => {
    const res = await anyone.post("/auth/register", { ...form, role });
    expect(res.status).toBe(400);
    expect(await findUser(form.email)).toBeUndefined();
  });

  it("stores the password hashed and never sends it back", async () => {
    const res = await anyone.post("/auth/register", form);
    const saved = await findUser(form.email);
    expect(saved.password).not.toContain(PASSWORD);
    expect(JSON.stringify(res.body)).not.toContain(saved.password);
    expect(JSON.stringify(res.body)).not.toContain(saved.emailVerificationToken);
  });

  it("refuses an email that is already used", async () => {
    await anyone.post("/auth/register", form);
    expect((await anyone.post("/auth/register", form)).status).toBe(409);
  });

  it.each([
    ["a short password", { password: "short" }],
    ["a bad email", { email: "not-an-email" }],
    ["a missing name", { firstName: "" }],
  ])("refuses %s", async (_label, change) => {
    expect((await anyone.post("/auth/register", { ...form, ...change })).status).toBe(400);
  });
});

describe("login", () => {
  it("returns tokens that work", async () => {
    const user = await createUser("teacher");
    const res = await anyone.post("/auth/login", { email: user.email, password: PASSWORD });
    expect(res.status).toBe(200);

    const profile = await request(app).get("/api/auth/profile").set("Authorization", `Bearer ${res.body.data.accessToken}`);
    expect(profile.body.data).toMatchObject({ id: user.id, role: "teacher" });
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const user = await createUser("student");
    const wrongPassword = await anyone.post("/auth/login", { email: user.email, password: "wrong" });
    const unknownEmail = await anyone.post("/auth/login", { email: "nobody@example.com", password: "wrong" });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  it("locks the account after 5 wrong passwords, even for the right one", async () => {
    const user = await createUser("student");
    for (let i = 0; i < 5; i++) await anyone.post("/auth/login", { email: user.email, password: "wrong" });
    expect((await anyone.post("/auth/login", { email: user.email, password: PASSWORD })).status).toBe(403);
  });

  it("lets the user in again once the lock has run out", async () => {
    const user = await createUser("student", { failedLoginAttempts: "5", lockUntil: new Date(Date.now() - 1000) });
    expect((await anyone.post("/auth/login", { email: user.email, password: PASSWORD })).status).toBe(200);
    expect((await findUser(user.email)).failedLoginAttempts).toBe("0");
  });

  it.each(["suspended", "inactive"] as const)("refuses a %s account", async (status) => {
    const user = await createUser("student", { status });
    expect((await anyone.post("/auth/login", { email: user.email, password: PASSWORD })).status).toBe(403);
  });
});

describe("tokens", () => {
  const profileWith = (token: string) =>
    request(app).get("/api/auth/profile").set("Authorization", `Bearer ${token}`);

  it("refuses expired, forged and refresh tokens", async () => {
    const user = await createUser("student");
    const claims = { sub: user.id, role: "admin" };
    const expired = jwt.sign(claims, process.env.JWT_SECRET!, { expiresIn: -10 });
    const forged = jwt.sign(claims, "some-other-secret");

    for (const token of [expired, forged, signRefreshToken(user), "nonsense"]) {
      expect((await profileWith(token)).status).toBe(401);
    }
    expect((await profileWith(signAccessToken(user))).status).toBe(200);
  });

  it("swaps a refresh token for new tokens", async () => {
    const user = await createUser("student");
    const login = await anyone.post("/auth/login", { email: user.email, password: PASSWORD });
    const res = await anyone.post("/auth/refresh-token", { refreshToken: login.body.data.refreshToken });
    expect(res.status).toBe(200);
    expect((await profileWith(res.body.data.accessToken)).status).toBe(200);
  });

  it("stops accepting the refresh token after logout", async () => {
    const user = await createUser("student");
    const login = await anyone.post("/auth/login", { email: user.email, password: PASSWORD });
    const { refreshToken } = login.body.data;
    await anyone.post("/auth/logout", { refreshToken });
    expect((await anyone.post("/auth/refresh-token", { refreshToken })).status).toBe(401);
  });
});

describe("passwords and email checks", () => {
  const newPassword = "Brand-New-Pass-1";
  const canLogIn = async (email: string, password: string) =>
    (await anyone.post("/auth/login", { email, password })).status === 200;

  it("changes the password only when the current one is right", async () => {
    const user = await createUser("student");
    const wrong = await as(user).post("/auth/change-password", { currentPassword: "wrong", newPassword });
    expect(wrong.status).toBe(401);
    expect(await canLogIn(user.email, PASSWORD)).toBe(true);

    await as(user).post("/auth/change-password", { currentPassword: PASSWORD, newPassword });
    expect(await canLogIn(user.email, newPassword)).toBe(true);
    expect(await canLogIn(user.email, PASSWORD)).toBe(false);
  });

  describe("logging out other devices", () => {
    const logIn = async (email: string) =>
      (await anyone.post("/auth/login", { email, password: PASSWORD })).body.data as { accessToken: string; refreshToken: string };
    const works = async ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      const profile = await request(app).get("/api/auth/profile").set("Authorization", `Bearer ${accessToken}`);
      const refresh = await anyone.post("/auth/refresh-token", { refreshToken });
      return [profile.status, refresh.status];
    };

    it("happens after a password change, but this device stays logged in", async () => {
      const user = await createUser("student");
      const phone = await logIn(user.email);
      const res = await as(user).post("/auth/change-password", { currentPassword: PASSWORD, newPassword });
      expect(await works(phone)).toEqual([401, 401]);
      expect(await works(res.body.data)).toEqual([200, 200]);
    });

    it("happens after a password reset", async () => {
      const user = await createUser("student");
      const phone = await logIn(user.email);
      await anyone.post("/auth/forgot-password", { email: user.email });
      const token = (await findUser(user.email)).passwordResetToken!;
      await anyone.post("/auth/reset-password", { token, password: newPassword });
      expect(await works(phone)).toEqual([401, 401]);
    });

    it("does not happen when the current password was wrong", async () => {
      const user = await createUser("student");
      const phone = await logIn(user.email);
      await as(user).post("/auth/change-password", { currentPassword: "wrong", newPassword });
      expect(await works(phone)).toEqual([200, 200]);
    });

    it("also covers a refresh token that was saved in the middle of the change", async () => {
      const user = await createUser("student");
      const phone = await logIn(user.email);
      await as(user).post("/auth/change-password", { currentPassword: PASSWORD, newPassword });
      await db.update(users).set({ refreshToken: phone.refreshToken }).where(eq(users.id, user.id));
      expect(await works(phone)).toEqual([401, 401]);
    });
  });

  it("resets a forgotten password once per link", async () => {
    const user = await createUser("student");
    await anyone.post("/auth/forgot-password", { email: user.email });
    const token = (await findUser(user.email)).passwordResetToken!;

    expect((await anyone.post("/auth/reset-password", { token, password: newPassword })).status).toBe(200);
    expect(await canLogIn(user.email, newPassword)).toBe(true);
    expect((await anyone.post("/auth/reset-password", { token, password: "Another-Pass-1" })).status).toBe(400);
  });

  it("unlocks a locked account when its password is reset", async () => {
    const user = await createUser("student", {
      failedLoginAttempts: "5",
      lockUntil: new Date(Date.now() + 60_000),
      passwordResetToken: "fresh",
      passwordResetExpires: new Date(Date.now() + 60_000),
    });
    await anyone.post("/auth/reset-password", { token: "fresh", password: newPassword });
    expect((await anyone.post("/auth/login", { email: user.email, password: newPassword })).status).toBe(200);
  });

  it("refuses an expired reset link", async () => {
    await createUser("student", { passwordResetToken: "old", passwordResetExpires: new Date(Date.now() - 1000) });
    expect((await anyone.post("/auth/reset-password", { token: "old", password: newPassword })).status).toBe(400);
  });

  it("does not reveal whether an email has an account", async () => {
    const user = await createUser("student");
    const known = await anyone.post("/auth/forgot-password", { email: user.email });
    const unknown = await anyone.post("/auth/forgot-password", { email: "nobody@example.com" });
    expect([known.status, known.body.message]).toEqual([unknown.status, unknown.body.message]);
  });

  it("marks an email as verified, and refuses an expired link", async () => {
    const user = await createUser("student", {
      emailVerificationToken: "good",
      emailVerificationExpires: new Date(Date.now() + 60_000),
    });
    await createUser("student", { emailVerificationToken: "old", emailVerificationExpires: new Date(Date.now() - 1000) });

    expect((await anyone.post("/auth/verify-email", { token: "good" })).status).toBe(200);
    expect((await findUser(user.email)).emailVerified).toBe(true);
    expect((await anyone.post("/auth/verify-email", { token: "old" })).status).toBe(400);
  });

  it("ignores attempts to change your own role through the profile", async () => {
    const user = await createUser("student");
    const res = await as(user).patch("/auth/profile", { firstName: "Ngozi", role: "admin" });
    expect(res.body.data).toMatchObject({ firstName: "Ngozi", role: "student" });
  });
});
