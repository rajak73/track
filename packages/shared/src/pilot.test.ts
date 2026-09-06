import { describe, expect, it } from "vitest";
import {
  PILOT_ONBOARDING_STEPS,
  PILOT_TARGETS,
  kpiMeetsTarget,
  SUPPORT_INTENSITIES,
  OPERATOR_TOUCHED,
} from "./pilot";
import { PLANS } from "./plans";

describe("BRD §14 pilot targets", () => {
  it("encodes every published success hypothesis", () => {
    expect(PILOT_TARGETS.content4Plus30DayRate).toBe(0.6);
    expect(PILOT_TARGETS.contentPiecesThreshold).toBe(4);
    expect(PILOT_TARGETS.medianOpportunityApprovalRate).toBe(0.3);
    expect(PILOT_TARGETS.approvedToPublishedRate).toBe(0.7);
    expect(PILOT_TARGETS.attributableLeadBusinessRate).toBe(0.5);
    expect(PILOT_TARGETS.paidBookingBusinessRate).toBe(0.25);
    expect(PILOT_TARGETS.paidBookingWindowDays).toBe(45);
  });

  it("never claims a target is met when there is no sample", () => {
    expect(kpiMeetsTarget(null, 0.5, 10)).toBeNull();
    expect(kpiMeetsTarget(0.9, 0.5, 0)).toBeNull();
    expect(kpiMeetsTarget(0.9, undefined, 10)).toBeNull();
    expect(kpiMeetsTarget(0.6, 0.5, 10)).toBe(true);
    expect(kpiMeetsTarget(0.4, 0.5, 10)).toBe(false);
  });
});

describe("BRD §20 onboarding checklist", () => {
  it("covers every required pilot step with a usable hint", () => {
    const keys = PILOT_ONBOARDING_STEPS.map((s) => s.key);
    for (const required of [
      "services",
      "whatsapp",
      "assets",
      "trends",
      "opportunity",
      "trackingTested",
      "bookingExplained",
      "paymentExplained",
    ]) {
      expect(keys).toContain(required);
    }
    for (const s of PILOT_ONBOARDING_STEPS) expect(s.hint.length).toBeGreaterThan(15);
    expect(PILOT_ONBOARDING_STEPS.filter((s) => s.required).length).toBeGreaterThanOrEqual(10);
  });
});

describe("BRD §24 support intensity", () => {
  it("distinguishes operator-touched work from self-serve", () => {
    expect(SUPPORT_INTENSITIES).toContain("NO_MANUAL_HELP");
    expect(OPERATOR_TOUCHED).not.toContain("NO_MANUAL_HELP");
    expect(OPERATOR_TOUCHED).not.toContain("LIGHT_EDIT");
    expect(OPERATOR_TOUCHED).toContain("OPERATOR_CREATED");
    expect(OPERATOR_TOUCHED).toContain("TECHNICAL_INTERVENTION");
  });
});

describe("BRD §11 / OD-07 pricing", () => {
  it("keeps the BRD plan hypothesis and finite premium ceilings", () => {
    expect(PLANS.STARTER.priceInrMonthly).toBe(999);
    expect(PLANS.BUSINESS.priceInrMonthly).toBe(2499);
    expect(PLANS.GROWTH.priceInrMonthly).toBe(5999);
    expect(PLANS.AGENCY.priceInrMonthly).toBe(14999);
    for (const p of Object.values(PLANS))
      expect(Number.isFinite(p.premiumSecondsPerMonth)).toBe(true);
  });
});
