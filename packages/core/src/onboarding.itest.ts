import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import {
  DRAFT_OFFERINGS_KEY,
  getDraft,
  getOrCreateDraft,
  offeringsFromDraft,
  resumeStep,
  saveDraft,
  serializeOfferings,
} from "./onboarding";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 180000);

/**
 * §11/§13. Onboarding used to live entirely in React state: a refresh, a closed tab or a logout
 * threw the whole thing away and the owner started at step one. These tests are the guarantee that
 * she can put her phone down and come back.
 */
describe("onboarding survives leaving and coming back", () => {
  it("starts a draft the first time and returns the same one after", async () => {
    const first = await getOrCreateDraft(f.ownerId);
    const second = await getOrCreateDraft(f.ownerId);
    // The first question is which product they are here for; everything after depends on it.
    expect(first.currentStep).toBe("mode");
    expect(first.mode).toBe("BUSINESS");
    expect(second.updatedAt).toBeTruthy();
    expect(await prisma.onboardingDraft.count({ where: { userId: f.ownerId } })).toBe(1);
  });

  it("keeps what she typed, merging rather than replacing", async () => {
    await saveDraft(f.ownerId, { mode: "BUSINESS", completeStep: "mode" });
    await saveDraft(f.ownerId, {
      vertical: "SALON",
      data: { name: "Aura Lounge" },
      completeStep: "vertical",
      currentStep: "basics",
    });
    // A later step only knows its own fields; it must not wipe the earlier ones.
    await saveDraft(f.ownerId, { data: { location: "Bandra West" }, completeStep: "basics" });

    const draft = await getDraft(f.ownerId);
    expect(draft!.data.name).toBe("Aura Lounge");
    expect(draft!.data.location).toBe("Bandra West");
    expect(draft!.completedSteps).toEqual(expect.arrayContaining(["vertical", "basics"]));
  });

  it("resumes at the first unfinished step, not at the beginning", async () => {
    const draft = await getDraft(f.ownerId);
    // mode, vertical and basics are done, and a salon is asked for its locality.
    expect(resumeStep(draft!)).toBe("location");
  });

  it("survives a completely fresh read — nothing lives in the browser", async () => {
    const reread = await prisma.onboardingDraft.findUniqueOrThrow({
      where: { userId: f.ownerId },
    });
    expect((reread.data as Record<string, string>).name).toBe("Aura Lounge");
    expect(reread.completedSteps).toContain("basics");
  });

  it("tracks what is still missing before the business can be called ready", async () => {
    const draft = await getDraft(f.ownerId);
    expect(draft!.ready).toBe(false);
    // A salon cannot be ready without somewhere for a tracked customer to land.
    expect(draft!.missing).toContain("Booking WhatsApp number");
  });

  it("becomes ready once the attribution-critical answers are in", async () => {
    await saveDraft(f.ownerId, {
      data: { bookingWhatsapp: "9876543210", __offeringCount: "3" },
      completeStep: "conversion",
    });
    const draft = await getDraft(f.ownerId);
    expect(draft!.missing).toEqual([]);
    expect(draft!.ready).toBe(true);
  });

  it("asks a different vertical for different things", async () => {
    await saveDraft(f.outsiderId, {
      vertical: "D2C",
      data: { name: "BoltCharge" },
      completeStep: "vertical",
    });
    const draft = await getDraft(f.outsiderId);
    expect(draft!.steps).not.toContain("location");
    expect(draft!.conversionFields.map((c) => c.key)).toContain("storeUrl");
    expect(draft!.conversionFields.map((c) => c.key)).not.toContain("bookingWhatsapp");
    expect(draft!.missing).toContain("Store URL");
  });
});

/**
 * §10. A pilot owner with two salons is normal. The draft is keyed to the user, so reopening setup
 * for a second business used to hand back the finished draft — and "Add a business" quietly
 * renamed the first one instead of creating a second.
 */
describe("adding a second business", () => {
  it("reuses an unfinished draft, so a refresh does not restart setup", async () => {
    const user = await prisma.user.create({
      data: { email: `second-${Date.now()}@test.in`, name: "Two Salons" },
    });
    await saveDraft(user.id, { data: { name: "Half typed" }, completeStep: "vertical" });
    const again = await getOrCreateDraft(user.id, { startFresh: true });
    expect(again.data.name).toBe("Half typed");
    expect(again.completedSteps).toContain("vertical");
  });

  it("starts a clean draft once the previous one has become a brand", async () => {
    const user = await prisma.user.create({
      data: { email: `second-done-${Date.now()}@test.in`, name: "Two Salons" },
    });
    await saveDraft(user.id, { data: { name: "First Salon" }, completeStep: "vertical" });
    await prisma.onboardingDraft.update({
      where: { userId: user.id },
      data: { organizationId: f.orgId, brandId: f.brandId, completedAt: new Date() },
    });

    const fresh = await getOrCreateDraft(user.id, { startFresh: true });
    expect(fresh.data.name).toBeUndefined();
    expect(fresh.completedSteps).toEqual([]);
    expect(fresh.currentStep).toBe("mode");
    expect(fresh.brandId).toBeNull();
    // The account it belongs to survives: a second business is not a second account.
    expect(fresh.organizationId).toBe(f.orgId);
  });

  it("leaves a finished draft alone when setup was not asked to start over", async () => {
    const user = await prisma.user.create({
      data: { email: `second-keep-${Date.now()}@test.in`, name: "Two Salons" },
    });
    await saveDraft(user.id, { data: { name: "First Salon" }, completeStep: "vertical" });
    await prisma.onboardingDraft.update({
      where: { userId: user.id },
      data: { brandId: f.brandId, completedAt: new Date() },
    });
    const same = await getOrCreateDraft(user.id);
    expect(same.data.name).toBe("First Salon");
    expect(same.brandId).toBe(f.brandId);
  });
});

/**
 * §11. The draft used to keep only the NUMBER of things she sells. Type a menu, close the tab,
 * come back: the list was gone and setup finished with a business that sold nothing.
 */
describe("what she sells survives leaving", () => {
  it("keeps the list, not just its length", async () => {
    const user = await prisma.user.create({
      data: { email: `menu-${Date.now()}@test.in`, name: "Menu Keeper" },
    });
    await saveDraft(user.id, {
      vertical: "RESTAURANT",
      data: {
        name: "Spice Route",
        [DRAFT_OFFERINGS_KEY]: serializeOfferings([
          { name: "Hyderabadi biryani", priceMin: 420 },
          { name: "Filter coffee", priceMin: 60 },
        ]),
      },
      completeStep: "offerings",
    });

    const draft = await getDraft(user.id);
    const kept = offeringsFromDraft(draft!.data);
    expect(kept.map((o) => o.name)).toEqual(["Hyderabadi biryani", "Filter coffee"]);
    // Readiness counts the stored list, so she is not told a menu is missing that she typed.
    expect(draft!.missing).not.toContain("At least one menu item");
  });

  it("survives a mangled value rather than breaking setup", async () => {
    const user = await prisma.user.create({
      data: { email: `menu-bad-${Date.now()}@test.in`, name: "Menu Keeper" },
    });
    await saveDraft(user.id, { data: { [DRAFT_OFFERINGS_KEY]: "not json" } });
    const draft = await getDraft(user.id);
    expect(offeringsFromDraft(draft!.data)).toEqual([]);
  });
});
