import { checkRateLimit } from "@growthos/jobs";
import { clientIpFromHeaders, type HeaderSource } from "@growthos/shared";

/**
 * Credential endpoints are the ones worth brute-forcing, so they are limited per client and per
 * account (§30). The limit is shared across instances when Redis is configured.
 */
export const AUTH_RATE_LIMIT = { perIp: 20, perAccount: 10, windowMs: 10 * 60_000 } as const;

export async function authAttemptAllowed(
  action: "login" | "signup" | "reset",
  identifier: string,
  headers: HeaderSource,
): Promise<boolean> {
  const ip = clientIpFromHeaders(headers);
  const { perIp, perAccount, windowMs } = AUTH_RATE_LIMIT;
  const [byIp, byAccount] = await Promise.all([
    checkRateLimit(`auth:${action}:ip:${ip}`, perIp, windowMs),
    checkRateLimit(`auth:${action}:id:${identifier.trim().toLowerCase()}`, perAccount, windowMs),
  ]);
  return byIp.allowed && byAccount.allowed;
}
