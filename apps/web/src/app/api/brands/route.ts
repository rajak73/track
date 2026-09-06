import { z } from "zod";
import { createBrand, listBrandsForUser } from "@growthos/core";
import { BUSINESS_VERTICALS, createBrandSchema } from "@growthos/shared";
import { enqueueJob } from "@growthos/jobs";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth(async ({ user }) => ok(await listBrandsForUser(user.id)));

export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(
    req,
    createBrandSchema.extend({
      organizationId: z.string().min(1),
      vertical: z.enum(BUSINESS_VERTICALS).optional(),
    }),
  );
  const brand = await createBrand({
    userId: user.id,
    organizationId: body.organizationId,
    workspaceId: body.workspaceId,
    name: body.name,
    industry: body.industry,
    vertical: body.vertical,
    website: body.website || undefined,
    instagramHandle: body.instagramHandle,
    description: body.description,
    city: body.city,
    primaryLanguage: body.primaryLanguage,
  });
  await enqueueJob(
    "TREND_SCORING",
    { brandId: brand.id },
    { organizationId: body.organizationId, brandId: brand.id },
  );
  return ok({ id: brand.id, name: brand.name, slug: brand.slug }, { status: 201 });
});
