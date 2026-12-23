import { createServer } from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { prisma } from "./lib/prisma";
import { startWorker, stopWorker } from "./jobs/queue";
import "./jobs/reminders";
import { bootstrapAdmin } from "./services/auth.service";
import { createSocketServer } from "./sockets";

async function main() {
  await prisma.$connect();
  await bootstrapAdmin();

  const app = createApp();
  const server = createServer(app);
  const io = await createSocketServer(server);

  if (env.RUN_WORKER) await startWorker();

  server.listen(env.PORT, env.HOST, () => {
    logger.info(`Learnova API listening on http://${env.HOST}:${env.PORT} (docs at /api/docs)`);
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "shutting down");
    server.close();
    await io.close();
    await stopWorker();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.fatal({ err }, "failed to start");
  process.exit(1);
});
