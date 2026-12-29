import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Starting the in-memory database takes a moment on slower computers.
    hookTimeout: 60_000,
    testTimeout: 20_000,
    // These win over a local .env file, so tests never use real keys or send real emails.
    env: {
      NODE_ENV: "test",
      API_PREFIX: "/api",
      DATABASE_URL: "postgresql://tests-use-an-in-memory-database",
      JWT_SECRET: "test-access-secret",
      JWT_EXPIRES_IN: "7d",
      JWT_REFRESH_SECRET: "test-refresh-secret",
      JWT_REFRESH_EXPIRES_IN: "30d",
      BREVO_API_KEY: "",
      CORS_ORIGIN: "http://localhost:5173",
      RATE_LIMIT_WINDOW_MS: "900000",
      RATE_LIMIT_MAX_REQUESTS: "100000",
      LOG_LEVEL: "silent",
    },
  },
});
