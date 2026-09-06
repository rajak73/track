import { submitTrendUrl } from "@growthos/core";
import { submitTrendUrlSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, submitTrendUrlSchema);
  const trend = await submitTrendUrl(user.id, params.brandId, body.url, body.note);
  return ok(
    { id: trend.id, title: trend.title, overallTrendScore: trend.overallTrendScore },
    { status: 201 },
  );
});
