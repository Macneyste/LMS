import { Queue, Worker, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";
import { env, features, isTest } from "../config/env";
import { logger } from "../config/logger";

/**
 * Background jobs. With REDIS_URL set, jobs go through BullMQ (retries with
 * exponential back-off, repeatable reminder scans, separate worker process
 * possible). Without Redis (local development, tests) jobs run in-process.
 */

export type JobName = "notification.deliver" | "email.send" | "reminders.scan" | "sessions.cleanup";
export type JobHandler = (data: unknown) => Promise<void>;

const QUEUE = "learnova";
const handlers = new Map<JobName, JobHandler>();

let connection: Redis | null = null;
let queue: Queue | null = null;
let worker: Worker | null = null;
const pending = new Set<Promise<void>>();

export function redisConnection(): Redis | null {
  if (!features.redis) return null;
  connection ??= new Redis(env.REDIS_URL!, { maxRetriesPerRequest: null });
  return connection;
}

function getQueue(): Queue | null {
  const conn = redisConnection();
  if (!conn) return null;
  queue ??= new Queue(QUEUE, { connection: conn });
  return queue;
}

export function registerJob(name: JobName, handler: JobHandler) {
  handlers.set(name, handler);
}

const DEFAULTS: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 10_000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};

export async function enqueue(name: JobName, data: unknown, opts: JobsOptions = {}): Promise<void> {
  const q = getQueue();
  if (q) {
    await q.add(name, data, { ...DEFAULTS, ...opts });
    return;
  }
  const handler = handlers.get(name);
  if (!handler) {
    logger.warn({ name }, "no handler registered for job");
    return;
  }
  // In-process fallback: run after the current request finishes.
  const run = (async () => {
    await new Promise((r) => setImmediate(r));
    try {
      await handler(data);
    } catch (err) {
      logger.error({ err, name }, "in-process job failed");
    }
  })();
  pending.add(run);
  void run.finally(() => pending.delete(run));
}

/** Wait for in-process jobs (tests). */
export async function drainJobs(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}

let interval: NodeJS.Timeout | null = null;

/** Start the worker and the repeatable reminder scan. */
export async function startWorker(): Promise<void> {
  const conn = redisConnection();
  if (conn) {
    worker = new Worker(
      QUEUE,
      async (job) => {
        const handler = handlers.get(job.name as JobName);
        if (!handler) throw new Error(`Unknown job ${job.name}`);
        await handler(job.data);
      },
      { connection: conn, concurrency: 8 },
    );
    worker.on("failed", (job, err) => logger.warn({ err, job: job?.name, attempts: job?.attemptsMade }, "job failed"));
    const q = getQueue()!;
    await q.upsertJobScheduler("reminders-every-minute", { every: 60_000 }, { name: "reminders.scan", data: {} });
    await q.upsertJobScheduler("sessions-cleanup-daily", { every: 86_400_000 }, { name: "sessions.cleanup", data: {} });
    logger.info("BullMQ worker started");
    return;
  }
  if (isTest) return;
  const scan = handlers.get("reminders.scan");
  if (scan) {
    interval = setInterval(() => void scan({}).catch((err) => logger.error({ err }, "reminder scan failed")), 60_000);
    interval.unref();
  }
  logger.info("Redis not configured — background jobs run in-process");
}

export async function stopWorker(): Promise<void> {
  if (interval) clearInterval(interval);
  await worker?.close();
  await queue?.close();
  await connection?.quit().catch(() => undefined);
  worker = null;
  queue = null;
  connection = null;
}
