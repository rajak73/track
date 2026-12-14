import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { brandWebhookSecret, signBrandWebhook, hmacSha256Hex } from "@growthos/integrations";
import { resetRateLimitCacheForTests } from "@growthos/jobs";
import type * as Db from "@growthos/db";

const findBrand = vi.fn();
// lib/api pulls in the session (and next-auth) for withAuth; this public route never uses it.
vi.mock("@/lib/session", () => ({ requireApiUser: vi.fn() }));
vi.mock("@growthos/db", async (orig) => ({
  ...(await orig<typeof Db>()),
  prisma: { brand: { findUnique: (...a: unknown[]) => findBrand(...a) } },
}));

const { POST } = await import("./route");

const MASTER = "route-test-master-secret";
const BODY = JSON.stringify({ name: "Priya", phone: "9876543210" });

function send(brandId: string, body: string, headers: Record<string, string>) {
  return POST(
    new NextRequest(`http://localhost/api/webhooks/leads/${brandId}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    }),
    { params: Promise.resolve({ brandId }) },
  );
}

function signedFor(brandId: string, body = BODY) {
  const ts = Math.floor(Date.now() / 1000);
  return {
    "x-webhook-timestamp": String(ts),
    "x-webhook-signature": signBrandWebhook(brandWebhookSecret(MASTER, brandId), ts, body),
  };
}

const savedEnv = { ...process.env };
beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimitCacheForTests();
  process.env.WEBHOOK_SHARED_SECRET = MASTER;
  process.env.REDIS_URL = "";
  // Unknown brand: a 404 proves the request got past signature and JSON checks.
  findBrand.mockResolvedValue(null);
});
afterEach(() => {
  process.env = { ...savedEnv };
});

describe("POST /api/webhooks/leads/[brandId]", () => {
  it("accepts the brand's own signature", async () => {
    const res = await send("brand_a", BODY, signedFor("brand_a"));
    expect(res.status).toBe(404);
  });

  it("refuses a request signed for a different brand", async () => {
    const res = await send("brand_b", BODY, signedFor("brand_a"));
    expect(res.status).toBe(401);
    expect(findBrand).not.toHaveBeenCalled();
  });

  it("answers malformed JSON with 400, not 500", async () => {
    const raw = "{not json";
    const res = await send("brand_a", raw, signedFor("brand_a", raw));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "INVALID_JSON" } });
  });

  it("refuses the legacy global signature in production", async () => {
    process.env.APP_ENV = "production";
    const res = await send("brand_a", BODY, {
      "x-webhook-signature": `sha256=${hmacSha256Hex(MASTER, BODY)}`,
    });
    expect(res.status).toBe(401);
  });

  it("refuses everything when no master secret is configured", async () => {
    delete process.env.WEBHOOK_SHARED_SECRET;
    const res = await send("brand_a", BODY, signedFor("brand_a"));
    expect(res.status).toBe(401);
  });
});
