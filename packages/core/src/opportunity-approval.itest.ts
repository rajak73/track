import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { decideOpportunity, generateOpportunities } from "./opportunities";
import { generatePreview } from "./content/generation";
import { scoreTrendsForBrand } from "./trends/service";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture({ withTrends: true });
}, 180000);

async function approvedIdea() {
  await scoreTrendsForBrand(f.brandId);
  const [opp] = await generateOpportunities(f.brandId, { limit: 1 });
  await decideOpportunity(f.ownerId, f.brandId, opp!.id, { decision: "APPROVE" });
  return opp!;
}

describe("approving an idea twice", () => {
  it("generates and charges one preview when two runs race", async () => {
    const opp = await approvedIdea();
    // A double-tapped Approve: both taps approve, so both queue a preview.
    await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });

    const runs = await Promise.allSettled([generatePreview(opp.id), generatePreview(opp.id)]);

    expect(runs.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const item = await prisma.contentItem.findFirstOrThrow({ where: { opportunityId: opp.id } });
    expect(await prisma.contentVersion.count({ where: { contentItemId: item.id } })).toBe(1);
    expect(
      await prisma.creditLedgerEntry.count({
        where: { contentItemId: item.id, reason: "CONSUMPTION" },
      }),
    ).toBe(1);
  });

  it("leaves an idea that already has its preview alone", async () => {
    const opp = await approvedIdea();
    await generatePreview(opp.id);

    const again = await decideOpportunity(f.ownerId, f.brandId, opp.id, { decision: "APPROVE" });

    // Still GENERATED, so the decide route queues nothing and nothing is charged again.
    expect(again.status).toBe("GENERATED");
    await expect(generatePreview(opp.id)).rejects.toThrow(/approve it first/);
  });
});
