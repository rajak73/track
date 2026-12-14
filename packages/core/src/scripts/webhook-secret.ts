/**
 * Prints the webhook signing secret for one brand (`pnpm webhook:secret <brandId>`).
 *
 * Lead and revenue webhooks are signed per brand. The secret is derived from
 * WEBHOOK_SHARED_SECRET and the brand id, so it is not stored anywhere: an operator recomputes it
 * here and hands it to whoever configures that brand's store or booking software. Rotating
 * WEBHOOK_SHARED_SECRET rotates every brand's secret at once.
 */
import { config } from "dotenv";
import path from "node:path";
import { brandWebhookSecret, WEBHOOK_REPLAY_WINDOW_SECONDS } from "@growthos/integrations";

config({ path: path.resolve(process.cwd(), ".env") });

const brandId = process.argv[2];
const master = process.env.WEBHOOK_SHARED_SECRET;
if (!brandId) {
  console.error("Usage: pnpm webhook:secret <brandId>");
  process.exit(1);
}
if (!master) {
  console.error("WEBHOOK_SHARED_SECRET is not set.");
  process.exit(1);
}
console.log(brandWebhookSecret(master, brandId));
console.error(
  [
    "",
    "Sign each request with this secret:",
    "  X-Webhook-Timestamp: <unix seconds>",
    "  X-Webhook-Signature: sha256=<hex HMAC-SHA256(secret, `${timestamp}.${rawBody}`)>",
    `Requests more than ${WEBHOOK_REPLAY_WINDOW_SECONDS}s from the server's clock are refused.`,
  ].join("\n"),
);
