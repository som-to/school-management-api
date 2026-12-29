import { afterAll, beforeAll, beforeEach, vi } from "vitest";

// Every test file gets its own in-memory Postgres instead of the real database.
vi.mock("../src/config/db.js", async () => await import("./helpers/testDb.js"));

import { closeDatabase, createTables, emptyTables } from "./helpers/testDb.js";

beforeAll(createTables);
beforeEach(emptyTables);
afterAll(closeDatabase);
