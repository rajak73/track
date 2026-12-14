/**
 * Client IP for rate limiting and audit logs.
 *
 * `X-Forwarded-For` is a list that every proxy appends to, so its *first* entry is whatever the
 * client chose to send and must never be trusted: taking it lets anyone pick a fresh IP per
 * request and walk straight past every per-IP limit. The entry worth trusting is the one written
 * by the outermost proxy we control, counted from the right.
 *
 * `TRUSTED_PROXY_COUNT` is the number of proxies in front of the app (default 1: one load
 * balancer or platform edge such as Vercel, Render, Fly or a single nginx). Raise it when there
 * is more than one, e.g. Cloudflare in front of a load balancer is 2. The app is expected to run
 * behind at least one proxy; exposed directly, every forwarding header is client-controlled.
 */
export type HeaderSource = { get(name: string): string | null };

export const UNKNOWN_CLIENT_IP = "unknown";

export function trustedProxyCount(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.TRUSTED_PROXY_COUNT;
  if (raw === undefined || raw.trim() === "") return 1;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 1;
}

export function clientIpFromHeaders(
  headers: HeaderSource,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const hops = trustedProxyCount(env);
  const forwarded = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (forwarded.length > 0) {
    // With N trusted proxies the client address is the N-th entry from the right. If the list is
    // shorter than that, the request did not come through all of them; the leftmost entry is
    // then the best we have, and it was still written by one of our proxies.
    const index = Math.max(0, forwarded.length - hops);
    return forwarded[index] ?? UNKNOWN_CLIENT_IP;
  }
  return headers.get("x-real-ip")?.trim() || UNKNOWN_CLIENT_IP;
}
