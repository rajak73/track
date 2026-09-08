import { z } from "zod";
import { authorizeBrand, countOpenProposed, generateOpportunities } from "@growthos/core";
import { OPPORTUNITY_LIMITS } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "opportunity:read");
  const body = await parseBody(
    req,
    z.object({ limit: z.number().int().min(1).max(12).optional(), trendId: z.string().optional() }),
  );
  if (body.trendId) {
    // Targeted creation is fast: run synchronously and mirror it as a completed job for visibility.
    const created = await generateOpportunities(params.brandId, {
      limit: body.limit ?? 1,
      trendIds: [body.trendId],
    });
    const job = await enqueueJob(
      "TREND_SCORING",
      { brandId: params.brandId },
      { organizationId: ctx.organizationId, brandId: params.brandId },
    );
    // Creating nothing is a normal outcome — the queue is full, or this trend does not fit the
    // brand well enough to build an idea from. The screen used to celebrate either as a success
    // and send her to a Blitz queue with nothing new in it (§30), so the reason travels with it.
    let reason: "AT_LIMIT" | "NO_FIT" | null = null;
    if (created.length === 0) {
      const open = await countOpenProposed(params.brandId);
      reason = open >= OPPORTUNITY_LIMITS.maxOpenProposed ? "AT_LIMIT" : "NO_FIT";
    }
    return ok(
      { id: job.id, created: created.length, ids: created.map((c) => c.id), reason },
      { status: 202 },
    );
  }
  const job = await enqueueJob(
    "CONTENT_RECOMMENDATION",
    { brandId: params.brandId, limit: body.limit },
    { organizationId: ctx.organizationId, brandId: params.brandId },
  );
  return ok({ id: job.id }, { status: 202 });
});
