import { describe, expect, it } from "vitest";
import { verticalRegistry, VERTICAL_DEFINITIONS } from "./registry";
import { BUSINESS_VERTICALS, CONVERSION_TYPES, CTA_TYPES, ASSET_TYPES } from "./types";
import { findUnsafeClaims, isCopyClaimSafe } from "../provenance";

describe("BRD §25: one authoritative vertical registry", () => {
  it("registers every declared vertical with complete configuration", () => {
    for (const key of BUSINESS_VERTICALS) {
      const v = verticalRegistry.get(key);
      expect(v.key, key).toBe(key);
      expect(v.label.length).toBeGreaterThan(3);
      expect(v.description.length).toBeGreaterThan(20);
      expect(v.offeringLabel.singular).toBeTruthy();
      expect(v.conversionTypes.length, `${key} needs at least one conversion type`).toBeGreaterThan(
        0,
      );
      expect(v.ctas.length).toBeGreaterThan(0);
      expect(v.attributionDestinations.length).toBeGreaterThan(0);
      expect(v.objectives.length).toBeGreaterThan(0);
      // Every declared value must come from the shared vocabulary — no vertical invents its own.
      for (const c of v.conversionTypes) expect(CONVERSION_TYPES).toContain(c);
      for (const c of v.ctas) expect(CTA_TYPES).toContain(c);
      for (const a of v.assetTypes) expect(ASSET_TYPES).toContain(a);
      for (const a of v.keyAssetTypes) expect(v.assetTypes).toContain(a);
    }
  });

  it("never crashes on an unknown vertical — it falls back to OTHER", () => {
    expect(verticalRegistry.get("NOT_A_VERTICAL").key).toBe("OTHER");
    expect(verticalRegistry.get(null).key).toBe("OTHER");
    expect(verticalRegistry.get(undefined).key).toBe("OTHER");
    expect(verticalRegistry.get("salon").key).toBe("SALON"); // case-insensitive
  });

  it("maps legacy industry values onto verticals", () => {
    expect(verticalRegistry.fromIndustry("salon").key).toBe("SALON");
    expect(verticalRegistry.fromIndustry("beauty").key).toBe("SALON");
    expect(verticalRegistry.fromIndustry("restaurant").key).toBe("RESTAURANT");
    expect(verticalRegistry.fromIndustry("d2c").key).toBe("D2C");
    expect(verticalRegistry.fromIndustry("saas").key).toBe("SAAS");
    expect(verticalRegistry.fromIndustry("fitness").key).toBe("FITNESS");
    expect(verticalRegistry.fromIndustry("nonsense").key).toBe("OTHER");
    // Every industry key claimed by a pack must resolve back to that pack.
    for (const v of Object.values(VERTICAL_DEFINITIONS)) {
      for (const key of v.industryKeys) {
        if (v.key === "OTHER") continue;
        expect(verticalRegistry.fromIndustry(key).key, key).toBe(v.key);
      }
    }
  });

  it("supplies vertical-appropriate defaults", () => {
    expect(verticalRegistry.defaultConversionType("SALON")).toBe("BOOKING");
    expect(verticalRegistry.defaultConversionType("RESTAURANT")).toBe("ORDER");
    expect(verticalRegistry.defaultConversionType("D2C")).toBe("PURCHASE");
    expect(verticalRegistry.defaultConversionType("SAAS")).toBe("SIGNUP");
    expect(verticalRegistry.defaultCta("SALON")).toBe("WHATSAPP");
    expect(verticalRegistry.defaultCta("RESTAURANT")).toBe("ORDER_NOW");
    expect(verticalRegistry.defaultCta("D2C")).toBe("BUY_NOW");
    expect(verticalRegistry.defaultCta("SAAS")).toBe("START_TRIAL");
  });

  it("relabels the same generic conversion per vertical", () => {
    expect(verticalRegistry.conversionLabel("SALON", "BOOKING")).toBe("Booking");
    expect(verticalRegistry.conversionLabel("RESTAURANT", "ORDER")).toBe("Order");
    expect(verticalRegistry.conversionLabel("D2C", "PURCHASE")).toBe("Purchase");
    expect(verticalRegistry.conversionLabel("SAAS", "DEMO_REQUEST")).toBe("Demo request");
    // Unknown type still produces a readable label rather than throwing.
    expect(verticalRegistry.conversionLabel("SALON", "CUSTOM")).toBe("Custom");
  });

  it("only surfaces creative patterns whose assets the brand actually has", () => {
    const withProof = verticalRegistry.availablePatterns("SALON", ["BEFORE_AFTER"]);
    expect(withProof.map((p) => p.key)).toContain("transformation");
    const withNothing = verticalRegistry.availablePatterns("SALON", []);
    // Patterns needing no assets remain available; asset-dependent ones drop out.
    expect(withNothing.map((p) => p.key)).toContain("price_reveal");
    expect(withNothing.map((p) => p.key)).not.toContain("transformation");
    const restaurant = verticalRegistry.availablePatterns("RESTAURANT", ["FOOD_IMAGE"]);
    expect(restaurant.map((p) => p.key)).toContain("food_closeup");
    expect(restaurant.map((p) => p.key)).not.toContain("customer_reaction");
  });

  it("orders onboarding choices by readiness and never hides OTHER", () => {
    const list = verticalRegistry.selectable();
    expect(list[0]!.key).toBe("SALON");
    expect(list[0]!.status).toBe("PILOT_READY");
    expect(list.at(-1)!.key).toBe("OTHER");
    expect(list.filter((v) => v.status === "PILOT_READY")).toHaveLength(1);
  });
});

describe("BRD §24: claim safety is extensible per vertical", () => {
  it("applies platform rules to every vertical", () => {
    for (const key of BUSINESS_VERTICALS) {
      const ext = verticalRegistry.get(key).claimPolicy;
      expect(isCopyClaimSafe("Rated 4.9 stars by 500+ happy customers", [], ext), key).toBe(false);
    }
  });

  it("adds vertical-specific restrictions on top", () => {
    const restaurant = verticalRegistry.get("RESTAURANT").claimPolicy;
    expect(isCopyClaimSafe("100% organic ingredients", [], restaurant)).toBe(false);
    expect(findUnsafeClaims("100% organic ingredients", [], restaurant)[0]!.kind).toBe(
      "FOOD_HEALTH",
    );
    // The same copy is not a vertical violation for a salon (platform rules still apply).
    expect(
      findUnsafeClaims("100% organic ingredients", [], verticalRegistry.get("SALON").claimPolicy),
    ).toEqual([]);

    const salon = verticalRegistry.get("SALON").claimPolicy;
    expect(isCopyClaimSafe("Permanent straightening, damage-free guarantee", [], salon)).toBe(
      false,
    );

    const saas = verticalRegistry.get("SAAS").claimPolicy;
    expect(isCopyClaimSafe("Our platform is 100% secure", [], saas)).toBe(false);

    const fitness = verticalRegistry.get("FITNESS").claimPolicy;
    expect(isCopyClaimSafe("Lose 10 kg guaranteed", [], fitness)).toBe(false);

    const d2c = verticalRegistry.get("D2C").claimPolicy;
    expect(isCopyClaimSafe("Clinically proven formula", [], d2c)).toBe(false);
  });

  it("passes ordinary copy in every vertical", () => {
    for (const key of BUSINESS_VERTICALS) {
      const ext = verticalRegistry.get(key).claimPolicy;
      expect(isCopyClaimSafe("Try our new winter menu this weekend", [], ext), key).toBe(true);
    }
  });

  it("every vertical claim rule compiles to a valid regex", () => {
    for (const v of Object.values(VERTICAL_DEFINITIONS)) {
      for (const rule of v.claimPolicy) {
        expect(() => new RegExp(rule.pattern, rule.flags), `${v.key}/${rule.key}`).not.toThrow();
        expect(rule.why.length).toBeGreaterThan(20);
      }
    }
  });
});

describe("BRD §21: vertical objectives come from the platform vocabulary", () => {
  it("every vertical objective is a known platform objective", async () => {
    const { CONTENT_OBJECTIVES } = await import("../enums");
    for (const v of Object.values(VERTICAL_DEFINITIONS)) {
      for (const o of v.objectives) {
        expect(CONTENT_OBJECTIVES, `${v.key} objective ${o}`).toContain(o);
      }
    }
  });
});
