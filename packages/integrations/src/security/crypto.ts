import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { isProductionLike } from "@growthos/shared";

function key(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (!raw) {
    // Stored provider tokens are only as strong as this key, so a guessable fallback must
    // never reach a deployed environment.
    if (isProductionLike())
      throw new Error(
        "TOKEN_ENCRYPTION_KEY is required in staging and production: refusing to encrypt provider tokens with a derived development key.",
      );
    const authSecret = process.env.AUTH_SECRET;
    if (!authSecret)
      throw new Error(
        "Set TOKEN_ENCRYPTION_KEY (or at least AUTH_SECRET) before storing provider tokens.",
      );
    // Development-only fallback, derived from a secret that is itself validated at boot.
    return createHash("sha256").update(authSecret).digest();
  }
  const buf = Buffer.from(raw, "base64");
  return buf.length === 32 ? buf : createHash("sha256").update(raw).digest();
}

/** AES-256-GCM. Output: base64(iv | tag | ciphertext). */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptSecret(payload: string): string {
  const buf = Buffer.from(payload, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function hmacSha256Hex(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function hmacSha256Base64(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("base64");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/** Verify a generic `X-Webhook-Signature: sha256=<hex>` header. */
export function verifyWebhookSignature(
  secret: string,
  rawBody: string,
  header: string | null,
): boolean {
  if (!header) return false;
  const provided = header.replace(/^sha256=/, "");
  return safeEqual(provided, hmacSha256Hex(secret, rawBody));
}

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Per-brand webhook signing (lead and revenue webhooks).
 *
 * One global secret used to sign for every brand meant that anyone holding it (a salon's web
 * developer, a store plugin) could post leads and revenue into any other brand just by changing
 * the brand id in the URL. Each brand now has its own secret, derived from WEBHOOK_SHARED_SECRET
 * and the brand id, so no database change is needed and the operator can still recompute it
 * (`pnpm webhook:secret <brandId>`). The signature also covers a timestamp, so a captured
 * request cannot be replayed outside a short window.
 *
 *   X-Webhook-Timestamp: <unix seconds>
 *   X-Webhook-Signature: sha256=<hex HMAC-SHA256(brandSecret, `${timestamp}.${rawBody}`)>
 */
export const WEBHOOK_REPLAY_WINDOW_SECONDS = 300;

export function brandWebhookSecret(masterSecret: string, brandId: string): string {
  return hmacSha256Hex(masterSecret, `growthos:webhook:brand:${brandId}`);
}

export function signBrandWebhook(brandSecret: string, timestamp: number, rawBody: string): string {
  return `sha256=${hmacSha256Hex(brandSecret, `${timestamp}.${rawBody}`)}`;
}

/**
 * The old scheme (global secret over the bare body, no timestamp) stays accepted in development
 * and test so local tooling keeps working. In staging and production it is refused unless
 * WEBHOOK_ALLOW_LEGACY_SIGNATURE=true is set as a temporary bridge while integrations move over.
 */
export function legacyWebhookSignaturesAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = (env.WEBHOOK_ALLOW_LEGACY_SIGNATURE ?? "").trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return !isProductionLike(env);
}

export type BrandWebhookVerdict =
  | { ok: true; scheme: "brand" | "legacy" }
  | {
      ok: false;
      reason: "missing_signature" | "bad_signature" | "stale_timestamp" | "legacy_refused";
    };

export function verifyBrandWebhook(input: {
  masterSecret: string;
  brandId: string;
  rawBody: string;
  signature: string | null;
  timestamp: string | null;
  allowLegacy: boolean;
  nowMs?: number;
}): BrandWebhookVerdict {
  if (!input.signature) return { ok: false, reason: "missing_signature" };
  if (input.timestamp === null) {
    if (!input.allowLegacy) return { ok: false, reason: "legacy_refused" };
    return verifyWebhookSignature(input.masterSecret, input.rawBody, input.signature)
      ? { ok: true, scheme: "legacy" }
      : { ok: false, reason: "bad_signature" };
  }
  const ts = Number(input.timestamp);
  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1000);
  if (!/^\d{1,12}$/.test(input.timestamp.trim()) || !Number.isSafeInteger(ts))
    return { ok: false, reason: "stale_timestamp" };
  if (Math.abs(nowSeconds - ts) > WEBHOOK_REPLAY_WINDOW_SECONDS)
    return { ok: false, reason: "stale_timestamp" };
  const expected = signBrandWebhook(
    brandWebhookSecret(input.masterSecret, input.brandId),
    ts,
    input.rawBody,
  );
  const provided = input.signature.startsWith("sha256=")
    ? input.signature
    : `sha256=${input.signature}`;
  return safeEqual(provided, expected)
    ? { ok: true, scheme: "brand" }
    : { ok: false, reason: "bad_signature" };
}
