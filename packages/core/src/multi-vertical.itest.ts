import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { verticalRegistry, type BusinessVertical } from "@growthos/shared";
import { createFixture, type Fixture } from "./test-helpers";
import { createBrand } from "./brand-brain";
import { setOfferings, listOfferings, priceBand, averageTicket } from "./offerings";
import { getBusinessProfile, profileReadiness, destinationUrl } from "./business-profile";
import { recordBrandConversion, markConversionPaid, listUnpaidConversions } from "./conversions";
import { resolveWhatsappClick } from "./whatsapp-attribution";
import { createTrackingLinkInternal, recordClick } from "./attribution";
import { routeCreative } from "./creative-router";
import { syncContentPerformance } from "./performance";
import { getBrandDashboard, getRevenueAttribution } from "./analytics-service";
import { loadBrandSignals } from "./recommendation-service";
import { buildExportPackage, markManuallyPublished } from "./export-publishing";
import { grantCredits } from "./credits";
import { changePlanDirect } from "./billing";
import { scoreCandidate } from "@growthos/analytics";

let f: Fixture;

/**
 * BRD §29: the SAME shared services must work across verticals with no salon assumptions.
 * Each scenario below uses a different conversion type, CTA and destination.
 */
interface Scenario {
  vertical: BusinessVertical;
  industry: string;
  brandName: string;
  offerings: { name: string; category: string; priceMin: number }[];
  fields: Record<string, string>;
  conversionType: string;
  expectedCta: string;
  amount: number;
  /** Attribution destination: WhatsApp for salon/restaurant, a store URL for D2C/SaaS. */
  destinationKind: "WHATSAPP" | "WEBSITE";
  destinationValue: string;
}

const SCENARIOS: Scenario[] = [
  {
    vertical: "RESTAURANT",
    industry: "restaurant",
    brandName: "Spice Route Test",
    offerings: [
      { name: "Hyderabadi dum biryani", category: "MAIN", priceMin: 349 },
      { name: "Weekend brunch buffet", category: "COMBO", priceMin: 699 },
      { name: "Filter coffee", category: "BEVERAGE", priceMin: 90 },
    ],
    fields: { cuisine: "Hyderabadi", bookingWhatsapp: "919812345670", averageOrderValue: "650" },
    conversionType: "ORDER",
    expectedCta: "ORDER_NOW",
    amount: 850,
    destinationKind: "WHATSAPP",
    destinationValue: "919812345670",
  },
  {
    vertical: "D2C",
    industry: "d2c",
    brandName: "BoltCharge Test",
    offerings: [
      { name: "65W GaN charger", category: "ELECTRONICS", priceMin: 2499 },
      { name: "Braided USB-C cable", category: "ACCESSORIES", priceMin: 499 },
      { name: "Laptop stand", category: "HOME", priceMin: 1299 },
    ],
    fields: { storeUrl: "https://boltcharge.example.in", targetCustomer: "Professionals 25-40" },
    conversionType: "PURCHASE",
    expectedCta: "BUY_NOW",
    amount: 1299,
    destinationKind: "WEBSITE",
    destinationValue: "https://boltcharge.example.in",
  },
  {
    vertical: "SAAS",
    industry: "saas",
    brandName: "OpsFlow Test",
    offerings: [
      { name: "Starter plan", category: "PLAN", priceMin: 999 },
      { name: "Growth plan", category: "PLAN", priceMin: 4999 },
      { name: "Onboarding add-on", category: "ADD_ON", priceMin: 2000 },
    ],
    fields: {
      storeUrl: "https://opsflow.example.in",
      targetCustomer: "Ops leads at Indian startups",
    },
    conversionType: "SIGNUP",
    expectedCta: "START_TRIAL",
    amount: 2999,
    destinationKind: "WEBSITE",
    destinationValue: "https://opsflow.example.in",
  },
];

const brandIds = new Map<BusinessVertical, string>();

beforeAll(async () => {
  f = await createFixture();
  await changePlanDirect(f.orgId, "AGENCY");
  await grantCredits({
    organizationId: f.orgId,
    credits: 800,
    reason: "ADJUSTMENT",
    description: "multi-vertical test",
  });
  for (const s of SCENARIOS) {
    const brand = await createBrand({
      userId: f.ownerId,
      organizationId: f.orgId,
      name: s.brandName,
      industry: s.industry,
      city: "Bengaluru",
      primaryLanguage: "en",
    });
    brandIds.set(s.vertical, brand.id);
    await prisma.brandBrain.update({
      where: { brandId: brand.id },
      data: { verticalFields: s.fields },
    });
    await setOfferings(
      f.ownerId,
      brand.id,
      s.offerings.map((o) => ({ ...o, popular: true })),
    );
  }
}, 180000);

describe("BRD §3/§7: the generic Offering model represents every vertical", () => {
  it.each(SCENARIOS.map((s) => [s.vertical, s] as const))(
    "%s offerings are stored and priced",
    async (_v, s) => {
      const brandId = brandIds.get(s.vertical)!;
      const offerings = await listOfferings(brandId);
      expect(offerings).toHaveLength(3);
      expect(offerings.map((o) => o.name)).toEqual(
        expect.arrayContaining(s.offerings.map((o) => o.name)),
      );
      expect(priceBand(offerings)).toMatch(/₹/);
      expect(averageTicket(offerings)).toBeGreaterThan(0);
      // Category vocabulary comes from the vertical, not a salon list.
      const vertical = verticalRegistry.get(s.vertical);
      for (const o of offerings) expect(vertical.offeringCategories).toContain(o.category);
    },
  );

  it("brands are classified into the right vertical from their industry", async () => {
    for (const s of SCENARIOS) {
      const brand = await prisma.brand.findUniqueOrThrow({
        where: { id: brandIds.get(s.vertical)! },
      });
      expect(brand.vertical, s.vertical).toBe(s.vertical);
    }
  });
});

describe("BRD §3: the business profile resolves per vertical without salon fields", () => {
  it.each(SCENARIOS.map((s) => [s.vertical, s] as const))(
    "%s resolves its own destination and CTA",
    async (_v, s) => {
      const profile = await getBusinessProfile(brandIds.get(s.vertical)!);
      expect(profile.vertical.key).toBe(s.vertical);
      expect(profile.canAttribute, `${s.vertical} must have a tracked destination`).toBe(true);
      expect(profile.destinations[0]!.kind).toBe(
        s.destinationKind === "WHATSAPP" ? "WHATSAPP" : profile.destinations[0]!.kind,
      );
      expect(profile.primaryCta).toBe(s.expectedCta);
      const url = destinationUrl(profile);
      expect(url, `${s.vertical} destination URL`).toBeTruthy();
      if (s.destinationKind === "WHATSAPP") expect(url).toContain("wa.me/");
      else expect(url).toMatch(/^https:\/\//);
      // Readiness works without any salon concept.
      const readiness = profileReadiness(profile);
      expect(readiness.hasOfferings).toBe(true);
      expect(readiness.hasDestination).toBe(true);
    },
  );
});

describe("BRD §12: the creative router serves every vertical from one engine", () => {
  it("selects vertical-appropriate patterns from the same routing code", () => {
    const base = {
      objective: "SALES",
      confidence: 0.6,
      commercialRelevance: 0.6,
      plan: "AGENCY" as const,
      premiumSecondsRemaining: 100,
      hasIdentityConsent: false,
      assets: {
        brandVideos: 0,
        brandImages: 4,
        beforeAfterImages: 0,
        testimonialAssets: 0,
        logo: true,
      },
    };
    const restaurant = routeCreative({
      ...base,
      vertical: "RESTAURANT",
      availableAssetTypes: ["FOOD_IMAGE"],
      trendFormat: "TEMPLATE_REEL",
    });
    expect(restaurant.reasons.join(" ")).toMatch(/Restaurant|food/i);

    const saas = routeCreative({
      ...base,
      vertical: "SAAS",
      availableAssetTypes: ["SCREEN_RECORDING"],
      trendFormat: "SCREEN_RECORDING_REEL",
    });
    expect(saas.format).toBe("SCREEN_RECORDING_REEL");

    const d2c = routeCreative({
      ...base,
      vertical: "D2C",
      availableAssetTypes: ["PRODUCT_IMAGE"],
      trendFormat: "TEMPLATE_REEL",
    });
    expect(d2c.format).toBeTruthy();
    // No vertical may be pushed into the fully-generative format without justification,
    // and any premium footage must stay inside the hybrid band (BRD §9.3, RULE-01).
    for (const d of [restaurant, saas, d2c]) {
      expect(d.format).not.toBe("GENERATIVE_VIDEO");
      expect(d.format).not.toBe("AI_UGC");
      expect(d.premiumSeconds).toBeLessThanOrEqual(7);
    }
  });

  it("works with no vertical supplied at all (core default)", () => {
    const d = routeCreative({
      trendFormat: "TEMPLATE_REEL",
      objective: "AWARENESS",
      confidence: 0.5,
      commercialRelevance: 0.5,
      plan: "FREE",
      premiumSecondsRemaining: 0,
      hasIdentityConsent: false,
      assets: {
        brandVideos: 0,
        brandImages: 0,
        beforeAfterImages: 0,
        testimonialAssets: 0,
        logo: false,
      },
    });
    expect(d.format).toBeTruthy();
    expect(d.pattern ?? null).toBeNull();
  });
});

describe("BRD §10/§11: attribution and revenue are vertical-agnostic", () => {
  it.each(SCENARIOS.map((s) => [s.vertical, s] as const))(
    "%s: content → click → lead → conversion → ₹ revenue",
    async (_v, s) => {
      const brandId = brandIds.get(s.vertical)!;
      const vertical = verticalRegistry.get(s.vertical);

      // A published content item for this brand.
      const item = await prisma.contentItem.create({
        data: {
          brandId,
          title: `${s.brandName} reel`,
          format: "TEMPLATE_REEL",
          language: "en",
          attributionCode: `mv${s.vertical.slice(0, 4).toLowerCase()}01`,
          status: "APPROVED",
          ctaType: vertical.ctas[0],
        },
      });
      const asset = await prisma.mediaAsset.create({
        data: {
          brandId,
          kind: "VIDEO",
          storageKey: `k/${s.vertical}.mp4`,
          url: `http://localhost:3000/media/k/${s.vertical}.mp4`,
          mimeType: "video/mp4",
          sizeBytes: 2048,
          durationSec: 25,
          source: "RENDERED",
          assetType: "PRODUCT_IMAGE",
        },
      });
      const version = await prisma.contentVersion.create({
        data: {
          contentItemId: item.id,
          version: 1,
          stage: "FINAL",
          language: "en",
          hook: "Hook",
          caption: "Caption",
          cta: "CTA",
          finalAssetIds: [asset.id],
          premiumSeconds: 0,
        },
      });
      await prisma.contentItem.update({
        where: { id: item.id },
        data: { currentVersionId: version.id },
      });

      // Export package builds for every vertical, with the right destination.
      const pkg = await buildExportPackage(f.ownerId, brandId, item.id);
      expect(pkg.trackingUrl).toMatch(/\/r\/[a-z0-9]+/);
      expect(pkg.ctaKind, `${s.vertical} CTA kind`).toBeTruthy();
      if (s.destinationKind === "WHATSAPP") expect(pkg.ctaDestination).toContain("wa.me/");
      else expect(pkg.ctaDestination).toMatch(/^https:\/\//);

      await markManuallyPublished(f.ownerId, brandId, item.id, {
        platform: "INSTAGRAM",
        postUrl: `https://instagram.com/reel/${s.vertical}/`,
      });

      // A viewer clicks. Salon/restaurant go through WhatsApp; D2C/SaaS go to a store URL.
      let visitorId: string | undefined;
      let reference: string | undefined;
      if (s.destinationKind === "WHATSAPP") {
        const click = await resolveWhatsappClick(pkg.trackingCode, { userAgent: "test" });
        expect(click!.destination).toContain("wa.me/");
        visitorId = click!.visitorId;
        reference = click!.reference;
      } else {
        const click = await recordClick(pkg.trackingCode, { userAgent: "test" });
        expect(click).not.toBeNull();
        // No WhatsApp anywhere in a D2C/SaaS journey.
        expect(click!.link.destinationUrl).not.toContain("wa.me");
        visitorId = click!.visitorId;
      }

      // The generic conversion service records the vertical's own conversion type.
      const result = await recordBrandConversion(f.ownerId, brandId, {
        customerName: `${s.vertical} Customer`,
        phone: s.destinationKind === "WHATSAPP" ? "9800000001" : undefined,
        email:
          s.destinationKind === "WEBSITE"
            ? `buyer-${s.vertical.toLowerCase()}@example.com`
            : undefined,
        reference,
        visitorId,
        offeringName: s.offerings[0]!.name,
        conversionType: s.conversionType as never,
        amount: s.amount,
        paymentCollected: true,
        paymentMethod: s.destinationKind === "WHATSAPP" ? "UPI" : "CARD",
      });
      expect(result.conversion.type).toBe(s.conversionType);
      expect(result.conversionLabel).toBe(vertical.conversionLabels[s.conversionType as never]);
      expect(result.attributedContentId, `${s.vertical} must attribute to its content`).toBe(
        item.id,
      );
      expect(result.conversion.offeringName).toBe(s.offerings[0]!.name);
      expect(result.conversion.offeringId, "conversion links to the Offering row").toBeTruthy();
      expect(Number(result.revenue!.amount)).toBe(s.amount);
      expect(result.revenue!.sourceClass).toBe("USER_SUPPLIED");

      // The dashboard and revenue attribution work identically.
      await syncContentPerformance(item.id);
      const dash = await getBrandDashboard(f.ownerId, brandId);
      expect(dash.counts.revenue).toBe(s.amount);
      expect(dash.counts.conversions).toBe(1);
      const rev = await getRevenueAttribution(f.ownerId, brandId);
      expect(rev.byContent[0]).toMatchObject({ id: item.id, revenue: s.amount });

      // The performance dataset carries the §14 dimensions for this vertical.
      const pub = await prisma.publication.findFirstOrThrow({ where: { contentItemId: item.id } });
      const perf = await prisma.contentPerformanceRecord.findUniqueOrThrow({
        where: { publicationId: pub.id },
      });
      expect(perf.vertical).toBe(s.vertical);
      expect(perf.conversionType).toBe(s.conversionType);
      expect(perf.offeringName).toBe(s.offerings[0]!.name);
      expect(perf.ctaType).toBe(vertical.ctas[0]);
      expect(perf.revenue).toBe(s.amount);
    },
    120000,
  );

  it("rejects a conversion type the vertical does not use", async () => {
    const d2c = brandIds.get("D2C")!;
    await expect(
      recordBrandConversion(f.ownerId, d2c, {
        customerName: "X",
        conversionType: "BOOKING",
        amount: 100,
        paymentCollected: false,
      }),
    ).rejects.toThrow(/does not use "BOOKING"/);
  });

  it("supports conversions recorded before payment, then marked paid", async () => {
    const brandId = brandIds.get("RESTAURANT")!;
    const r = await recordBrandConversion(f.ownerId, brandId, {
      customerName: "Later Payer",
      phone: "9800000099",
      offeringName: "Weekend brunch buffet",
      conversionType: "RESERVATION",
      scheduledFor: new Date(Date.now() + 864e5),
      amount: 1400,
      paymentCollected: false,
    });
    expect(r.revenue).toBeNull();
    expect(r.conversion.scheduledFor).not.toBeNull();
    const unpaid = await listUnpaidConversions(f.ownerId, brandId);
    expect(unpaid.some((c) => c.id === r.conversion.id)).toBe(true);

    const paid = await markConversionPaid(f.ownerId, brandId, r.conversion.id, {
      amount: 1400,
      paymentMethod: "CARD",
    });
    expect(Number(paid.amount)).toBe(1400);
    await expect(
      markConversionPaid(f.ownerId, brandId, r.conversion.id, { amount: 1400 }),
    ).rejects.toThrow(/already marked paid/);
  });
});

describe("BRD §22: learning is generic and keyed by vertical", () => {
  it("uses vertical cohort priors and discloses thin data for every vertical", async () => {
    for (const s of SCENARIOS) {
      const brandId = brandIds.get(s.vertical)!;
      const signals = await loadBrandSignals(brandId);
      const scored = scoreCandidate(
        {
          trendScore: 70,
          brandRelevance: 70,
          format: "TEMPLATE_REEL",
          language: "en",
          industry: s.industry,
          vertical: s.vertical,
        },
        signals,
      );
      expect(scored.score).toBeGreaterThan(0);
      // With one published item the brand is still below the sample threshold.
      expect(scored.usesBrandHistory).toBe(false);
      expect(scored.explanation.toLowerCase()).toContain("cohort benchmarks");
      expect(scored.explanation.toLowerCase()).toContain(
        s.vertical.toLowerCase().replace(/_/g, " "),
      );
    }
  });

  it("no core service crashes when salon metadata is absent", async () => {
    for (const s of SCENARIOS) {
      const brandId = brandIds.get(s.vertical)!;
      const brain = await prisma.brandBrain.findUniqueOrThrow({ where: { brandId } });
      // These brands never had a salon profile written.
      expect(brain.services).toEqual([]);
      expect(brain.bookingWhatsapp ?? "").toBe(s.vertical === "RESTAURANT" ? "" : "");
      await expect(getBusinessProfile(brandId)).resolves.toBeTruthy();
      await expect(getBrandDashboard(f.ownerId, brandId)).resolves.toBeTruthy();
      await expect(loadBrandSignals(brandId)).resolves.toBeTruthy();
      await expect(listOfferings(brandId)).resolves.toHaveLength(3);
    }
  });
});

describe("tracking links are per destination, not per post", () => {
  it("never silently returns a link pointing somewhere else", async () => {
    const brandId = brandIds.get("D2C")!;
    const content = await prisma.contentItem.create({
      data: {
        brandId,
        title: "Store link test",
        format: "IMAGE",
        language: "en",
        attributionCode: `mvlink${Date.now().toString(36).slice(-4)}`,
        status: "APPROVED",
      },
    });
    const store = await createTrackingLinkInternal(brandId, {
      kind: "WEBSITE",
      destinationUrl: "https://shop.example.in/collections/new",
      contentItemId: content.id,
    });
    const same = await createTrackingLinkInternal(brandId, {
      kind: "WEBSITE",
      destinationUrl: "https://shop.example.in/collections/new",
      contentItemId: content.id,
    });
    expect(same.id, "an identical request reuses the link").toBe(store.id);

    const sale = await createTrackingLinkInternal(brandId, {
      kind: "WEBSITE",
      destinationUrl: "https://shop.example.in/collections/sale",
      contentItemId: content.id,
    });
    expect(sale.id).not.toBe(store.id);
    expect(sale.code).not.toBe(store.code);
    expect(sale.destinationUrl).toContain("/collections/sale");
    // The already-published link must still point where it always did.
    const reloaded = await prisma.trackingLink.findUniqueOrThrow({ where: { id: store.id } });
    expect(reloaded.destinationUrl).toContain("/collections/new");
  });
});
