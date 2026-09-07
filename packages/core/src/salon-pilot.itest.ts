import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { PLANS, PREMIUM_SECONDS_POLICY } from "@growthos/shared";
import { createFixture, type Fixture } from "./test-helpers";
import {
  getSalonProfile,
  getSalonReadiness,
  updateSalonProfile,
  averageTicketValue,
} from "./salon-profile";
import { getPremiumBudget, assertPremiumSeconds, grantCredits } from "./credits";
import { resolveWhatsappClick, recordSalonBooking } from "./whatsapp-attribution";
import { createTrackingLinkInternal } from "./attribution";
import { generateOpportunities } from "./opportunities";
import { changePlanDirect } from "./billing";
import { ingestTrends } from "./trends/service";

let f: Fixture;
beforeAll(async () => {
  f = await createFixture({ withTrends: true });
  await changePlanDirect(f.orgId, "BUSINESS");
  await grantCredits({
    organizationId: f.orgId,
    credits: 800,
    reason: "ADJUSTMENT",
    description: "test",
  });
}, 180000);

describe("BR-003: salon profile", () => {
  it("stores a service menu with prices and derives the price range", async () => {
    const { profile } = await updateSalonProfile(f.ownerId, f.brandId, {
      services: [
        {
          name: "Keratin smoothening",
          category: "HAIR_TREATMENT",
          priceMin: 3500,
          priceMax: 8000,
          popular: true,
        },
        { name: "Haircut (women)", category: "HAIR", priceMin: 600, priceMax: 1500, popular: true },
        {
          name: "Bridal package",
          category: "BRIDAL",
          priceMin: 12000,
          priceMax: 35000,
          popular: false,
        },
      ],
      bookingWhatsapp: "98765 43210",
      assetInventory: { beforeAfter: 4, interior: 2, team: 1, testimonials: 2, serviceFootage: 1 },
    });
    expect(profile.services).toHaveLength(3);
    expect(profile.bookingWhatsapp).toBe("98765 43210");
    const brain = await prisma.brandBrain.findUniqueOrThrow({ where: { brandId: f.brandId } });
    expect(brain.priceRange).toBe("₹600 – ₹35,000");
    expect(brain.whatsappLink).toBe("https://wa.me/919876543210");
    expect(averageTicketValue(profile.services)).toBeGreaterThan(1000);
  });

  it("rejects an invalid WhatsApp number", async () => {
    await expect(
      updateSalonProfile(f.ownerId, f.brandId, { bookingWhatsapp: "123" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("reports pilot readiness with actionable items", async () => {
    const r = await getSalonReadiness(f.ownerId, f.brandId);
    expect(r.items.find((i) => i.key === "services")!.done).toBe(true);
    expect(r.items.find((i) => i.key === "whatsapp")!.done).toBe(true);
    expect(r.score).toBeGreaterThan(0);
    for (const item of r.items) expect(item.hint.length).toBeGreaterThan(10);
  });

  it("enforces tenant isolation on the salon profile", async () => {
    await expect(getSalonProfile(f.outsiderId, f.brandId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      updateSalonProfile(f.viewerId, f.brandId, { bookingWhatsapp: "9876543210" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("RULE-03: premium seconds are budgeted per period", () => {
  it("reports the plan budget and blocks renders beyond it", async () => {
    const budget = await getPremiumBudget(f.orgId);
    expect(budget.planKey).toBe("BUSINESS");
    expect(budget.planSeconds).toBe(PLANS.BUSINESS.premiumSecondsPerMonth);
    expect(budget.remainingSeconds).toBe(
      budget.planSeconds + budget.purchasedSeconds - budget.usedSeconds,
    );
    await expect(assertPremiumSeconds(f.orgId, budget.remainingSeconds + 1)).rejects.toMatchObject({
      code: "PREMIUM_SECONDS_EXHAUSTED",
    });
    await expect(assertPremiumSeconds(f.orgId, 3)).resolves.toBeTruthy();
  });

  it("counts premium seconds consumed by finalised versions", async () => {
    const before = await getPremiumBudget(f.orgId);
    const item = await prisma.contentItem.create({
      data: {
        brandId: f.brandId,
        title: "premium test",
        format: "TEMPLATE_REEL",
        attributionCode: "premtest1",
      },
    });
    await prisma.contentVersion.create({
      data: { contentItemId: item.id, version: 1, stage: "FINAL", premiumSeconds: 5 },
    });
    const after = await getPremiumBudget(f.orgId);
    expect(after.usedSeconds).toBe(before.usedSeconds + 5);
    expect(after.remainingSeconds).toBe(before.remainingSeconds - 5);
  });
});

describe("BR-011: opportunities carry a hybrid reel plan", () => {
  it("plans a 30s reel with a bounded premium envelope", async () => {
    await ingestTrends({ organizationId: f.orgId });
    const opps = await generateOpportunities(f.brandId, { limit: 4 });
    expect(opps.length).toBeGreaterThan(0);
    for (const o of opps) {
      const bd = o.scoreBreakdown as {
        reelPlan?: {
          premiumSeconds: number;
          totalDurationSec: number;
          segments: { role: string; source: string }[];
        } | null;
        premiumSeconds?: number;
      };
      if (!bd.reelPlan) continue; // static formats have no reel plan
      expect(bd.reelPlan.totalDurationSec).toBe(30);
      expect(bd.reelPlan.premiumSeconds).toBeLessThanOrEqual(PREMIUM_SECONDS_POLICY.hardCapPerReel);
      expect(bd.reelPlan.segments.length).toBe(6);
      // The CTA segment must always be a deterministic template — never premium footage.
      const cta = bd.reelPlan.segments.find((s) => s.role === "CTA")!;
      expect(["TEMPLATE", "TEXT_CARD"]).toContain(cta.source);
    }
  }, 120000);
});

describe("BR-017: WhatsApp attribution persists before redirect", () => {
  let code: string;
  let contentItemId: string;

  it("records the click and builds a wa.me link with a booking reference", async () => {
    const item = await prisma.contentItem.create({
      data: {
        brandId: f.brandId,
        title: "Keratin reel",
        format: "TEMPLATE_REEL",
        attributionCode: "waclick1",
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
    });
    contentItemId = item.id;
    const link = await createTrackingLinkInternal(f.brandId, {
      kind: "WHATSAPP",
      destinationUrl: "919876543210",
      contentItemId: item.id,
    });
    code = link.code;
    const result = await resolveWhatsappClick(code, { userAgent: "test", ip: "1.2.3.4" });
    expect(result).not.toBeNull();
    expect(result!.destination).toContain("wa.me/919876543210");
    // BRD §12: the prefill carries a short human-quotable reference the customer can send
    // and staff can search — never a database id.
    expect(result!.destination).toContain("Ref%3A%20GOS-");
    expect(result!.reference).toMatch(/^GOS-[ACDEFGHJKMNPQRTUVWXY34679]{4}$/);
    expect(result!.contentItemId).toBe(item.id);
    // The touch must exist in the database already — not queued for later.
    const clicks = await prisma.clickEvent.count({ where: { trackingLink: { code } } });
    expect(clicks).toBe(1);
    const stored = await prisma.trackingLink.findUniqueOrThrow({ where: { code } });
    expect(stored.clicks).toBe(1);
    expect(await resolveWhatsappClick("no-such-code", {})).toBeNull();
  });

  it("records an offline booking against the tracked click with audit metadata", async () => {
    const click = await resolveWhatsappClick(code, {});
    const r = await recordSalonBooking(f.ownerId, f.brandId, {
      customerName: "Anjali",
      phone: "9812345678",
      trackingCode: code,
      visitorId: click!.visitorId,
      serviceName: "Keratin smoothening",
      amount: 5500,
      paymentCollected: true,
    });
    expect(r.attributedContentId).toBe(contentItemId);
    expect(r.revenue).not.toBeNull();
    expect(Number(r.revenue!.amount)).toBe(5500);
    expect(r.conversion.recordedById).toBe(f.ownerId);
    expect(r.conversion.sourceClass).toBe("USER_SUPPLIED");
    expect(r.revenue!.sourceClass).toBe("USER_SUPPLIED");
    expect(r.revenue!.verificationStatus).toBe("UNVERIFIED");
    expect(r.lead.sourceClass).toBe("USER_SUPPLIED");
  });

  it("records a booking without revenue when payment is not yet collected", async () => {
    const click = await resolveWhatsappClick(code, {});
    const r = await recordSalonBooking(f.ownerId, f.brandId, {
      customerName: "Meera",
      phone: "9812345679",
      visitorId: click!.visitorId,
      serviceName: "Hydra facial",
      amount: 2500,
      paymentCollected: false,
    });
    expect(r.revenue).toBeNull();
    expect(r.conversion.value).toBe(2500);
    expect(r.lead.status).toBe("CONVERTED");
  });
});

describe("RULE-03: derived versions keep their premium budget", () => {
  it("carries the reel plan onto edited, regenerated and localized versions", async () => {
    // A version created by editing must not silently reset premiumSeconds to 0, otherwise
    // premium footage could be rendered without ever being charged against the allowance.
    const item = await prisma.contentItem.create({
      data: {
        brandId: f.brandId,
        title: "carry test",
        format: "TEMPLATE_REEL",
        attributionCode: "carrytest",
      },
    });
    const v1 = await prisma.contentVersion.create({
      data: {
        contentItemId: item.id,
        version: 1,
        stage: "PREVIEW",
        premiumSeconds: 5,
        estimatedCredits: 28,
        reelPlan: { premiumSeconds: 5, totalDurationSec: 30, segments: [] },
        script: [{ index: 0, durationSec: 3, onScreenText: "hi", voiceover: "hi", visual: "x" }],
      },
    });
    await prisma.contentItem.update({
      where: { id: item.id },
      data: { currentVersionId: v1.id, status: "NEEDS_APPROVAL" },
    });

    const { updateVersion } = await import("./content/service");
    const v2 = await updateVersion(f.ownerId, f.brandId, item.id, {
      hook: "new hook",
      note: "edit",
    });
    expect(v2.premiumSeconds).toBe(5);
    expect((v2.reelPlan as { premiumSeconds: number }).premiumSeconds).toBe(5);
    expect(v2.estimatedCredits).toBe(28);
  }, 60000);
});

describe("BR-004: trend provenance is stored", () => {
  it("labels the seeded demo trends as simulated, not as observed fact", async () => {
    const trends = await prisma.trend.findMany({ where: { sourceProvider: "MANUAL" }, take: 5 });
    expect(trends.length).toBeGreaterThan(0);
    for (const t of trends) {
      // The seed set is invented. Calling it CURATED would tell the owner a human verified a
      // real post, and she would film against a trend that never happened.
      expect(t.sourceClass).toBe("SYNTHETIC");
      expect(t.verificationStatus).toBe("UNVERIFIED");
      expect(t.confidence).toBeGreaterThan(0);
      expect(t.confidence).toBeLessThanOrEqual(1);
      expect(t.fetchedAt).toBeInstanceOf(Date);
    }
  });
});
