import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../config/db.js";
import { users } from "../models/schema.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { isBlocked } from "../utils/accountStatus.js";
import { ApiError } from "../utils/ApiError.js";
import { hashPassword, comparePassword } from "../utils/password.js";
import { matchesPassword, signAccessToken, signRefreshToken, verifyRefreshToken } from "../utils/jwt.js";
import { toUserDto } from "../utils/mappers.js";
import { emailService } from "../utils/emailService.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from "../validators/auth.validators.js";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

async function issueTokens(user: Pick<typeof users.$inferSelect, "id" | "role" | "password">) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  await db.update(users).set({ refreshToken, lastLogin: new Date() }).where(eq(users.id, user.id));
  return { accessToken, refreshToken };
}

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = loginSchema.parse(req.body);

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) throw ApiError.unauthorized("Invalid email or password");

  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    throw ApiError.forbidden("Account temporarily locked due to too many failed login attempts");
  }

  const valid = await comparePassword(password, user.password);
  if (!valid) {
    const attempts = (Number(user.failedLoginAttempts) || 0) + 1;
    const locked = attempts >= MAX_FAILED_ATTEMPTS;
    await db
      .update(users)
      .set({
        failedLoginAttempts: String(attempts),
        lockUntil: locked ? new Date(Date.now() + LOCK_DURATION_MS) : null,
      })
      .where(eq(users.id, user.id));
    throw ApiError.unauthorized("Invalid email or password");
  }

  if (isBlocked(user.status)) {
    throw ApiError.forbidden(`Account is ${user.status}`);
  }

  await db.update(users).set({ failedLoginAttempts: "0", lockUntil: null }).where(eq(users.id, user.id));

  const tokens = await issueTokens(user);
  const [fresh] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);

  return sendSuccess(res, { ...tokens, user: toUserDto(fresh) }, { message: "Login successful" });
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  const payload = registerSchema.parse(req.body);

  const [existing] = await db.select().from(users).where(eq(users.email, payload.email)).limit(1);
  if (existing) throw ApiError.conflict("An account with this email already exists");

  const hashed = await hashPassword(payload.password);
  const emailVerificationToken = randomBytes(32).toString("hex");

  const [created] = await db
    .insert(users)
    .values({
      firstName: payload.firstName,
      lastName: payload.lastName,
      email: payload.email,
      password: hashed,
      role: payload.role,
      phone: payload.phone,
      status: "active",
      emailVerified: false,
      emailVerificationToken,
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    })
    .returning();

  await emailService.sendVerificationEmail(created.email, emailVerificationToken);

  return sendSuccess(res, toUserDto(created), { message: "Registration successful", statusCode: 201 });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = refreshSchema.parse(req.body);
  try {
    const { sub } = verifyRefreshToken(refreshToken);
    await db.update(users).set({ refreshToken: null }).where(eq(users.id, sub));
  } catch {
    // token already invalid/expired — nothing to revoke
  }
  return sendSuccess(res, null, { message: "Logged out" });
});

export const refreshTokenHandler = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = refreshSchema.parse(req.body);

  let claims: ReturnType<typeof verifyRefreshToken>;
  try {
    claims = verifyRefreshToken(refreshToken);
  } catch {
    throw ApiError.unauthorized("Invalid or expired refresh token");
  }

  const [user] = await db.select().from(users).where(eq(users.id, claims.sub)).limit(1);
  if (!user || user.refreshToken !== refreshToken || !matchesPassword(claims, user.password)) {
    throw ApiError.unauthorized("Refresh token has been revoked");
  }

  if (isBlocked(user.status)) throw ApiError.unauthorized("This account can no longer be used");

  const tokens = await issueTokens(user);
  return sendSuccess(res, tokens, { message: "Token refreshed" });
});

export const profile = asyncHandler(async (req: Request, res: Response) => {
  const [user] = await db.select().from(users).where(eq(users.id, req.user!.sub)).limit(1);
  if (!user) throw ApiError.notFound("User not found");
  return sendSuccess(res, toUserDto(user));
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const payload = updateProfileSchema.parse(req.body);
  const [updated] = await db
    .update(users)
    .set({ ...payload, updatedAt: new Date() })
    .where(eq(users.id, req.user!.sub))
    .returning();
  if (!updated) throw ApiError.notFound("User not found");
  return sendSuccess(res, toUserDto(updated), { message: "Profile updated" });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const [user] = await db.select().from(users).where(eq(users.id, req.user!.sub)).limit(1);
  if (!user) throw ApiError.notFound("User not found");

  const valid = await comparePassword(currentPassword, user.password);
  if (!valid) throw ApiError.unauthorized("Current password is incorrect");

  const hashed = await hashPassword(newPassword);
  await db.update(users).set({ password: hashed, updatedAt: new Date() }).where(eq(users.id, user.id));
  // Every older token stops working, so give this device new ones to stay logged in.
  const tokens = await issueTokens({ ...user, password: hashed });
  return sendSuccess(res, tokens, { message: "Password changed successfully" });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = forgotPasswordSchema.parse(req.body);
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  // Always respond success to avoid leaking which emails are registered.
  if (user) {
    const token = randomBytes(32).toString("hex");
    await db
      .update(users)
      .set({ passwordResetToken: token, passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000) })
      .where(eq(users.id, user.id));
    await emailService.sendPasswordResetEmail(user.email, token);
  }
  return sendSuccess(res, null, { message: "If that email exists, a reset link has been sent" });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { token, password } = resetPasswordSchema.parse(req.body);
  const [user] = await db.select().from(users).where(eq(users.passwordResetToken, token)).limit(1);

  if (!user || !user.passwordResetExpires || user.passwordResetExpires.getTime() < Date.now()) {
    throw ApiError.badRequest("Invalid or expired reset token");
  }

  const hashed = await hashPassword(password);
  await db
    .update(users)
    .set({
      password: hashed,
      passwordResetToken: null,
      passwordResetExpires: null,
      refreshToken: null,
      // The reset link proves who this is, so wrong guesses at the old password no longer count.
      failedLoginAttempts: "0",
      lockUntil: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));
  return sendSuccess(res, null, { message: "Password reset successfully" });
});

export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  const { token } = verifyEmailSchema.parse(req.body);
  const [user] = await db.select().from(users).where(eq(users.emailVerificationToken, token)).limit(1);

  if (!user || !user.emailVerificationExpires || user.emailVerificationExpires.getTime() < Date.now()) {
    throw ApiError.badRequest("Invalid or expired verification token");
  }

  await db
    .update(users)
    .set({ emailVerified: true, emailVerificationToken: null, emailVerificationExpires: null })
    .where(eq(users.id, user.id));
  return sendSuccess(res, null, { message: "Email verified successfully" });
});
