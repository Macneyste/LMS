import { pino } from "pino";
import { env, isTest } from "./env";

/**
 * Structured JSON logs. Secrets and credentials are redacted wherever they
 * may appear (headers, cookies, request bodies).
 */
export const logger = pino({
  level: env.LOG_LEVEL ?? (isTest ? "silent" : env.NODE_ENV === "development" ? "debug" : "info"),
  base: { service: "learnova-api" },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'res.headers["set-cookie"]',
      "*.password",
      "*.passwordHash",
      "*.currentPassword",
      "*.confirmPassword",
      "*.refreshToken",
      "*.accessToken",
      "*.token",
      "*.code",
    ],
    censor: "[redacted]",
  },
  transport:
    env.NODE_ENV === "development" && !process.env.LOG_JSON
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss", ignore: "pid,hostname,service" } }
      : undefined,
});
