import { execSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");

/** Starts a disposable PostgreSQL (unless TEST_DATABASE_URL is set), migrates and seeds it. */
export default async function setup() {
  let stop: (() => Promise<void>) | undefined;
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54330/learnova_test";

  if (!process.env.TEST_DATABASE_URL) {
    const { default: EmbeddedPostgres } = await import("embedded-postgres");
    const dir = path.join(apiRoot, ".data", "pg-test");
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
    const pg = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "postgres", port: 54330, persistent: false, onLog: () => {} });
    await pg.initialise();
    await pg.start();
    await pg.createDatabase("learnova_test");
    stop = async () => {
      await pg.stop();
    };
  }

  const env = { ...process.env, NODE_ENV: "test", DATABASE_URL: url, SEED_USER_PASSWORD: "Learnova@123", SEED_TIMEZONE: "Asia/Kolkata", LOG_LEVEL: "silent", JWT_ACCESS_SECRET: "test-access-secret-0123456789abcdef0123456789", JWT_REFRESH_SECRET: "test-refresh-secret-0123456789abcdef012345678" };
  execSync("npx prisma migrate deploy", { cwd: apiRoot, env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { cwd: apiRoot, env, stdio: "pipe" });

  return async () => {
    await stop?.();
  };
}
