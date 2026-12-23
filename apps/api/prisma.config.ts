import "dotenv/config";
import path from "node:path";
import { defineConfig } from "prisma/config";

// Load the workspace-level .env as a fallback (apps/api/.env wins).
import { config as loadEnv } from "dotenv";
loadEnv({ path: path.resolve(import.meta.dirname, "../../.env"), quiet: true });

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // A placeholder keeps `prisma generate` working without a database.
    url: process.env.DATABASE_URL ?? "postgresql://learnova:learnova@localhost:5432/learnova",
  },
});
