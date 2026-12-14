import type { NextRequest } from "next/server";
import { legacyWebhookSignaturesAllowed, verifyBrandWebhook } from "@growthos/integrations";
import { createLogger, UnauthorizedError } from "@growthos/shared";

const log = createLogger("web");

/**
 * Verifies a lead/revenue webhook for the brand named in its URL. Throws 401 unless the request
 * is signed with that brand's own secret inside the replay window (or with the legacy global
 * signature where that is still allowed — see `legacyWebhookSignaturesAllowed`).
 */
export function assertBrandWebhook(req: NextRequest, rawBody: string, brandId: string): void {
  const masterSecret = process.env.WEBHOOK_SHARED_SECRET;
  if (!masterSecret) throw new UnauthorizedError("Invalid webhook signature");
  const verdict = verifyBrandWebhook({
    masterSecret,
    brandId,
    rawBody,
    signature: req.headers.get("x-webhook-signature"),
    timestamp: req.headers.get("x-webhook-timestamp"),
    allowLegacy: legacyWebhookSignaturesAllowed(),
  });
  if (!verdict.ok) {
    log.warn("webhook_rejected", { brandId, reason: verdict.reason, path: req.nextUrl.pathname });
    throw new UnauthorizedError("Invalid webhook signature");
  }
  if (verdict.scheme === "legacy")
    log.warn("webhook_legacy_signature", { brandId, path: req.nextUrl.pathname });
}
