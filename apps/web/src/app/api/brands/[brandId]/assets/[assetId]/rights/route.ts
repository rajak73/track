import { z } from "zod";
import { setAssetRights } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

/** Before/after asset rights confirmation (BRD §18). */
export const PATCH = withAuth<{ brandId: string; assetId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(
      req,
      z.object({
        containsIdentifiablePerson: z.boolean().optional(),
        customerConsentConfirmed: z.boolean().optional(),
        commercialUseConfirmed: z.boolean().optional(),
        aiEditAllowed: z.boolean().optional(),
        consentNote: z.string().max(500).optional(),
      }),
    );
    const a = await setAssetRights(user.id, params.brandId, params.assetId, body);
    return ok({
      id: a.id,
      customerConsentConfirmed: a.customerConsentConfirmed,
      commercialUseConfirmed: a.commercialUseConfirmed,
    });
  },
);
