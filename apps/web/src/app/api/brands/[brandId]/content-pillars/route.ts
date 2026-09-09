import { z } from "zod";
import { authorizeBrand, listContentPillars, setContentPillarsForUser } from "@growthos/core";
import { CONTENT_PILLAR_KEYS } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/** Content pillars: the creator counterpart to the offerings catalogue. Never called services. */
export const GET = withAuth<{ brandId: string }>(async ({ user, params }) => {
  await authorizeBrand(user.id, params.brandId, "brand:read");
  return ok({ pillars: await listContentPillars(params.brandId) });
});

const putSchema = z.object({
  pillars: z
    .array(
      z.object({
        key: z.enum(CONTENT_PILLAR_KEYS).optional(),
        name: z.string().min(1).max(60),
        description: z.string().max(300).optional(),
      }),
    )
    .max(12),
});

export const PUT = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, putSchema);
  return ok({ pillars: await setContentPillarsForUser(user.id, params.brandId, body.pillars) });
});
