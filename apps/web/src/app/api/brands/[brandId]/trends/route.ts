import { z } from "zod";
import { listTrendsForBrand } from "@growthos/core";
import { TREND_STATUSES } from "@growthos/shared";
import { ok, parseQuery, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const q = parseQuery(
    req,
    z.object({
      status: z.enum(TREND_STATUSES).optional(),
      platform: z.enum(["INSTAGRAM", "YOUTUBE"]).optional(),
      language: z.string().optional(),
      q: z.string().optional(),
      sort: z.enum(["score", "fit", "velocity", "fresh"]).optional(),
      limit: z.coerce.number().min(1).max(200).optional(),
    }),
  );
  return ok(
    await listTrendsForBrand(user.id, params.brandId, {
      status: q.status,
      platform: q.platform,
      language: q.language,
      search: q.q,
      sort: q.sort,
      limit: q.limit,
    }),
  );
});
