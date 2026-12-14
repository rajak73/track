import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitCacheForTests } from "@growthos/jobs";
import { AUTH_RATE_LIMIT } from "./auth-rate-limit";

const authenticateWithPassword = vi.fn();
let demoMode = false;

// next-auth's ESM entry imports "next/server" without an extension, which plain Node (vitest)
// cannot resolve outside a Next build. Only the error class is needed here.
vi.mock("next-auth", () => ({
  CredentialsSignin: class CredentialsSignin extends Error {
    code = "credentials";
  },
}));

vi.mock("@growthos/core", () => ({
  authenticateWithPassword: (...a: unknown[]) => authenticateWithPassword(...a),
  acceptPendingInvitations: vi.fn(async () => []),
  isDemoMode: () => demoMode,
  passwordFingerprint: (h: string | null) => `fp:${h}`,
}));

const { authorizeCredentials, TooManyLoginAttempts } = await import("./credentials");

/** A request as it reaches /api/auth/callback/credentials through one trusted proxy. */
function req(clientIp: string, spoofedPrefix?: string) {
  const xff = spoofedPrefix ? `${spoofedPrefix}, ${clientIp}` : clientIp;
  return new Request("http://localhost/api/auth/callback/credentials", {
    method: "POST",
    headers: { "x-forwarded-for": xff },
  });
}

// These tests exercise the in-process limiter, never a developer's local Redis.
process.env.REDIS_URL = "";

beforeEach(() => {
  resetRateLimitCacheForTests();
  authenticateWithPassword.mockReset();
  authenticateWithPassword.mockRejectedValue(new Error("Invalid email or password"));
  demoMode = false;
});

describe("Credentials provider authorize()", () => {
  it("signs in with the right password and stamps the password marker", async () => {
    authenticateWithPassword.mockResolvedValue({
      id: "u1",
      email: "a@b.in",
      name: "A",
      image: null,
      isSuperAdmin: false,
      passwordHash: "hash-1",
    });
    const user = await authorizeCredentials(
      { email: "a@b.in", password: "password123" },
      req("203.0.113.1"),
    );
    expect(user).toMatchObject({ id: "u1", pwf: "fp:hash-1" });
  });

  it("rate limits guesses against one account when called directly", async () => {
    const creds = { email: "victim@b.in", password: "wrong-password" };
    for (let i = 0; i < AUTH_RATE_LIMIT.perAccount; i++)
      expect(await authorizeCredentials(creds, req(`198.51.100.${i}`))).toBeNull();
    await expect(authorizeCredentials(creds, req("198.51.100.250"))).rejects.toBeInstanceOf(
      TooManyLoginAttempts,
    );
    expect(authenticateWithPassword).toHaveBeenCalledTimes(AUTH_RATE_LIMIT.perAccount);
  });

  it("rate limits one client across accounts, however it spoofs X-Forwarded-For", async () => {
    for (let i = 0; i < AUTH_RATE_LIMIT.perIp; i++)
      await authorizeCredentials(
        { email: `user${i}@b.in`, password: "wrong-password" },
        req("203.0.113.7", `10.0.0.${i}`),
      );
    await expect(
      authorizeCredentials(
        { email: "fresh@b.in", password: "wrong-password" },
        req("203.0.113.7", "1.2.3.4"),
      ),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("does not limit the public demo account in demo mode", async () => {
    demoMode = true;
    const creds = { email: "demo@growthos.in", password: "wrong-password" };
    for (let i = 0; i < AUTH_RATE_LIMIT.perAccount + 5; i++)
      expect(await authorizeCredentials(creds, req("203.0.113.9"))).toBeNull();
  });

  it("rejects malformed credentials without counting them", async () => {
    expect(await authorizeCredentials({ email: "nope" }, req("203.0.113.1"))).toBeNull();
    expect(authenticateWithPassword).not.toHaveBeenCalled();
  });
});
