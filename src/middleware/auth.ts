import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../config/db.js";
import { users } from "../models/schema.js";
import { isBlocked } from "../utils/accountStatus.js";
import { ApiError } from "../utils/ApiError.js";
import { matchesPassword, verifyAccessToken } from "../utils/jwt.js";

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(ApiError.unauthorized("Missing or invalid Authorization header"));
  }

  const token = header.slice("Bearer ".length);
  let payload: ReturnType<typeof verifyAccessToken>;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return next(ApiError.unauthorized("Invalid or expired access token"));
  }

  try {
    // A token lasts for days, so check that the account still exists and is allowed in.
    const [account] = await db
      .select({ role: users.role, status: users.status, password: users.password })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);
    if (!account || isBlocked(account.status)) {
      return next(ApiError.unauthorized("This account can no longer be used"));
    }
    if (!matchesPassword(payload, account.password)) {
      return next(ApiError.unauthorized("The password has changed. Please log in again"));
    }
    req.user = { sub: payload.sub, role: account.role };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: Array<"admin" | "teacher" | "student" | "parent">) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden("Insufficient permissions"));
    next();
  };
}
