import type { Redis } from "ioredis";
import { jobDriver } from "./service";

/**
 * Distributed rate limiting (production activation §30).
 *
 * A per-process counter is meaningless the moment there is more than one web instance: three
 * instances silently allow three times the limit. When Redis is configured the counter is
 * shared; otherwise it falls back to the in-process map, which is correct for a single
 * development machine and is reported as such.
 */

interface Bucket {
  count: number;
  reset: number;
}
const local = new Map<string, Bucket>();

let redis: Redis | null = null;
let redisTried = false;

async function getRedis(): Promise<Redis | null> {
  if (redisTried) return redis;
  redisTried = true;
  if (!process.env.REDIS_URL) return null;
  try {
    const IORedis = (await import("ioredis")).default;
    redis = new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      lazyConnect: false,
    });
    // A rate limiter must never take the site down; failures degrade to the local counter.
    redis.on("error", () => {});
  } catch {
    redis = null;
  }
  return redis;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInMs: number;
  /** "redis" when the limit is shared across instances. */
  scope: "redis" | "process";
}

/** Above this many keys, expired buckets are swept so a long-lived process cannot grow forever. */
const LOCAL_SWEEP_THRESHOLD = 10_000;

function sweepExpired(now: number): void {
  for (const [key, bucket] of local) if (bucket.reset < now) local.delete(key);
}

function localCheck(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  if (local.size >= LOCAL_SWEEP_THRESHOLD) sweepExpired(now);
  const b = local.get(key);
  if (!b || b.reset < now) {
    local.set(key, { count: 1, reset: now + windowMs });
    return { allowed: true, remaining: limit - 1, resetInMs: windowMs, scope: "process" };
  }
  b.count += 1;
  return {
    allowed: b.count <= limit,
    remaining: Math.max(0, limit - b.count),
    resetInMs: b.reset - now,
    scope: "process",
  };
}

export async function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000,
): Promise<RateLimitResult> {
  const client = await getRedis();
  if (!client) return localCheck(key, limit, windowMs);
  try {
    const bucket = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
    const count = await client.incr(bucket);
    if (count === 1) await client.pexpire(bucket, windowMs);
    const ttl = await client.pttl(bucket);
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetInMs: ttl > 0 ? ttl : windowMs,
      scope: "redis",
    };
  } catch {
    // Redis unavailable: fall back rather than reject legitimate traffic.
    return localCheck(key, limit, windowMs);
  }
}

/** True when limits are actually shared across instances. */
export function rateLimitIsDistributed(): boolean {
  return Boolean(process.env.REDIS_URL) && jobDriver() === "bullmq";
}

/** Number of keys held by the in-process fallback (for tests and diagnostics). */
export function localRateLimitKeyCount(): number {
  return local.size;
}

export function resetRateLimitCacheForTests(): void {
  local.clear();
  redisTried = false;
  redis = null;
}
