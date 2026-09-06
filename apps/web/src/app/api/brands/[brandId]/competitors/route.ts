import { addCompetitor, getCompetitorIntelligence } from "@growthos/core";
import { createCompetitorSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ user, params }) =>
  ok(await getCompetitorIntelligence(user.id, params.brandId)),
);

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, createCompetitorSchema);
  const c = await addCompetitor(user.id, params.brandId, {
    name: body.name,
    platform: body.platform,
    handle: body.handle,
    url: body.url || undefined,
  });
  return ok(c, { status: 201 });
});
