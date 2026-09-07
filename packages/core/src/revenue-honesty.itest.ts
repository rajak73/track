import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { getBrandDashboard } from "./analytics-service";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 180000);

/**
 * A salon's till is mostly walk-ins. Counting that money as content-driven would tell the owner
 * her Reels earned everything the business earned — the most damaging lie the product could tell.
 */
describe("§61 revenue is only called content revenue when it is", () => {
  it("separates money traced to content from money merely recorded", async () => {
    const content = await prisma.contentItem.create({
      data: {
        brandId: f.brandId,
        title: "Monsoon glow reel",
        format: "IMAGE",
        language: "en",
        attributionCode: `rev${Date.now().toString(36).slice(-5)}`,
        status: "PUBLISHED",
      },
    });
    // ₹8,000 the salon can trace to a Reel...
    await prisma.revenueEvent.create({
      data: { brandId: f.brandId, contentItemId: content.id, amount: "8000", currency: "INR" },
    });
    // ...and ₹4,00,000 of walk-in trade that has nothing to do with content.
    await prisma.revenueEvent.create({
      data: { brandId: f.brandId, amount: "400000", currency: "INR", description: "Walk-in" },
    });

    const dash = await getBrandDashboard(f.ownerId, f.brandId);

    expect(dash.counts.revenue, "every rupee the business recorded").toBe(408000);
    expect(dash.counts.attributedRevenue, "only the rupees traced to content").toBe(8000);
  });

  it("computes content ROI from traced revenue, not from the whole till", async () => {
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    // With ₹4L of walk-ins in the numerator the ROI would read in the thousands of percent and
    // the owner would conclude the Reels are printing money.
    if (dash.northStar.contentRoi !== null) {
      const impliedRevenue =
        dash.northStar.contentRoi * dash.counts.generationCostInr + dash.counts.generationCostInr;
      expect(impliedRevenue).toBeLessThanOrEqual(dash.counts.attributedRevenue + 1);
    }
    expect(
      dash.northStar.revenuePerPublished * Math.max(1, dash.counts.published),
    ).toBeLessThanOrEqual(dash.counts.attributedRevenue + 1);
  });

  it("counts a lead on the day it arrived, even when nothing was published", async () => {
    await prisma.lead.create({
      data: { brandId: f.brandId, status: "NEW", name: "Priya", source: "WHATSAPP" },
    });
    const dash = await getBrandDashboard(f.ownerId, f.brandId);
    const totalLeadsInSeries = dash.timeline.reduce((a, d) => a + d.leads, 0);
    // The chart must not silently drop leads just because no post went out that day.
    expect(totalLeadsInSeries).toBeGreaterThanOrEqual(1);
    expect(totalLeadsInSeries).toBe(dash.counts.leads);
  });
});
