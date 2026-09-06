import { z } from "zod";
import { authorizeBrand } from "@growthos/core";
import { enqueueJob } from "@growthos/jobs";
import { ok, parseBody, withAuth } from "@/lib/api";

const schema = z.object({
  sources: z
    .array(
      z.object({
        type: z.enum([
          "WEBSITE",
          "INSTAGRAM",
          "MANUAL",
          "SHOPIFY",
          "WOOCOMMERCE",
          "GOOGLE_BUSINESS_PROFILE",
          "WHATSAPP_CATALOG",
          "PDF",
        ]),
        ref: z.string().min(1).max(5000),
      }),
    )
    .max(8),
});

export const POST = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "brand:update");
  const body = await parseBody(req, schema);
  const job = await enqueueJob(
    "BRAND_EXTRACTION",
    { brandId: params.brandId, sources: body.sources },
    { organizationId: ctx.organizationId, brandId: params.brandId },
  );
  return ok({ id: job.id }, { status: 202 });
});
