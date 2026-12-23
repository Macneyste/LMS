/**
 * Creates (or re-sends the invitation for) the first administrator from
 * ADMIN_EMAIL and ADMIN_BOOTSTRAP_PASSWORD. Safe to run repeatedly: an
 * existing account is never overwritten.
 */
import { logger } from "../src/config/logger";
import { prisma } from "../src/lib/prisma";
import { bootstrapAdmin } from "../src/services/auth.service";

bootstrapAdmin()
  .then(() => logger.info("Administrator bootstrap finished"))
  .catch((err) => {
    logger.error({ err }, "Administrator bootstrap failed");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
