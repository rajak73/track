import type { Queue } from "bullmq";
import { prisma, type Job } from "@growthos/db";
import { createLogger, type JobType } from "@growthos/shared";
import { handlers, type JobPayloads } from "./handlers";

const logger = createLogger("jobs");

export type JobDriver = "inline" | "bullmq";

export function jobDriver(): JobDriver {
  const d = (process.env.JOB_DRIVER ?? "bullmq").toLowerCase();
  if (d === "bullmq" && process.env.REDIS_URL) return "bullmq";
  return "inline";
}

/** How long a request may spend trying to reach the queue before it gives up. */
const DISPATCH_TIMEOUT_MS = Number(process.env.QUEUE_DISPATCH_TIMEOUT_MS ?? 10_000);

let bullQueue: Queue | null = null;
export async function getQueue(): Promise<Queue> {
  if (bullQueue) return bullQueue;
  const { Queue } = await import("bullmq");
  const IORedis = (await import("ioredis")).default;
  // The PRODUCER connection, which lives on the request path. `maxRetriesPerRequest: null` is
  // required for a BullMQ *worker* and is exactly wrong here: with it, an unreachable Redis made
  // enqueue retry for ever, so approving an idea did not fail — it hung, and so did the HTTP
  // request behind it. A producer must fail fast and let the caller decide.
  const connection = new IORedis(process.env.REDIS_URL!, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    connectTimeout: 5_000,
    // Never let a reconnect storm hold a request open.
    retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
  });
  // ioredis emits on a dead connection; without a listener this becomes an unhandled error.
  connection.on("error", (err) => logger.warn("queue connection error", { error: err.message }));
  bullQueue = new Queue("growthos", {
    connection,
    defaultJobOptions: { removeOnComplete: 500, removeOnFail: 1000 },
  });
  return bullQueue;
}

/** Drops the cached producer so a poisoned connection is not reused. Used on dispatch failure. */
export function resetJobQueue(): void {
  const q = bullQueue;
  bullQueue = null;
  void q?.close().catch(() => {});
}

function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms}ms`)), ms);
    work.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/**
 * Proves the queue is reachable, for readiness probes (§33).
 *
 * Enqueueing is on the request path — approving an idea or starting a render fails outright if
 * the queue is unreachable — so a web process that cannot reach Redis is not ready to serve,
 * even though it can still render a page.
 */
export async function pingJobQueue(): Promise<void> {
  if (jobDriver() !== "bullmq") return;
  const q = await getQueue();
  // getJobCounts() is a real round trip to Redis through the same connection enqueue uses, which
  // is what we actually want to know — more useful than PING and typed by bullmq.
  await q.getJobCounts("wait", "active", "failed");
}

export interface EnqueueOptions {
  organizationId?: string;
  brandId?: string;
  maxAttempts?: number;
  delayMs?: number;
  /** Inline driver only: await completion (used by tests and synchronous demo flows). */
  wait?: boolean;
}

/** Persist a Job row, then dispatch. Every job is visible in the admin panel regardless of driver. */
export async function enqueueJob<T extends JobType>(
  type: T,
  payload: JobPayloads[T],
  opts: EnqueueOptions = {},
): Promise<Job> {
  const driver = jobDriver();
  const job = await prisma.job.create({
    data: {
      type,
      payload: payload as object,
      organizationId: opts.organizationId,
      brandId: opts.brandId,
      maxAttempts: opts.maxAttempts ?? 3,
      driver,
    },
  });
  if (driver === "bullmq") {
    try {
      return await withTimeout(
        dispatchToQueue(job, opts.delayMs),
        DISPATCH_TIMEOUT_MS,
        "reaching the job queue",
      );
    } catch (err) {
      resetJobQueue();
      // Redis was unreachable. The Job row already exists, so without this it would sit QUEUED
      // for ever with nothing to run it: the owner sees an error, her credits may already be
      // reserved, and when Redis comes back nothing picks the work up. Recording the failure
      // makes the row match what she was told, and `sweepStrandedJobs()` re-dispatches anything
      // that was stranded by a blip rather than by a hard failure.
      await prisma.job.update({
        where: { id: job.id },
        data: {
          status: "QUEUED",
          error: `Could not reach the job queue: ${err instanceof Error ? err.message : String(err)}`,
        },
      });
      throw err;
    }
  }
  const run = () => runJobWithRetries(job.id);
  if (opts.wait) {
    await run();
    return prisma.job.findUniqueOrThrow({ where: { id: job.id } });
  }
  if (opts.delayMs) setTimeout(() => void run(), opts.delayMs);
  else setImmediate(() => void run());
  return job;
}

async function dispatchToQueue(job: Job, delayMs?: number): Promise<Job> {
  const q = await getQueue();
  const bull = await q.add(
    job.type,
    { jobId: job.id },
    {
      // Keyed by our own id, so re-dispatching a stranded job is a no-op rather than a duplicate.
      jobId: job.id,
      attempts: job.maxAttempts,
      backoff: { type: "exponential", delay: 5000 },
      delay: delayMs,
    },
  );
  return prisma.job.update({
    where: { id: job.id },
    data: { queueJobId: bull.id, error: null },
  });
}

/**
 * Re-dispatches jobs that were recorded but never reached the queue (§52).
 *
 * A Redis blip during enqueue leaves a Job row with no queue entry behind it. BullMQ dedupes on
 * our job id, so re-adding one that did make it through is harmless — which means this can sweep
 * on a timer without needing to know which is which.
 */
export async function sweepStrandedJobs(olderThanMs = 5 * 60_000): Promise<number> {
  if (jobDriver() !== "bullmq") return 0;
  const stranded = await prisma.job.findMany({
    where: {
      status: "QUEUED",
      driver: "bullmq",
      createdAt: { lt: new Date(Date.now() - olderThanMs) },
    },
    take: 100,
  });
  let redispatched = 0;
  for (const job of stranded) {
    try {
      await dispatchToQueue(job);
      redispatched++;
    } catch (err) {
      logger.error("could not re-dispatch a stranded job", {
        jobId: job.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  if (redispatched) logger.info("re-dispatched stranded jobs", { count: redispatched });
  return redispatched;
}

/** Runs one attempt. Throws on failure so BullMQ can apply its own retry/backoff. */
export async function runJobAttempt(jobId: string, attempt: number): Promise<unknown> {
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
  if (job.status === "SUCCESS" || job.status === "CANCELLED") return job.result;
  await prisma.job.update({
    where: { id: jobId },
    data: { status: "PROCESSING", startedAt: job.startedAt ?? new Date(), attempts: attempt },
  });
  const handler = handlers[job.type as JobType] as
    ((p: unknown, ctx: { jobId: string; attempt: number }) => Promise<unknown>) | undefined;
  if (!handler) {
    await prisma.job.update({
      where: { id: jobId },
      data: { status: "FAILED", error: `Unknown job type ${job.type}`, finishedAt: new Date() },
    });
    throw new Error(`Unknown job type ${job.type}`);
  }
  try {
    const result = await handler(job.payload, { jobId, attempt });
    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: "SUCCESS",
        result: (result ?? null) as object,
        finishedAt: new Date(),
        error: null,
      },
    });
    // A job that only succeeded on a retry is not the same as one that worked first time: it
    // spent the wall-clock of every failed attempt. Clearing `error` on success is right for
    // the row, but the cause has to survive somewhere or slow retries stay invisible.
    if (attempt > 1)
      logger.warn("job succeeded after a retry", { jobId, type: job.type, attempts: attempt });
    return result;
  } catch (err) {
    const message = err instanceof Error ? `${err.message}` : String(err);
    const willRetry = attempt < job.maxAttempts;
    logger.warn("job attempt failed", {
      jobId,
      type: job.type,
      attempt,
      maxAttempts: job.maxAttempts,
      willRetry,
      error: message.slice(0, 500),
    });
    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: willRetry ? "RETRYING" : "FAILED",
        error: message.slice(0, 2000),
        finishedAt: willRetry ? null : new Date(),
      },
    });
    throw err;
  }
}

/** Inline driver: exponential backoff retries in-process. */
export async function runJobWithRetries(jobId: string): Promise<unknown> {
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
  let lastErr: unknown;
  for (let attempt = 1; attempt <= job.maxAttempts; attempt++) {
    try {
      return await runJobAttempt(jobId, attempt);
    } catch (err) {
      lastErr = err;
      if (attempt < job.maxAttempts)
        await new Promise((r) => setTimeout(r, Math.min(2000, 200 * 2 ** attempt)));
    }
  }
  return { error: lastErr instanceof Error ? lastErr.message : String(lastErr) };
}

export async function cancelJob(jobId: string) {
  const job = await prisma.job.update({
    where: { id: jobId },
    data: { status: "CANCELLED", finishedAt: new Date() },
  });
  if (job.driver === "bullmq" && job.queueJobId) {
    const q = await getQueue();
    const b = await q.getJob(job.queueJobId);
    await b?.remove().catch(() => undefined);
  }
  return job;
}

export async function retryJob(jobId: string) {
  await prisma.job.update({
    where: { id: jobId },
    data: { status: "QUEUED", attempts: 0, error: null, finishedAt: null },
  });
  if (jobDriver() === "bullmq") {
    const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    const q = await getQueue();
    await q.add(
      job.type,
      { jobId },
      {
        jobId: `${jobId}:retry:${Date.now()}`,
        attempts: job.maxAttempts,
        backoff: { type: "exponential", delay: 5000 },
      },
    );
    return job;
  }
  setImmediate(() => void runJobWithRetries(jobId));
  return prisma.job.findUniqueOrThrow({ where: { id: jobId } });
}

export async function listJobs(
  filters: { brandId?: string; organizationId?: string; status?: string; limit?: number } = {},
) {
  return prisma.job.findMany({
    where: {
      ...(filters.brandId ? { brandId: filters.brandId } : {}),
      ...(filters.organizationId ? { organizationId: filters.organizationId } : {}),
      ...(filters.status ? { status: filters.status as Job["status"] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: filters.limit ?? 50,
  });
}
