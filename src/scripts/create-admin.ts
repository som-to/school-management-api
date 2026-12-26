import { eq } from "drizzle-orm";
import { db, pool } from "../config/db.js";
import { users } from "../models/schema.js";
import { hashPassword } from "../utils/password.js";
import { registerSchema } from "../validators/auth.validators.js";

// Creates an admin account from the server, because public sign-up can't.
// Reads the details from environment variables so the password isn't a command argument.
const adminSchema = registerSchema.pick({ firstName: true, lastName: true, email: true, password: true });

async function main() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD first");
  }

  const admin = adminSchema.parse({
    firstName: process.env.ADMIN_FIRST_NAME ?? "School",
    lastName: process.env.ADMIN_LAST_NAME ?? "Admin",
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, admin.email)).limit(1);
  if (existing) throw new Error("An account with this email already exists");

  await db.insert(users).values({
    ...admin,
    password: await hashPassword(admin.password),
    role: "admin",
    status: "active",
    emailVerified: true,
  });
  console.log(`Admin account created for ${admin.email}`);
}

main()
  .catch((err) => {
    console.error("Could not create the admin account:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
