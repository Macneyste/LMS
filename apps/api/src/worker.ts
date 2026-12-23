import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { redisConnection, startWorker, stopWorker } from "./jobs/queue";
import "./jobs/reminders";
import { prisma } from "./lib/prisma";
import { attachRealtime } from "./lib/realtime";
import "./services/notification.service";

/**
 * Background worker: email and push delivery, reminder scans and session
 * cleanup. It needs REDIS_URL; events it emits reach browsers through the
 * Socket.IO Redis adapter shared with the API processes.
 */
async function main() {
  const redis = redisConnection();
  if (!redis) {
    logger.fatal("The worker needs REDIS_URL. Without Redis the API runs jobs in-process (RUN_WORKER=true).");
    process.exit(1);
  }
  await prisma.$connect();

  // A server with no HTTP listener: emits are relayed to API nodes over Redis.
  const io = new Server();
  io.adapter(createAdapter(redis.duplicate(), redis.duplicate()));
  attachRealtime(io);

  await startWorker();
  logger.info({ env: env.NODE_ENV }, "Learnova worker started");

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "worker shutting down");
    await stopWorker();
    await io.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.fatal({ err }, "worker failed to start");
  process.exit(1);
});
