/**
 * BRD §16 — restaurant proof flow.
 *
 * Proves the core architecture is not salon-specific by driving a restaurant brand through
 * the identical loop: curated trend → opportunity → approve → preview → hybrid Reel →
 * export → mark published → tracked click → order → ₹ revenue → ROI → learning.
 *
 * This is an architecture proof, not a production pilot.
 */
import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(process.cwd(), ".env") });
process.env.JOB_DRIVER = "inline";
process.env.AI_PROVIDER = "mock";

const { prisma } = await import("@growthos/db");
const core = await import("../index");
const { verticalRegistry } = await import("@growthos/shared");

const log = (s: string) => console.log(s);
const money = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const email = `rest-${Date.now()}@cafe.in`;
const { user } = await core.signupWithPassword({
  name: "Cafe Owner",
  email,
  password: "password123",
});
// A separate operator identity for the admin-only calls below. Promoting the BUSINESS OWNER,
// as this used to, is how a real pilot salon ends up with "Admin" and "Pilot ops" in her
// sidebar — showing her every other salon's revenue and what each pays us (§53).
const operator = await prisma.user.create({
  data: {
    email: `operator-${Date.now()}@growthos.in`,
    name: "GrowthOS Operator",
    passwordHash: await core.hashPassword("password123"),
    isSuperAdmin: true,
    emailVerified: new Date(),
  },
});
const { org } = await core.createOrganization({
  userId: user.id,
  name: "Spice Route Co",
  type: "BRAND",
});
await core.changePlanDirect(org.id, "BUSINESS");
await core.grantCredits({
  organizationId: org.id,
  credits: 600,
  reason: "ADJUSTMENT",
  description: "restaurant proof",
});

// ---- 1. Restaurant brand -----------------------------------------------------
const brand = await core.createBrand({
  userId: user.id,
  organizationId: org.id,
  name: "Spice Route Kitchen",
  industry: "restaurant",
  city: "Bengaluru",
  primaryLanguage: "hinglish",
  description: "Casual dining in Indiranagar known for Hyderabadi dum biryani and weekend brunch.",
});
const vertical = verticalRegistry.get(brand.vertical);
log(`VERTICAL   ${brand.vertical} (${vertical.label}) · status ${vertical.status}`);
log(
  `VOCABULARY offering="${vertical.offeringLabel.plural}" conversion="${vertical.conversionLabel.plural}" cta=${vertical.ctas[0]}`,
);

await prisma.brandBrain.update({
  where: { brandId: brand.id },
  data: {
    verticalFields: {
      cuisine: "Hyderabadi",
      averageOrderValue: "650",
      bookingWhatsapp: "919812345678",
      orderUrl: "https://spiceroute.example.in/order",
    },
    contentObjectives: ["ORDERS", "VISIT_STORE"],
    brandVoice: "Warm, indulgent, a little cheeky",
    brandTone: ["warm", "playful"],
  },
});
await core.setOfferings(user.id, brand.id, [
  { name: "Hyderabadi dum biryani", category: "MAIN", priceMin: 349, priceMax: 449, popular: true },
  { name: "Weekend brunch buffet", category: "COMBO", priceMin: 699, popular: true },
  { name: "Filter coffee", category: "BEVERAGE", priceMin: 90 },
]);
// Food assets, so the creative router prefers real footage over premium generation.
for (const [i, name] of ["Biryani close-up", "Kitchen prep", "Interior"].entries()) {
  await prisma.mediaAsset.create({
    data: {
      brandId: brand.id,
      kind: i === 1 ? "VIDEO" : "IMAGE",
      storageKey: `seed/rest-${i}.png`,
      mimeType: i === 1 ? "video/mp4" : "image/png",
      sizeBytes: 4096,
      source: "UPLOAD",
      assetType: i === 0 ? "FOOD_IMAGE" : i === 1 ? "PROCESS_VIDEO" : "INTERIOR",
      label: name,
    },
  });
}
const profile = await core.getBusinessProfile(brand.id);
log(
  `PROFILE    ${profile.offerings.length} ${vertical.offeringLabel.plural.toLowerCase()} · ${profile.priceBand} · destination ${profile.destinations[0]?.kind}`,
);

// ---- 2. Curated restaurant trend --------------------------------------------
const trend = await core.curateTrend(operator.id, {
  title: "Biryani handi reveal with the slow steam pull",
  sourceUrl: "https://www.instagram.com/reel/RestProof01/",
  sourcePlatform: "INSTAGRAM",
  hook: "Wait for the steam 😮‍💨",
  language: "hinglish",
  region: "South",
  city: "Bengaluru",
  niche: "restaurant",
  category: "food",
  publishedAt: new Date(Date.now() - 22 * 36e5),
  curationReason:
    "Four Bengaluru restaurants ran this handi-reveal format this week; it suits our biryani.",
  metrics: { views: 310000, likes: 24000, comments: 800, shares: 2100, saves: 3400 },
  organizationId: org.id,
});
log(
  `TREND      ${trend.sourceClass}/${trend.verificationStatus} · score ${Math.round(trend.overallTrendScore)} · confidence ${trend.confidence}`,
);

// ---- 3. Opportunity ----------------------------------------------------------
await core.scoreTrendsForBrand(brand.id);
// Target the curated trend explicitly — the same path as "Create opportunity" on a trend page.
const opps = await core.generateOpportunities(brand.id, { limit: 1, trendIds: [trend.id] });
const opp = opps[0]!;
log(`OPPORTUNITY "${opp.hook}"`);
log(
  `           ${opp.format} · ${opp.language} · objective ${opp.objective} · cta ${opp.ctaType} · ~${opp.estimatedCredits} credits`,
);
log(`           why: ${opp.explanation}`);
await core.decideOpportunity(user.id, brand.id, opp.id, { decision: "APPROVE" });

// ---- 4. Preview → hybrid Reel -------------------------------------------------
const { item } = await core.generatePreview(opp.id, { userId: user.id });
const est = await core.estimatePremiumRender(user.id, brand.id, item.id);
log(
  `ESTIMATE   ${est.premiumSeconds}s premium via ${est.provider}/${est.model} · live=${est.live} · ${est.totalCredits} credits`,
);
const rendered = await core.generateFinal(item.id, { userId: user.id });
const version = await prisma.contentVersion.findFirstOrThrow({
  where: { contentItemId: item.id, stage: "FINAL" },
});
const video = rendered.assets.find((a) => a.kind === "VIDEO");
const totalSec = (version.script as { durationSec: number }[]).reduce(
  (a, s) => a + s.durationSec,
  0,
);
log(
  `REEL       ${video ? `${(video.sizeBytes / 1024).toFixed(0)} KB ${video.width}x${video.height}` : "no video"} · ${version.premiumSeconds}s premium of ${totalSec}s`,
);

// ---- 5. Export-first publish --------------------------------------------------
const pkg = await core.buildExportPackage(user.id, brand.id, item.id);
log(
  `EXPORT     tracking ${pkg.trackingUrl} · cta ${pkg.ctaKind} → ${pkg.ctaDestination.slice(0, 48)}`,
);
await core.markManuallyPublished(user.id, brand.id, item.id, {
  platform: "INSTAGRAM",
  postUrl: "https://instagram.com/reel/RestPublished/",
});
log(`PUBLISHED  manually (export-first)`);

// ---- 6. Diner clicks → order --------------------------------------------------
const click = await core.resolveWhatsappClick(pkg.trackingCode, {
  userAgent: "Mozilla/5.0 (Android)",
  ip: "49.207.9.9",
});
log(`CLICK      302 → ${click!.destination.slice(0, 68)}...`);
log(`           reference ${click!.reference} · prefill asks to place an order, not book`);

const result = await core.recordBrandConversion(user.id, brand.id, {
  customerName: "Arjun M",
  phone: "9845012345",
  reference: click!.reference,
  offeringName: "Hyderabadi dum biryani",
  conversionType: "ORDER",
  amount: 850,
  paymentCollected: true,
  paymentMethod: "UPI",
  paymentReference: "UPI-REST-4421",
});
log(
  `CONVERSION ${result.conversionLabel} · ${result.conversion.offeringName} · attributed=${Boolean(result.attributedContentId)}`,
);
log(
  `REVENUE    ${money(850)} · ${result.revenue!.sourceClass}/${result.revenue!.verificationStatus}`,
);

// ---- 7. ROI + learning ---------------------------------------------------------
await core.syncBrandPerformance(brand.id);
const dash = await core.getBrandDashboard(user.id, brand.id);
const rev = await core.getRevenueAttribution(user.id, brand.id);
const cogs = await core.computeContentCogs(item.id);
const pub = await prisma.publication.findFirstOrThrow({ where: { contentItemId: item.id } });
const perf = await prisma.contentPerformanceRecord.findUniqueOrThrow({
  where: { publicationId: pub.id },
});

log(``);
log(`── OUTCOME ──`);
log(`Attributed revenue    ${money(rev.byContent[0]?.revenue ?? 0)} (last-touch)`);
log(
  `Content ROI           ${dash.northStar.contentRoi === null ? "n/a" : Math.round(dash.northStar.contentRoi * 100) + "%"}`,
);
log(`Conversions           ${dash.counts.conversions}`);
log(
  `Total COGS            ${money(cogs.totalCogsInr)}${cogs.aiProvidersMocked ? " (AI mocked)" : ""}`,
);
log(``);
log(`── DATASET DIMENSIONS (BRD §14) ──`);
log(
  `vertical=${perf.vertical} city=${perf.city} language=${perf.language} format=${perf.contentFormat}`,
);
log(
  `cta=${perf.ctaType} offering=${perf.offeringName} conversionType=${perf.conversionType} revenue=${money(perf.revenue)}`,
);

const signals = await core.loadBrandSignals(brand.id);
log(``);
log(`── LEARNING ──`);
log(`Performance rows      ${signals.sample}`);
log(
  `Uses brand history    ${signals.sample >= 3 ? "yes" : "no — vertical cohort priors, disclosed"}`,
);

if (process.env.KEEP_SIM === "1") {
  log(`\nKEPT       organization ${org.id} retained (KEEP_SIM=1)`);
} else {
  await prisma.organization.deleteMany({ where: { id: org.id } });
  await prisma.user.deleteMany({ where: { id: { in: [user.id, operator.id] } } });
  // The throwaway operator goes with the tenant; leaving super-admins lying around in
  // a shared database is exactly the accumulation this split exists to prevent.
  log(`\nCLEANUP    proof tenant removed (set KEEP_SIM=1 to keep it)`);
}
await prisma.$disconnect();
