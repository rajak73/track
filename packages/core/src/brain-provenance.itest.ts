import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { updateBrandBrain } from "./brand-brain";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 180000);

/**
 * §22/§31. Extraction fills only the fields the owner left empty, and every screen then showed the
 * result as though she had typed it. Captions are written from this record, so an invented USP
 * became a claim made to her customers in her name.
 */
describe("a guess and an answer are not the same thing", () => {
  it("keeps a field marked until she confirms it", async () => {
    await prisma.brandBrain.update({
      where: { brandId: f.brandId },
      data: { aiSuggestedFields: ["usps", "priceRange", "brandVoice"] },
    });

    // She edits one field and saves. The editor posts the whole record, so only what she actually
    // touched may be treated as confirmed.
    await updateBrandBrain(
      f.ownerId,
      f.brandId,
      { usps: ["Ayurvedic formulations"], priceRange: "₹300 – ₹1,500", brandVoice: "Warm" },
      { confirmFields: ["usps"] },
    );

    const after = await prisma.brandBrain.findUniqueOrThrow({ where: { brandId: f.brandId } });
    expect(after.aiSuggestedFields).toEqual(["priceRange", "brandVoice"]);
    expect(after.usps).toEqual(["Ayurvedic formulations"]);
  });

  it("clears a field once she confirms it", async () => {
    await updateBrandBrain(
      f.ownerId,
      f.brandId,
      {},
      { confirmFields: ["priceRange", "brandVoice"] },
    );
    const after = await prisma.brandBrain.findUniqueOrThrow({ where: { brandId: f.brandId } });
    expect(after.aiSuggestedFields).toEqual([]);
  });

  it("falls back to the patch keys for callers that do not say", async () => {
    await prisma.brandBrain.update({
      where: { brandId: f.brandId },
      data: { aiSuggestedFields: ["usps", "vocabulary"] },
    });
    await updateBrandBrain(f.ownerId, f.brandId, { usps: ["Told by the owner"] });
    const after = await prisma.brandBrain.findUniqueOrThrow({ where: { brandId: f.brandId } });
    expect(after.aiSuggestedFields).toEqual(["vocabulary"]);
  });
});
