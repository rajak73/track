import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.env") });

const { prisma } = await import("@growthos/db");
const {
  jobDriver,
  runJobAttempt,
  enqueueJob,
  registerRepeatableJobs,
  startInlineScheduler,
  sweepStrandedJobs,
  SCHEDULES,
} = await import("@growthos/jobs");
const { aiStatus } = await import("@growthos/core");
const { assertBootConfig, describeConfig } = await import("@growthos/shared");

const log = (msg: string, extra: Record<string, unknown> = {}) =>
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "info",
      service: "worker",
      msg,
      ...extra,
    }),
  );
const logError = (msg: string, extra: Record<string, unknown> = {}) =>
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      service: "worker",
      msg,
      ...extra,
    }),
  );

/**
 * Liveness and readiness for the worker (§33).
 *
 * A container orchestrator cannot supervise a process it cannot probe, and "the queue silently
 * stopped draining" is exactly the failure a pilot would notice last. Liveness answers whether
 * this process is alive; readiness answers whether it can actually do work — the database and,
 * when the queue is Redis-backed, Redis.
 *
 * Never fatal: a health port that cannot bind must not stop the worker doing its job.
 */
function startHealthServer(isReady: () => Promise<{ ok: boolean; checks: unknown }>) {
  const port = Number(process.env.WORKER_HEALTH_PORT ?? 3001);
  const server = createServer((req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.url === "/health/live") return send(200, { ok: true, service: "worker" });
    if (req.url === "/health/ready") {
      void isReady()
        .then((r) => send(r.ok ? 200 : 503, { ...r, service: "worker" }))
        .catch(() => send(503, { ok: false, service: "worker" }));
      return;
    }
    send(404, { ok: false });
  });
  server.on("error", (err) =>
    logError("health server could not start; the worker continues without probes", {
      port,
      error: (err as Error).message,
    }),
  );
  server.listen(port, () => log("worker health server listening", { port }));
  return server;
}

async function main() {
  // Refuse to start on a forbidden configuration rather than discovering it in production.
  const config = assertBootConfig();
  for (const w of config.warnings) log("config warning", { warning: w });
  await prisma.$queryRaw`SELECT 1`;
  const driver = jobDriver();
  log("worker starting", { driver, ai: aiStatus(), config: describeConfig(config) });

  let redisReady: (() => Promise<void>) | null = null;
  const health = startHealthServer(async () => {
    const checks: Record<string, boolean> = {};
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = true;
    } catch {
      checks.database = false;
    }
    if (redisReady) {
      try {
        await redisReady();
        checks.redis = true;
      } catch {
        checks.redis = false;
      }
    }
    return { ok: Object.values(checks).every(Boolean), checks };
  });
  if (driver === "bullmq") {
    const { Worker } = await import("bullmq");
    const IORedis = (await import("ioredis")).default;
    const connection = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
    redisReady = async () => {
      if ((await connection.ping()) !== "PONG") throw new Error("no PONG");
    };
    await registerRepeatableJobs();
    const worker = new Worker(
      "growthos",
      async (job) => {
        const data = job.data as {
          jobId?: string;
          schedule?: string;
          type?: string;
          payload?: unknown;
        };
        if (data.schedule && data.type) {
          // Repeatable job: create a tracked Job row and run it inline.
          const tracked = await enqueueJob(data.type as never, (data.payload ?? {}) as never, {
            wait: false,
          });
          return { scheduled: data.schedule, jobId: tracked.id };
        }
        if (!data.jobId) throw new Error("job without jobId");
        return runJobAttempt(data.jobId, job.attemptsMade + 1);
      },
      {
        connection,
        concurrency: Number(process.env.WORKER_CONCURRENCY ?? 3),
        lockDuration: 5 * 60_000,
      },
    );
    // On the worker's own timer, deliberately NOT as a queued job: a sweep that depends on the
    // queue cannot fix the queue. This is what makes a Redis blip during enqueue self-healing
    // rather than a Job row that sits QUEUED for ever with nothing to run it.
    const sweep = setInterval(
      () => {
        void sweepStrandedJobs().catch((err) =>
          logError("stranded-job sweep failed", { error: (err as Error).message }),
        );
      },
      Number(process.env.QUEUE_SWEEP_INTERVAL_MS ?? 5 * 60_000),
    );

    worker.on("completed", (job) => log("job completed", { id: job.id, name: job.name }));
    worker.on("failed", (job, err) =>
      logError("job failed", { id: job?.id, name: job?.name, error: err.message }),
    );
    const shutdown = async () => {
      log("shutting down");
      clearInterval(sweep);
      health.close();
      await worker.close();
      await connection.quit();
      await prisma.$disconnect();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } else {
    log("inline driver: running scheduler in-process", { schedules: SCHEDULES.map((s) => s.name) });
    const stop = startInlineScheduler((m) => logError(m));
    const stopAll = () => {
      stop();
      health.close();
      process.exit(0);
    };
    process.on("SIGINT", stopAll);
    process.on("SIGTERM", stopAll);
  }
  // Kick an immediate publishing tick so demo schedules don't wait a full minute.
  await enqueueJob("PUBLISHING", {});
}

main().catch((err) => {
  logError("worker crashed", { error: err instanceof Error ? err.stack : String(err) });
  process.exit(1);
});
