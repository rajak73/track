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
