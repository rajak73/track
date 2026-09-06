import { z } from "zod";
import { updateLeadStatus, anonymizeLead, deleteLeadCompletely } from "@growthos/core";
import { leadStatusSchema } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

export const PATCH = withAuth<{ brandId: string; leadId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, leadStatusSchema);
    return ok(await updateLeadStatus(user.id, params.brandId, params.leadId, body.status));
  },
);

/**
 * Data-principal erasure (production activation §46).
 *
 * Anonymization is the default: it removes the person while keeping the booking and its
 * revenue, so historical totals do not silently change. A full delete is available but must
 * acknowledge that consequence.
 */
export const DELETE = withAuth<{ brandId: string; leadId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(
      req,
      z.object({
        mode: z.enum(["ANONYMIZE", "DELETE"]).default("ANONYMIZE"),
        reason: z.string().min(3).max(500),
        acknowledgeRevenueChange: z.boolean().default(false),
      }),
    );
    if (body.mode === "DELETE")
      return ok(
        await deleteLeadCompletely(user.id, params.brandId, params.leadId, {
          reason: body.reason,
          acknowledgeRevenueChange: body.acknowledgeRevenueChange,
        }),
      );
    return ok(await anonymizeLead(user.id, params.brandId, params.leadId, body.reason));
  },
);
