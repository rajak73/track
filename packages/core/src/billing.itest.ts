import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { hmacSha256Hex } from "@growthos/integrations";
import { PLANS } from "@growthos/shared";
import { createFixture, type Fixture } from "./test-helpers";
import {
  completeMockCheckout,
  createCheckout,
  fulfilOrder,
  handleRazorpayWebhook,
  renewSubscriptions,
} from "./billing";
import { getCreditBalance } from "./credits";

let f: Fixture;
const savedEnv = { ...process.env };

beforeAll(async () => {
  f = await createFixture();
}, 180000);

afterEach(() => {
  for (const key of [
    "APP_ENV",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
  ])
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
});

describe("billing hardening", () => {
  it("fulfils an order exactly once when the same payment is delivered concurrently", async () => {
    const before = await getCreditBalance(f.orgId);
    const c = await createCheckout(f.ownerId, f.orgId, {
      kind: "CREDIT_PACK",
      itemKey: "PACK_100",
    });

    // A webhook retry racing the original delivery used to hit the unique referenceKey and 500.
    const results = await Promise.all([
      fulfilOrder(c.order.id, "pay_race_1"),
      fulfilOrder(c.order.id, "pay_race_1"),
      fulfilOrder(c.order.id, "pay_race_1"),
    ]);

    for (const r of results) expect(r.status).toBe("PAID");
    expect(await getCreditBalance(f.orgId)).toBe(before + 100);
    expect(
      await prisma.creditLedgerEntry.count({ where: { referenceKey: `order:${c.order.id}` } }),
    ).toBe(1);
  });

  it("rolls the whole fulfilment back when any step fails", async () => {
    const order = await prisma.paymentOrder.create({
      data: {
        organizationId: f.orgId,
        provider: "MOCK",
        kind: "CREDIT_PACK",
        itemKey: "PACK_DOES_NOT_EXIST",
        amountInr: 1,
      },
    });
    await expect(fulfilOrder(order.id, "pay_bad")).rejects.toThrow(/unknown credit pack/);
    // Not left marked PAID without credits.
    expect((await prisma.paymentOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(
      "CREATED",
    );
  });

  it("refuses the mock checkout in a production-like environment", async () => {
    const c = await createCheckout(f.ownerId, f.orgId, {
      kind: "CREDIT_PACK",
      itemKey: "PACK_100",
    });
    const before = await getCreditBalance(f.orgId);

    for (const env of ["production", "staging"]) {
      process.env.APP_ENV = env;
      await expect(completeMockCheckout(f.ownerId, c.order.id)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }
    expect(await getCreditBalance(f.orgId)).toBe(before);
    expect(
      (await prisma.paymentOrder.findUniqueOrThrow({ where: { id: c.order.id } })).status,
    ).toBe("CREATED");
  });

  it("refuses to open a paid checkout in production when Razorpay is not configured", async () => {
    process.env.APP_ENV = "production";
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    await expect(
      createCheckout(f.ownerId, f.orgId, { kind: "CREDIT_PACK", itemKey: "PACK_100" }),
    ).rejects.toMatchObject({ code: "BILLING_NOT_CONFIGURED", status: 503 });
    expect(await prisma.paymentOrder.count({ where: { provider: "UNCONFIGURED" } })).toBe(0);
  });

  it("answers a correctly signed but malformed webhook with a 400", async () => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_itest";
    process.env.RAZORPAY_KEY_SECRET = "itest-key-secret";
    process.env.RAZORPAY_WEBHOOK_SECRET = "itest-webhook-secret";
    const raw = "{not json";
    await expect(
      handleRazorpayWebhook(raw, hmacSha256Hex("itest-webhook-secret", raw)),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_JSON" });
  });
});

describe("renewal", () => {
  const subscription = () =>
    prisma.subscription.findUniqueOrThrow({ where: { organizationId: f.orgId } });

  // Fixtures are demo workspaces, which renewal leaves alone.
  beforeAll(() => prisma.organization.update({ where: { id: f.orgId }, data: { isDemo: false } }));

  it("drops an ended paid plan to free and grants the new period's credits once", async () => {
    await prisma.subscription.update({
      where: { organizationId: f.orgId },
      data: { plan: "BUSINESS", currentPeriodEnd: new Date(Date.now() - 60_000) },
    });
    const before = await getCreditBalance(f.orgId);
    const now = new Date();

    // Two overlapping scheduler runs.
    await Promise.all([renewSubscriptions(now), renewSubscriptions(now)]);

    const sub = await subscription();
    expect(sub).toMatchObject({ plan: "FREE", currentPeriodStart: now });
    expect(sub.currentPeriodEnd.getTime()).toBeGreaterThan(now.getTime());
    expect(await getCreditBalance(f.orgId)).toBe(before + PLANS.FREE.creditsPerMonth);
  });

  it("leaves a period that has not ended alone", async () => {
    const sub = await subscription();
    const balance = await getCreditBalance(f.orgId);

    await renewSubscriptions();

    expect(await subscription()).toEqual(sub);
    expect(await getCreditBalance(f.orgId)).toBe(balance);
  });
});
