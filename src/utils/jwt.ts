import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

type Role = "admin" | "teacher" | "student" | "parent";

/** The logged-in user, as `req.user`. */
export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

/** What a token needs to know about its account. `password` is the stored hash. */
interface Account {
  id: string;
  role: Role;
  password: string;
}

interface TokenClaims {
  sub: string;
  pwd?: string;
}

/** Changes whenever the password does, without giving anything away about it. */
function passwordMark(passwordHash: string): string {
  return createHmac("sha256", env.jwtSecret).update(passwordHash).digest("base64url").slice(0, 22);
}

/** False for tokens made before the account's password last changed. */
export function matchesPassword(claims: TokenClaims, passwordHash: string): boolean {
  return claims.pwd === passwordMark(passwordHash);
}

export function signAccessToken(account: Account): string {
  return jwt.sign({ sub: account.id, role: account.role, pwd: passwordMark(account.password) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });
}

export function signRefreshToken(account: Pick<Account, "id" | "password">): string {
  return jwt.sign({ sub: account.id, pwd: passwordMark(account.password) }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): TokenClaims {
  return jwt.verify(token, env.jwtSecret) as TokenClaims;
}

export function verifyRefreshToken(token: string): TokenClaims {
  return jwt.verify(token, env.jwtRefreshSecret) as TokenClaims;
}
