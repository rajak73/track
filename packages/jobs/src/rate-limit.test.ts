import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, localRateLimitKeyCount, resetRateLimitCacheForTests } from "./rate-limit";

// These tests exercise the in-process limiter, never a developer's local Redis.
process.env.REDIS_URL = "";

afterEach(() => {
  vi.useRealTimers();
  resetRateLimitCacheForTests();
});

describe("in-process rate limit fallback", () => {
  it("allows up to the limit, then refuses until the window passes", async () => {
    vi.useFakeTimers();
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await checkRateLimit("k", 3, 1000)).allowed);
    expect(results).toEqual([true, true, true, false]);
    vi.advanceTimersByTime(1001);
    expect((await checkRateLimit("k", 3, 1000)).allowed).toBe(true);
  });

  it("sweeps expired keys instead of growing without bound", async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 10_000; i++) await checkRateLimit(`ip:${i}`, 5, 1000);
    expect(localRateLimitKeyCount()).toBe(10_000);
    vi.advanceTimersByTime(1001);
    await checkRateLimit("fresh", 5, 1000);
    expect(localRateLimitKeyCount()).toBe(1);
  });
});
