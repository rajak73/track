import { getSalonProfile, getSalonReadiness, updateSalonProfile } from "@growthos/core";
import { salonProfileSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ user, params }) =>
  ok({
    profile: await getSalonProfile(user.id, params.brandId),
    readiness: await getSalonReadiness(user.id, params.brandId),
  }),
);

export const PATCH = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, salonProfileSchema.partial());
  return ok(await updateSalonProfile(user.id, params.brandId, body));
});
