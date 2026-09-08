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

let bullQueue: Queue | null = null;
export async function getQueue(): Promise<Queue> {
  if (bullQueue) return bullQueue;
  const { Queue } = await import("bullmq");
  const IORedis = (await import("ioredis")).default;
  const connection = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
  bullQueue = new Queue("growthos", {
    connection,
    defaultJobOptions: { removeOnComplete: 500, removeOnFail: 1000 },
  });
  return bullQueue;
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
    const q = await getQueue();
    const bull = await q.add(
      type,
      { jobId: job.id },
      {
        jobId: job.id,
        attempts: job.maxAttempts,
        backoff: { type: "exponential", delay: 5000 },
        delay: opts.delayMs,
      },
    );
    return prisma.job.update({ where: { id: job.id }, data: { queueJobId: bull.id } });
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
