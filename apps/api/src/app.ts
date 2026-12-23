import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";
import { allowedOrigins, env, features, isTest } from "./config/env";
import { logger } from "./config/logger";
import { prisma } from "./lib/prisma";
import { apiLimiter } from "./middleware/rate-limit";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { buildOpenApiDocument } from "./openapi/document";
import { apiRouter } from "./routes";
import { redisConnection } from "./jobs/queue";

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", /^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY);

  app.use((req, res, next) => {
    const incoming = req.headers["x-request-id"];
    req.requestId = typeof incoming === "string" && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    res.setHeader("x-request-id", req.requestId);
    next();
  });

  if (!isTest) {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => (req as express.Request).requestId ?? randomUUID(),
        autoLogging: { ignore: (req) => req.url === "/health" || req.url === "/api/v1/health" },
        customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
        serializers: {
          req: (req) => ({ id: req.id, method: req.method, url: req.url }),
          res: (res) => ({ statusCode: res.statusCode }),
        },
      }),
    );
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "same-site" },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // Swagger UI needs inline styles; everything else is same-origin.
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );

  app.use(
    cors({
      origin(origin, cb) {
        // Native apps and server-to-server calls send no Origin header.
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        cb(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token", "X-Request-Id", "X-Client-Platform"],
      exposedHeaders: ["X-Request-Id", "Content-Disposition"],
      maxAge: 600,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));

  // Public static assets (default avatars, brand mark).
  app.use("/static", express.static(path.resolve(here, "../public"), { maxAge: "7d", immutable: false, fallthrough: false }));

  const health = async (_req: express.Request, res: express.Response) => {
    const checks: Record<string, "ok" | "error" | "disabled"> = { database: "ok", redis: features.redis ? "ok" : "disabled" };
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      checks.database = "error";
    }
    if (features.redis) {
      try {
        await redisConnection()?.ping();
      } catch {
        checks.redis = "error";
      }
    }
    const healthy = Object.values(checks).every((v) => v !== "error");
    res.status(healthy ? 200 : 503).json({ status: healthy ? "ok" : "degraded", checks, uptime: Math.round(process.uptime()), version: process.env.npm_package_version ?? "1.0.0" });
  };
  app.get("/health", health);
  app.get("/api/v1/health", health);
  app.get("/api/v1/live", (_req, res) => {
    res.json({ status: "ok" });
  });

  const openapi = buildOpenApiDocument();
  app.get("/api/v1/openapi.json", (_req, res) => {
    res.json(openapi);
  });
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: "Learnova API" }));

  app.use("/api/v1", apiLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
