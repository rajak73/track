import { z } from "zod";
import { prisma } from "@growthos/db";
import { authorizeBrand, toInput, updateBrandBrain } from "@growthos/core";
import { brandBrainSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const GET = withAuth<{ brandId: string }>(async ({ user, params }) => {
  const ctx = await authorizeBrand(user.id, params.brandId, "brand:read");
  return ok(
    ctx.brand.brain
      ? {
          ...toInput(ctx.brand.brain),
          completeness: ctx.brand.brain.completeness,
          aiSuggestedFields: ctx.brand.brain.aiSuggestedFields,
        }
      : null,
  );
});

export const PATCH = withAuth<{ brandId: string }>(async ({ req, user, params }) => {
  const { aiDisclosureEnabled, confirmFields, ...patch } = await parseBody(
    req,
    brandBrainSchema.partial().extend({
      aiDisclosureEnabled: z.boolean().optional(),
      // Which AI-suggested answers she actually stands behind (§22).
      confirmFields: z.array(z.string()).optional(),
    }),
  );
  const brain = await updateBrandBrain(user.id, params.brandId, patch, { confirmFields });
  if (typeof aiDisclosureEnabled === "boolean")
    await prisma.brandBrain.update({
      where: { brandId: params.brandId },
      data: { aiDisclosureEnabled },
    });
  return ok({ completeness: brain.completeness, aiSuggestedFields: brain.aiSuggestedFields });
});
