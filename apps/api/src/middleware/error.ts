import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { logger } from "../config/logger";
import { isProduction } from "../config/env";
import { Prisma } from "../lib/prisma";
import { ApiError } from "../utils/http";
import { formatZodError } from "../utils/router";

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new ApiError(404, "ROUTE_NOT_FOUND", `No route for ${req.method} ${req.path}`));
}

/** Converts every error into the `{ error: { code, message, details } }` envelope. */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let error: ApiError;

  if (err instanceof ApiError) {
    error = err;
  } else if (err instanceof ZodError) {
    error = ApiError.validation(formatZodError(err));
  } else if (err instanceof MulterError) {
    error =
      err.code === "LIMIT_FILE_SIZE"
        ? new ApiError(413, "FILE_TOO_LARGE", "The file is larger than the allowed size")
        : ApiError.badRequest(err.message);
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      error = ApiError.conflict("A record with these details already exists", { target: err.meta?.target });
    } else if (err.code === "P2025") {
      error = ApiError.notFound();
    } else if (err.code === "P2003") {
      error = ApiError.conflict("This record is still referenced by other records");
    } else {
      error = new ApiError(500, "DATABASE_ERROR", "A database error occurred");
    }
  } else if (err && typeof err === "object" && "type" in err && (err as { type: string }).type === "entity.parse.failed") {
    error = ApiError.badRequest("The request body is not valid JSON");
  } else if (err && typeof err === "object" && "type" in err && (err as { type: string }).type === "entity.too.large") {
    error = new ApiError(413, "PAYLOAD_TOO_LARGE", "The request body is too large");
  } else {
    error = new ApiError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  }

  if (error.status >= 500) {
    logger.error({ err, requestId: req.requestId, path: req.path }, "request failed");
  }

  res.status(error.status).json({
    error: {
      code: error.code,
      message: error.message,
      details: error.details,
      requestId: req.requestId,
      ...(isProduction || error.status < 500 || !(err instanceof Error) ? {} : { debug: err.message }),
    },
  });
}
