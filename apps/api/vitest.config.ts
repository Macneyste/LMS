import { defineConfig } from "vitest/config";

/**
 * API tests run against a real PostgreSQL database: TEST_DATABASE_URL when
 * given (CI service container), otherwise an embedded PostgreSQL started by
 * the global setup. The development seed is loaded once per run.
 */
const databaseUrl = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54330/learnova_test";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    fileParallelism: false,
    // One worker for every file: the suite shares a database and seeding is slow.
    pool: "forks",
    isolate: false,
    testTimeout: 30_000,
    hookTimeout: 180_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: databaseUrl,
      JWT_ACCESS_SECRET: "test-access-secret-0123456789abcdef0123456789",
      JWT_REFRESH_SECRET: "test-refresh-secret-0123456789abcdef012345678",
      WEB_URL: "http://localhost:5173",
      API_URL: "http://localhost:4000",
      SEED_USER_PASSWORD: "Learnova@123",
      SEED_TIMEZONE: "Asia/Kolkata",
      LOG_LEVEL: "silent",
      REDIS_URL: "",
      SMTP_HOST: "",
      STORAGE_DRIVER: "local",
      LOCAL_STORAGE_DIR: ".data/test-uploads",
      ADMIN_EMAIL: "",
    },
  },
});
