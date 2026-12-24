import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { z } from "zod";

// apps/api/.env first, then the workspace root .env for anything missing.
// Works from src/config (tsx) and from the dist bundle. Real environment
// variables always win; dotenv never overrides them.
const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = [path.resolve(here, "../.."), path.resolve(here, ".."), process.cwd()].find((dir) => path.basename(dir) === "api") ?? process.cwd();
for (const file of new Set([path.join(apiRoot, ".env"), path.resolve(apiRoot, "../../.env")])) loadEnv({ path: file, quiet: true });

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const duration = z.string().regex(/^\d+[smhd]$/, "Use a duration such as 15m, 12h or 30d");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().default("0.0.0.0"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
  TRUST_PROXY: z.string().default("loopback"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: optional,

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  ACCESS_TOKEN_EXPIRY: duration.default("15m"),
  REFRESH_TOKEN_EXPIRY: duration.default("30d"),
  COOKIE_DOMAIN: optional,
  COOKIE_SECURE: bool,

  WEB_URL: z.url().default("http://localhost:5173"),
  API_URL: z.url().default("http://localhost:4000"),
  /** Extra allowed CORS origins (comma separated), e.g. the Expo dev server. */
  CORS_ORIGINS: optional,

  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  SMTP_FROM: z.string().default("Learnova <no-reply@learnova.local>"),
  SMTP_SECURE: bool,

  STORAGE_DRIVER: z.enum(["s3", "local"]).optional(),
  LOCAL_STORAGE_DIR: z.string().default(".data/uploads"),
  S3_ENDPOINT: optional,
  /** Host that browsers use for signed URLs, when it differs from S3_ENDPOINT (e.g. Docker networks). */
  S3_PUBLIC_ENDPOINT: optional,
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: optional,
  S3_ACCESS_KEY: optional,
  S3_SECRET_KEY: optional,
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(86_400).default(300),
  CLAMAV_HOST: optional,
  CLAMAV_PORT: z.coerce.number().int().default(3310),

  LIVEKIT_URL: optional,
  /** URL that clients connect to, when it differs from LIVEKIT_URL (which the API uses). */
  LIVEKIT_PUBLIC_URL: optional,
  LIVEKIT_API_KEY: optional,
  LIVEKIT_API_SECRET: optional,

  EXPO_PROJECT_ID: optional,
  EXPO_ACCESS_TOKEN: optional,

  ADMIN_EMAIL: optional,
  ADMIN_BOOTSTRAP_PASSWORD: optional,

  /** Run BullMQ workers inside the API process (single-node deployments). */
  RUN_WORKER: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

export type Env = z.infer<typeof schema>;

function load(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const env = parsed.data;

  if (env.NODE_ENV === "production") {
    const problems: string[] = [];
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) problems.push("JWT secrets must differ");
    if (/change-me|example|secret123/i.test(env.JWT_ACCESS_SECRET + env.JWT_REFRESH_SECRET)) problems.push("JWT secrets look like placeholders");
    if ((env.STORAGE_DRIVER ?? "s3") === "s3" && !(env.S3_BUCKET && env.S3_ACCESS_KEY && env.S3_SECRET_KEY)) {
      problems.push("S3 storage must be configured in production");
    }
    if (!env.SMTP_HOST) problems.push("SMTP_HOST must be configured in production");
    if (problems.length) throw new Error(`Unsafe production configuration:\n  - ${problems.join("\n  - ")}`);
  }
  return env;
}

export const env = load();

export const isProduction = env.NODE_ENV === "production" || env.NODE_ENV === "staging";
export const isTest = env.NODE_ENV === "test";

export const storageDriver: "s3" | "local" =
  env.STORAGE_DRIVER ?? (env.S3_BUCKET && env.S3_ACCESS_KEY && env.S3_SECRET_KEY ? "s3" : "local");

export const features = {
  redis: Boolean(env.REDIS_URL),
  smtp: Boolean(env.SMTP_HOST),
  livekit: Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET),
  s3: storageDriver === "s3",
  clamav: Boolean(env.CLAMAV_HOST),
  push: true,
};

export const allowedOrigins = [env.WEB_URL, ...(env.CORS_ORIGINS?.split(",").map((o) => o.trim()).filter(Boolean) ?? [])];

/** "15m" → milliseconds. */
export function durationMs(value: string): number {
  const n = Number.parseInt(value, 10);
  const unit = value.slice(-1);
  const factor = unit === "s" ? 1_000 : unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : 86_400_000;
  return n * factor;
}
