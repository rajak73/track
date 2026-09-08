import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "@growthos/core/test-helpers";
import { enqueueJob, jobDriver, retryJob, runJobAttempt } from "./service";

let f: Fixture;
beforeAll(async () => {
  f = await createFixture({ withTrends: true });
}, 120000);

describe("job service (inline driver)", () => {
  it("persists jobs, runs handlers and stores results", async () => {
    expect(jobDriver()).toBe("inline");
    const job = await enqueueJob(
      "CONTENT_RECOMMENDATION",
      { brandId: f.brandId, limit: 2 },
      { organizationId: f.orgId, brandId: f.brandId, wait: true },
    );
    expect(job.status).toBe("SUCCESS");
    expect((job.result as { created: number }).created).toBe(2);
    expect(job.attempts).toBe(1);
  }, 60000);
  it("marks failures with attempts and supports retry", async () => {
    const job = await enqueueJob(
      "SCRIPT_GENERATION",
      { opportunityId: "does-not-exist" },
      { organizationId: f.orgId, maxAttempts: 2, wait: true },
    );
    expect(job.status).toBe("FAILED");
    expect(job.attempts).toBe(2);
    expect(job.error).toBeTruthy();
    const retried = await retryJob(job.id);
    expect(retried.status).toBe("QUEUED");
    await new Promise((r) => setTimeout(r, 1500));
    expect((await prisma.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("FAILED");
  }, 30000);
  it("publishing tick processes due publications end to end", async () => {
    const opp = await prisma.contentOpportunity.findFirstOrThrow({ where: { brandId: f.brandId } });
    await prisma.contentOpportunity.update({ where: { id: opp.id }, data: { status: "APPROVED" } });
    const gen = await enqueueJob(
      "SCRIPT_GENERATION",
      { opportunityId: opp.id },
      { organizationId: f.orgId, wait: true },
    );
    expect(gen.status).toBe("SUCCESS");
    const { contentItemId } = gen.result as { contentItemId: string };
    const render = await enqueueJob(
      "VIDEO_RENDER",
      { contentItemId },
      { organizationId: f.orgId, wait: true },
    );
    expect(render.status).toBe("SUCCESS");
    const { scheduleContent } = await import("@growthos/core");
    await scheduleContent(f.ownerId, f.brandId, contentItemId, {
      scheduledAt: new Date(Date.now() - 1000),
      timezone: "Asia/Kolkata",
      socialAccountIds: [f.igAccountId],
    });
    const tick = await enqueueJob("PUBLISHING", {}, { wait: true });
    expect((tick.result as { processed: number }).processed).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.contentItem.findUniqueOrThrow({ where: { id: contentItemId } }),
    ).toMatchObject({ status: "PUBLISHED" });
    expect(await prisma.contentPerformanceRecord.count({ where: { contentItemId } })).toBe(1);
    const analytics = await enqueueJob("ANALYTICS_SYNC", { brandId: f.brandId }, { wait: true });
    expect((analytics.result as { synced: number }).synced).toBe(1);
    await expect(runJobAttempt(tick.id, 2)).resolves.toBeTruthy(); // completed jobs are no-ops
  }, 180000);
});

/**
 * §52. A Redis blip during enqueue used to leave a Job row that nothing would ever run: the owner
 * saw an error, her credits may already have been reserved, and when Redis came back the work was
 * still sitting there. The row is the record of what she asked for, so it must be recoverable.
 */
describe("a job stranded by an unreachable queue", () => {
  const withBullmq = async <T>(redisUrl: string, fn: () => Promise<T>): Promise<T> => {
    const priorDriver = process.env.JOB_DRIVER;
    const priorRedis = process.env.REDIS_URL;
    process.env.JOB_DRIVER = "bullmq";
    process.env.REDIS_URL = redisUrl;
    try {
      return await fn();
    } finally {
      process.env.JOB_DRIVER = priorDriver;
      process.env.REDIS_URL = priorRedis;
    }
  };

  it("fails fast rather than hanging the request that asked for the work", async () => {
    // A port nothing is listening on: the same shape as Redis being down. The point of the
    // timing assertion is that this used to retry for ever — enqueue did not fail, it hung, and
    // so did the HTTP request behind it.
    const started = Date.now();
    await withBullmq("redis://127.0.0.1:6399", async () => {
      expect(jobDriver()).toBe("bullmq");
      await expect(
        enqueueJob("TREND_SCORING", { brandId: f.brandId }, { brandId: f.brandId }),
      ).rejects.toThrow();
    });
    expect(Date.now() - started, "enqueue must give up quickly").toBeLessThan(20_000);

    // The work she asked for is still on record, and the row explains itself.
    const stranded = await prisma.job.findFirst({
      where: { brandId: f.brandId, type: "TREND_SCORING", status: "QUEUED" },
      orderBy: { createdAt: "desc" },
    });
    expect(stranded, "the job row must survive a queue outage").toBeTruthy();
    expect(stranded!.error).toMatch(/could not reach the job queue/i);
    expect(stranded!.queueJobId).toBeNull();
  });

  it("does nothing under the inline driver, where there is no queue to strand it", async () => {
    // Guard against a sweep that "fixes" jobs in an environment that never queues anything.
    const { sweepStrandedJobs } = await import("./service");
    expect(await sweepStrandedJobs(0)).toBe(0);
  });
});
