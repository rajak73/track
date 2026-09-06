import { authorizeBrand } from "@growthos/core";
import { localizeSchema } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { ok, parseBody, withAuth } from "@/lib/api";

export const POST = withAuth<{ brandId: string; contentId: string }>(
  async ({ req, user, params }) => {
    const ctx = await authorizeBrand(user.id, params.brandId, "content:update");
    const body = await parseBody(req, localizeSchema);
    const job = await enqueueJob(
      "LOCALIZATION",
      {
        contentItemId: params.contentId,
        brandId: params.brandId,
        userId: user.id,
        language: body.language,
        region: body.region,
        audience: body.audience,
      },
      { organizationId: ctx.organizationId, brandId: params.brandId },
    );
    return ok({ id: job.id }, { status: 202 });
  },
);
