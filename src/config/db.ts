import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { env } from "./env.js";
import * as schema from "../models/index.js";

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: { rejectUnauthorized: false },
});

export const db = drizzle(pool, { schema });

/** DB handle usable both outside and inside a `db.transaction(async (tx) => ...)` block. */
export type DbClient = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
