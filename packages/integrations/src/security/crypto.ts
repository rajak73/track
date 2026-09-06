import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
  createHash,
} from "node:crypto";

function isProductionLike(): boolean {
  const explicit = (process.env.APP_ENV ?? "").toLowerCase();
  if (explicit) return explicit === "production" || explicit === "staging";
  return process.env.NODE_ENV === "production";
}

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
