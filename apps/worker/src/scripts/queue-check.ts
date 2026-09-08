/**
 * Proves the real queue path, not the development shortcut (§31).
 *
 * Everything in the test suite runs jobs inline: the handler is called in-process and the queue
 * is never involved. That is fine for testing what a handler does and proves nothing about the
 * shape a deployment actually runs — a web process enqueueing to Redis and a separate worker
 * consuming from it. This script runs that shape.
 *
 *   pnpm check:queue
 *
 * It spawns the real worker entrypoint, enqueues through the same enqueueJob() the API uses, and
 * watches the Job rows. It writes only its own jobs and touches no customer data.
 */
import { config } from "dotenv";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
config({ path: path.resolve(process.cwd(), ".env") });

process.env.JOB_DRIVER = "bullmq";

const { prisma } = await import("@growthos/db");
const { enqueueJob, jobDriver } = await import("@growthos/jobs");

type Status = "ok" | "fail";
const rows: { status: Status; name: string; detail: string }[] = [];
const add = (status: Status, name: string, detail: string) => rows.push({ status, name, detail });

if (!process.env.REDIS_URL) {
  console.error("\nREDIS_URL is not set. This check exists to exercise the Redis-backed queue.\n");
  process.exit(2);
}
if (jobDriver() !== "bullmq") {
  console.error("\nJOB_DRIVER did not resolve to bullmq — nothing here would be proven.\n");
  process.exit(2);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForJob(id: string, timeoutMs = 90_000) {
  const started = Date.now();
  for (;;) {
    const job = await prisma.job.findUnique({ where: { id } });
    if (job && ["SUCCESS", "FAILED", "CANCELLED"].includes(job.status)) return job;
    if (Date.now() - started > timeoutMs) return prisma.job.findUnique({ where: { id } });
    await sleep(750);
  }
}

console.log("\nGROWTHOS QUEUE CHECK — real worker, real Redis\n");

let worker: ChildProcess | null = null;
try {
  // The real entrypoint, exactly as `pnpm start:worker` runs it in a deployment.
  worker = spawn("pnpm", ["--filter", "@growthos/worker", "start"], {
    env: { ...process.env, JOB_DRIVER: "bullmq", WORKER_HEALTH_PORT: "3012" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const logs: string[] = [];
  worker.stdout?.on("data", (d) => logs.push(String(d)));
  worker.stderr?.on("data", (d) => logs.push(String(d)));

  // Wait for the worker to announce itself rather than guessing at a sleep.
  const bootStarted = Date.now();
  while (!logs.join("").includes("worker starting")) {
    if (Date.now() - bootStarted > 90_000) throw new Error("worker never started");
    await sleep(500);
  }
  add(
    "ok",
    "worker boots",
    `announced itself in ${((Date.now() - bootStarted) / 1000).toFixed(1)}s`,
  );

  // 1. A job enqueued by the web side is consumed by a separate process.
  const brand = await prisma.brand.findFirst({ select: { id: true, organizationId: true } });
  if (!brand) throw new Error("no brand in the database — run pnpm db:seed");
  const scoring = await enqueueJob(
    "TREND_SCORING",
    { brandId: brand.id },
    { organizationId: brand.organizationId, brandId: brand.id },
  );
  const done = await waitForJob(scoring.id);
  add(
    done?.status === "SUCCESS" ? "ok" : "fail",
    "enqueue → consume",
    `job ${scoring.id} ended ${done?.status ?? "MISSING"} after ${done?.attempts ?? 0} attempt(s)` +
      (done?.status === "SUCCESS"
        ? `, result=${JSON.stringify(done.result)}`
        : ` — ${done?.error ?? ""}`),
  );

  // 2. A job whose payload cannot succeed must fail visibly, with its attempts recorded, and
  //    must not sit QUEUED forever pretending to be in progress.
  const doomed = await enqueueJob(
    "TREND_SCORING",
    { brandId: "brand-that-does-not-exist" },
    { maxAttempts: 2 },
  );
  const failed = await waitForJob(doomed.id);
  add(
    failed?.status === "FAILED" ? "ok" : "fail",
    "failure is recorded",
    `job ${doomed.id} ended ${failed?.status ?? "MISSING"} after ${failed?.attempts ?? 0} attempt(s)`,
  );

  // 3. Retrying the same work must not duplicate its effect. Scoring is idempotent by
  //    (trendId, brandId), so running it twice must leave the same number of rows.
  const before = await prisma.trendBrandScore.count({ where: { brandId: brand.id } });
  const again = await enqueueJob("TREND_SCORING", { brandId: brand.id }, { brandId: brand.id });
  await waitForJob(again.id);
  const after = await prisma.trendBrandScore.count({ where: { brandId: brand.id } });
  add(
    before === after ? "ok" : "fail",
    "idempotent replay",
    `trend scores ${before} → ${after} after running the same job twice`,
  );

  // 4. Every job is visible in the operator's job list whichever driver ran it.
  const tracked = await prisma.job.count({
    where: { id: { in: [scoring.id, doomed.id, again.id] } },
  });
  add(
    tracked === 3 ? "ok" : "fail",
    "jobs are tracked",
    `${tracked}/3 rows visible to the operator`,
  );
} catch (err) {
  add("fail", "queue check", (err as Error).message);
} finally {
  worker?.kill("SIGTERM");
  await sleep(1500);
  worker?.kill("SIGKILL");
  await prisma.$disconnect();
}

const width = Math.max(...rows.map((r) => r.name.length));
for (const r of rows)
  console.log(`${r.status === "ok" ? "  ok " : " FAIL"}  ${r.name.padEnd(width)}  ${r.detail}`);
const failures = rows.filter((r) => r.status === "fail");
console.log(`\n${rows.length - failures.length} passed, ${failures.length} failed\n`);
process.exit(failures.length ? 1 : 0);
