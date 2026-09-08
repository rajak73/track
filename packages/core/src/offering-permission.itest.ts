import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { can } from "@growthos/shared";
import { createFixture, type Fixture } from "./test-helpers";
import { setOfferings, listOfferingsForUser } from "./offerings";
import { updateSalonProfile, getSalonProfile } from "./salon-profile";
import { updateBrandBrain } from "./brand-brain";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 180000);

/**
 * The service menu is operational work, and EDITOR is the default role for the first teammate an
 * owner invites. It used to need `brand:update`, which also carries the Brand Brain, the booking
 * number customers are sent to, identity-consent records and asset uploads — so the editor was
 * shown a form that always failed to save, and the only "fix" on offer was to hand her all of it.
 *
 * `offering:manage` is the narrow grant. These tests are what stop it widening by accident.
 */
describe("an editor can keep the menu, and nothing else", () => {
  it("lets an editor replace the offerings", async () => {
    const saved = await setOfferings(f.editorId, f.brandId, [
      { name: "Keratin treatment", priceMin: 3500 },
      { name: "Root touch-up", priceMin: 900 },
    ]);
    expect(saved.map((o) => o.name)).toEqual(["Keratin treatment", "Root touch-up"]);
  });

  it("lets an editor save the salon menu without touching the booking number", async () => {
    const before = await getSalonProfile(f.ownerId, f.brandId);
    const updated = await updateSalonProfile(f.editorId, f.brandId, {
      services: [{ name: "Balayage", category: "HAIR", priceMin: 4200, popular: true }],
      // The screen always sends this field back; sending it unchanged is not a change.
      bookingWhatsapp: before.bookingWhatsapp,
    });
    expect(updated.profile.services.map((s) => s.name)).toContain("Balayage");
  });

  it("refuses to let an editor move where customers are sent", async () => {
    await expect(
      updateSalonProfile(f.editorId, f.brandId, { bookingWhatsapp: "9000000001" }),
    ).rejects.toThrow(/permission|forbidden/i);
  });

  it("still lets an owner move it", async () => {
    const updated = await updateSalonProfile(f.ownerId, f.brandId, {
      bookingWhatsapp: "9000000002",
    });
    expect(updated.profile.bookingWhatsapp).toBe("9000000002");
  });

  it("does not give an editor the Brand Brain", async () => {
    await expect(
      updateBrandBrain(f.editorId, f.brandId, { usps: ["Editor should not be able to say this"] }),
    ).rejects.toThrow(/permission|forbidden/i);
  });

  it("keeps a viewer read-only", async () => {
    await expect(setOfferings(f.viewerId, f.brandId, [{ name: "Nope" }])).rejects.toThrow(
      /permission|forbidden/i,
    );
    // Reading was already narrow — brand:read, which a viewer holds — so no new read permission
    // was invented for it.
    await expect(listOfferingsForUser(f.viewerId, f.brandId)).resolves.toBeInstanceOf(Array);
  });

  it("does not reach across tenants", async () => {
    await expect(setOfferings(f.outsiderId, f.brandId, [{ name: "Nope" }])).rejects.toThrow();
  });

  it("grants the catalogue without granting brand management", () => {
    expect(can("EDITOR", "offering:manage")).toBe(true);
    expect(can("ADMIN", "offering:manage")).toBe(true);
    expect(can("OWNER", "offering:manage")).toBe(true);
    expect(can("REVIEWER", "offering:manage")).toBe(false);
    expect(can("VIEWER", "offering:manage")).toBe(false);

    // The authority an editor must still not have.
    for (const p of [
      "brand:update",
      "brand:delete",
      "org:update",
      "org:billing",
      "org:delete",
      "members:manage",
      "integration:manage",
    ] as const) {
      expect(can("EDITOR", p), p).toBe(false);
    }
  });

  it("leaves the legal gate where it was", async () => {
    // Nothing about the catalogue grant touches real-customer authorization.
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: f.orgId } });
    expect(org).toBeTruthy();
    expect(can("EDITOR", "org:update")).toBe(false);
  });
});
