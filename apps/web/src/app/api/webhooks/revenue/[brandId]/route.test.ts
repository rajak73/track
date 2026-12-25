import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { brandWebhookSecret, signBrandWebhook } from "@growthos/integrations";
import { resetRateLimitCacheForTests } from "@growthos/jobs";
import type * as Core from "@growthos/core";
import type * as Db from "@growthos/db";

// Brand A has already sent order "1001"; the store answers only for brand A's own key.
const { findEvent, recordRevenue } = vi.hoisted(() => ({
  findEvent: vi.fn(
    async ({ where }: { where: { brandId_source_externalId: { brandId: string } } }) =>
      where.brandId_source_externalId.brandId === "brand_a" ? { id: "evt_a" } : null,
  ),
  recordRevenue: vi.fn(async (_brandId: string, _input: object) => ({
    event: { id: "rev_1", contentItemId: null },
  })),
}));

vi.mock("@/lib/session", () => ({ requireApiUser: vi.fn() }));
vi.mock("@growthos/db", async (orig) => ({
  ...(await orig<typeof Db>()),
  prisma: {
    brand: {
      findUnique: async ({ where }: { where: { id: string } }) => ({
        ...where,
        organizationId: "o",
      }),
    },
    webhookEvent: { findUnique: findEvent, create: async () => ({}) },
  },
}));
vi.mock("@growthos/core", async (orig) => ({
  ...(await orig<typeof Core>()),
  assertRealCustomerAllowed: async () => undefined,
  findLeadByContact: async () => null,
  recordRevenue,
}));

const { POST } = await import("./route");

const MASTER = "route-test-master-secret";
const BODY = JSON.stringify({ event: "order.paid", amount: 899, externalId: "1001" });

function send(brandId: string) {
  const ts = Math.floor(Date.now() / 1000);
  return POST(
    new NextRequest(`http://localhost/api/webhooks/revenue/${brandId}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-webhook-timestamp": String(ts),
        "x-webhook-signature": signBrandWebhook(brandWebhookSecret(MASTER, brandId), ts, BODY),
      },
      body: BODY,
    }),
    { params: Promise.resolve({ brandId }) },
  );
}

const savedEnv = { ...process.env };
beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimitCacheForTests();
  process.env.WEBHOOK_SHARED_SECRET = MASTER;
  process.env.REDIS_URL = "";
});
afterEach(() => {
  process.env = { ...savedEnv };
});

describe("POST /api/webhooks/revenue/[brandId]", () => {
  it("records another brand's order even when its id was already seen", async () => {
    const res = await send("brand_b");
    expect(res.status).toBe(201);
    expect(recordRevenue).toHaveBeenCalledWith(
      "brand_b",
      expect.objectContaining({ externalId: "1001" }),
    );
  });

  it("still drops a retry from the same brand", async () => {
    const res = await send("brand_a");
    expect(await res.json()).toMatchObject({ data: { duplicate: true } });
    expect(recordRevenue).not.toHaveBeenCalled();
  });
});
