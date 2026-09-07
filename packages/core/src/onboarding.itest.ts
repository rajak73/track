import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { getDraft, getOrCreateDraft, resumeStep, saveDraft } from "./onboarding";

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
    expect(first.currentStep).toBe("vertical");
    expect(second.updatedAt).toBeTruthy();
    expect(await prisma.onboardingDraft.count({ where: { userId: f.ownerId } })).toBe(1);
  });

  it("keeps what she typed, merging rather than replacing", async () => {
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
    // vertical and basics are done, and a salon is asked for its locality.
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
