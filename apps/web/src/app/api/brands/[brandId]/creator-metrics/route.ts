import { z } from "zod";
import { listCreatorResultsForUser, recordManualMetrics } from "@growthos/core";
import { manualMetricsSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/**
 * Results a creator read off their own app.
 *
 * Stored with provenance USER_SUPPLIED, never as something a platform reported — that
 * distinction is the entire reason this route can exist while Instagram and YouTube are not
 * connected.
 */
export const GET = withAuth<{ brandId: string }>(async ({ user, params }) =>
  ok({ results: await listCreatorResultsForUser(user.id, params.brandId) }),
);

const postSchema = z.object({ publicationId: z.string().min(1) }).and(manualMetricsSchema);

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, postSchema);
  const { publicationId, ...metrics } = body;
  return ok(await recordManualMetrics(user.id, params.brandId, publicationId, metrics));
});
