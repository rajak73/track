import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.env") });

const { prisma } = await import("@growthos/db");
const {
  jobDriver,
  runJobAttempt,
  enqueueJob,
  registerRepeatableJobs,
  startInlineScheduler,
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

async function main() {
  // Refuse to start on a forbidden configuration rather than discovering it in production.
  const config = assertBootConfig();
  for (const w of config.warnings) log("config warning", { warning: w });
  await prisma.$queryRaw`SELECT 1`;
  const driver = jobDriver();
  log("worker starting", { driver, ai: aiStatus(), config: describeConfig(config) });
  if (driver === "bullmq") {
    const { Worker } = await import("bullmq");
    const IORedis = (await import("ioredis")).default;
    const connection = new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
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
    worker.on("completed", (job) => log("job completed", { id: job.id, name: job.name }));
    worker.on("failed", (job, err) =>
      logError("job failed", { id: job?.id, name: job?.name, error: err.message }),
    );
    const shutdown = async () => {
      log("shutting down");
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
    process.on("SIGINT", () => {
      stop();
      process.exit(0);
    });
  }
  // Kick an immediate publishing tick so demo schedules don't wait a full minute.
  await enqueueJob("PUBLISHING", {});
}

main().catch((err) => {
  logError("worker crashed", { error: err instanceof Error ? err.stack : String(err) });
  process.exit(1);
});
