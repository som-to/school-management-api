import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../src/models/index.js";

const client = new PGlite();

export const db = drizzle(client, { schema });
export const pool = { end: () => client.close() };

const migrationsDir = new URL("../../drizzle/", import.meta.url);

/** Builds the tables from the same SQL files the real database uses. */
export async function createTables() {
  const files = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort();
  for (const file of files) {
    await client.exec(readFileSync(new URL(file, migrationsDir), "utf8"));
  }
}

export async function emptyTables() {
  const { rows } = await client.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public'",
  );
  const names = rows.map((row) => `"${row.tablename}"`).join(", ");
  await client.exec(`truncate ${names} cascade`);
}

export const closeDatabase = () => client.close();
