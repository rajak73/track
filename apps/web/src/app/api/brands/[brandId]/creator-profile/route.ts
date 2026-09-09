import { z } from "zod";
import { authorizeBrand, getCreatorProfile, updateCreatorProfileForUser } from "@growthos/core";
import {
  CREATOR_GOALS,
  CREATOR_NICHES,
  CREATOR_PLATFORMS,
  POSTING_FREQUENCIES,
} from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/** The creator's own answer to "what is this account, and who is it for". */
export const GET = withAuth<{ brandId: string }>(async ({ user, params }) => {
  await authorizeBrand(user.id, params.brandId, "brand:read");
  return ok({ profile: await getCreatorProfile(params.brandId) });
});

// Every field optional: a form that renders one section must be able to save that section
// without blanking the ones it did not render.
const patchSchema = z.object({
  displayName: z.string().max(120).optional(),
  handle: z.string().max(40).optional(),
  niche: z.enum(CREATOR_NICHES).optional(),
  subNiche: z.string().max(200).optional(),
  primaryPlatform: z.enum(CREATOR_PLATFORMS).optional(),
  secondaryPlatforms: z.array(z.enum(CREATOR_PLATFORMS)).optional(),
  audienceDescription: z.string().max(600).optional(),
  goals: z.array(z.enum(CREATOR_GOALS)).optional(),
  postingFrequency: z.enum(POSTING_FREQUENCIES).optional(),
  preferredCta: z.string().max(40).optional(),
  contentStyle: z.string().max(600).optional(),
});

export const PATCH = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, patchSchema);
  return ok({ profile: await updateCreatorProfileForUser(user.id, params.brandId, body) });
});
