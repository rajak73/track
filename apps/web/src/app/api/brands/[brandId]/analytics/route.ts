import { z } from "zod";
import { getBrandDashboard } from "@growthos/core";
import { ok, parseQuery, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const q = parseQuery(
    req,
    z.object({
      days: z.coerce.number().min(1).max(365).optional(),
      platform: z.enum(["INSTAGRAM", "YOUTUBE"]).optional(),
      language: z.string().optional(),
      format: z.string().optional(),
    }),
  );
  return ok(
    await getBrandDashboard(user.id, params.brandId, {
      from: new Date(Date.now() - (q.days ?? 30) * 864e5),
      platform: q.platform,
      language: q.language,
      format: q.format,
    }),
  );
});
