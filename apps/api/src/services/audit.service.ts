import type { Request } from "express";
import { logger } from "../config/logger";
import { prisma, type Db } from "../lib/prisma";

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  req?: Request;
}

/** Append an audit record. Failures are logged, never surfaced to the caller. */
export async function audit(entry: AuditEntry, db: Db = prisma): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: (entry.metadata ?? undefined) as object | undefined,
        ipAddress: entry.req?.ip?.slice(0, 64) ?? null,
        userAgent: entry.req?.headers["user-agent"]?.slice(0, 512) ?? null,
      },
    });
  } catch (err) {
    logger.warn({ err, action: entry.action }, "audit log write failed");
  }
}
