import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { getPilotActivationReadiness } from "./pilot-activation";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 180000);

/**
 * §40. Activation used to be a judgement call made across four screens, and the parts that matter
 * most are the easiest to assume: whether counsel has actually approved, whether the tracked
 * destination has ever been clicked, whether anyone has ever exported anything.
 */
describe("one deterministic answer to whether a salon can go live", () => {
  it("refuses a brand that is not ready, and says exactly why", async () => {
    const r = await getPilotActivationReadiness(f.brandId);
    expect(r.ready).toBe(false);
    const keys = r.blockers.map((b) => b.key);
    // The two that can never be inferred from a happy-looking dashboard.
    expect(keys).toContain("legal");
    expect(keys).toContain("real_customer_mode");
    expect(r.items.length).toBeGreaterThan(8);
  });

  it("will not let an operator's own approval stand in for counsel", async () => {
    const { setLegalArtifactState, LEGAL_ARTIFACTS } = await import("./real-customer-mode");
    for (const a of LEGAL_ARTIFACTS) {
      await setLegalArtifactState(f.adminId, a.key, "APPROVED_BY_OPERATOR");
    }
    const r = await getPilotActivationReadiness(f.brandId);
    const legal = r.items.find((i) => i.key === "legal")!;
    expect(legal.done, "operator approval is not counsel approval").toBe(false);
    expect(legal.detail).toMatch(/counsel/i);
  });

  it("never auto-passes something only a human can establish", async () => {
    const r = await getPilotActivationReadiness(f.brandId);
    const manual = r.items.filter((i) => i.manual);
    expect(manual.length).toBeGreaterThan(0);
    // A manual item must never report itself done from stored state alone.
    for (const m of manual) expect(m.done, m.key).toBe(false);
    expect(r.items.find((i) => i.key === "login_tested")!.severity).toBe("BLOCKER");
  });

  it("treats a demo organization as a blocker", async () => {
    const demoOrg = await prisma.organization.findFirst({ where: { isDemo: true } });
    if (!demoOrg) return;
    const demoBrand = await prisma.brand.findFirst({ where: { organizationId: demoOrg.id } });
    if (!demoBrand) return;
    const r = await getPilotActivationReadiness(demoBrand.id);
    expect(r.blockers.map((b) => b.key)).toContain("not_demo");
  });

  it("wants proof the tracked destination actually works, not just that it is filled in", async () => {
    const r = await getPilotActivationReadiness(f.brandId);
    const tested = r.items.find((i) => i.key === "destination_tested")!;
    expect(tested.severity).toBe("BLOCKER");
    // A configured destination and a proven one are separate items on purpose.
    expect(r.items.some((i) => i.key === "destination")).toBe(true);
  });
});
