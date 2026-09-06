import { getRevenueAttribution, recordRevenueForUser } from "@growthos/core";
import { createRevenueSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ user, params }) =>
  ok(await getRevenueAttribution(user.id, params.brandId)),
);

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, createRevenueSchema);
  const r = await recordRevenueForUser(user.id, params.brandId, {
    ...body,
    occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
  });
  return ok(
    { id: r.event.id, contentItemId: r.event.contentItemId, duplicate: r.duplicate },
    { status: r.duplicate ? 200 : 201 },
  );
});
