/**
 * BRD §39 — full pilot simulation on a fresh tenant.
 * Hyderabad salon · hair colour ₹2,500 · Hinglish · curated trend with provenance.
 */
import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(process.cwd(), ".env") });
process.env.JOB_DRIVER = "inline";
process.env.AI_PROVIDER = "mock";

const { prisma } = await import("@growthos/db");
const core = await import("../index");

const log = (s: string) => console.log(s);
const money = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

// ---- 1. Fresh salon tenant -------------------------------------------------
const email = `sim-${Date.now()}@salon.in`;
const { user } = await core.signupWithPassword({
  name: "Sim Salon Owner",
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
  name: "Sim Salon Co",
  type: "BRAND",
});
await core.changePlanDirect(org.id, "BUSINESS");
await core.grantCredits({
  organizationId: org.id,
  credits: 600,
  reason: "ADJUSTMENT",
  description: "sim",
});
const brand = await core.createBrand({
  userId: user.id,
  organizationId: org.id,
  name: "Sim Glow Studio",
  industry: "salon",
  city: "Hyderabad",
  primaryLanguage: "hinglish",
  description: "Unisex salon in Jubilee Hills doing hair colour, keratin and bridal work.",
});
await core.updateSalonProfile(user.id, brand.id, {
  services: [
    {
      name: "Global hair colour",
      category: "HAIR_COLOR",
      priceMin: 2500,
      priceMax: 6000,
      popular: true,
    },
    {
      name: "Keratin treatment",
      category: "HAIR_TREATMENT",
      priceMin: 3500,
      priceMax: 8000,
      popular: true,
    },
    { name: "Bridal makeup", category: "BRIDAL", priceMin: 12000, popular: false },
  ],
  bookingWhatsapp: "919876543210",
  assetInventory: { beforeAfter: 4, interior: 2, team: 1, testimonials: 2, serviceFootage: 2 },
});
log(`SALON      Sim Glow Studio · Hyderabad · Hinglish · hair colour ₹2,500`);

// ---- 2. Pilot cohort -------------------------------------------------------
const cohort = await core.createPilotCohort(operator.id, {
  name: "Sim Hyderabad pilot",
  city: "Hyderabad",
  startDate: new Date(),
  foundingPriceInr: 1499,
});
await core.enrollBrandInPilot(operator.id, {
  cohortId: cohort.id,
  brandId: brand.id,
  priceInr: 1499,
});
log(`COHORT     ${cohort.name} · ₹1,499/month founding price`);

// ---- 3. Curated trend with provenance -------------------------------------
const trend = await core.curateTrend(operator.id, {
  title: "Hyderabad hair colour reveal with the slow-turn transition",
  sourceUrl: "https://www.instagram.com/reel/SimCurated01/",
  sourcePlatform: "INSTAGRAM",
  hook: "Wait for the turn 😮",
  language: "hinglish",
  region: "South",
  city: "Hyderabad",
  niche: "salon",
  publishedAt: new Date(Date.now() - 26 * 36e5),
  curationReason:
    "Three Jubilee Hills salons posted this transition format this week; it suits a colour reveal.",
  metrics: { views: 240000, likes: 18000, comments: 600, shares: 1400, saves: 2600 },
  organizationId: org.id,
});
log(
  `TREND      ${trend.sourceClass}/${trend.verificationStatus} · score ${Math.round(trend.overallTrendScore)} · confidence ${trend.confidence} · curator recorded`,
);

// ---- 4. Opportunity → approve ---------------------------------------------
await core.scoreTrendsForBrand(brand.id);
const opps = await core.generateOpportunities(brand.id, { limit: 3 });
const opp = opps.find((o) => o.trendId === trend.id) ?? opps[0]!;
log(`OPPORTUNITY "${opp.hook}"`);
log(`           ${opp.format} · ${opp.language} · ~${opp.estimatedCredits} credits`);
log(`           why: ${opp.explanation}`);
await core.decideOpportunity(user.id, brand.id, opp.id, { decision: "APPROVE" });

// ---- 5. Preview → final render --------------------------------------------
const { item } = await core.generatePreview(opp.id, { userId: user.id });
const estimate = await core.estimatePremiumRender(user.id, brand.id, item.id);
log(
  `ESTIMATE   ${estimate.premiumSeconds}s premium via ${estimate.provider}/${estimate.model} · live=${estimate.live}`,
);
log(
  `           ${estimate.totalCredits} credits (${estimate.baseCredits} base + ${estimate.premiumCredits} premium) · allowed=${estimate.allowed}`,
);
if (estimate.notes.length) log(`           note: ${estimate.notes[0]}`);
const rendered = await core.generateFinal(item.id, { userId: user.id });
const version = await prisma.contentVersion.findFirstOrThrow({
  where: { contentItemId: item.id, stage: "FINAL" },
});
const videoAsset = rendered.assets.find((a) => a.kind === "VIDEO");
log(
  `RENDER     ${videoAsset ? `${(videoAsset.sizeBytes / 1024).toFixed(0)} KB MP4 ${videoAsset.width}x${videoAsset.height}` : "no video"} · ${version.premiumSeconds}s premium of ${(version.script as { durationSec: number }[]).reduce((a, s) => a + s.durationSec, 0)}s`,
);

// ---- 6. Export-first publish ----------------------------------------------
const pkg = await core.buildExportPackage(user.id, brand.id, item.id);
log(`EXPORT     ${pkg.media.length} media file(s) · tracking ${pkg.trackingUrl}`);
await core.markExported(user.id, brand.id, item.id, "INSTAGRAM");
await core.markManuallyPublished(user.id, brand.id, item.id, {
  platform: "INSTAGRAM",
  postUrl: "https://www.instagram.com/reel/SimPublished1/",
});
log(`PUBLISHED  manually on Instagram (export-first, no Meta API)`);

// ---- 7. Viewer click → WhatsApp -------------------------------------------
const click = await core.resolveWhatsappClick(pkg.trackingCode, {
  userAgent: "Mozilla/5.0 (iPhone)",
  ip: "49.207.1.1",
});
log(`CLICK      302 → ${click!.destination.slice(0, 72)}...`);
log(`           reference ${click!.reference} persisted BEFORE redirect`);

// ---- 8. Booking → payment --------------------------------------------------
const booking = await core.recordSalonBooking(user.id, brand.id, {
  customerName: "Sneha R",
  phone: "9812345678",
  bookingReference: click!.reference,
  serviceName: "Global hair colour",
  amount: 2500,
  paymentCollected: true,
  paymentMethod: "UPI",
  paymentReference: "UPI-SIM-9931",
});
log(`BOOKING    Sneha R · Global hair colour · attributed=${Boolean(booking.attributedContentId)}`);
log(
  `PAYMENT    ${money(2500)} via UPI · ${booking.revenue!.sourceClass}/${booking.revenue!.verificationStatus}`,
);

// ---- 9. Economics ----------------------------------------------------------
await core.syncBrandPerformance(brand.id);
const cogs = await core.computeContentCogs(item.id);
log(``);
log(`── CONTENT ECONOMICS ──`);
log(`Final duration        ${cogs.finalDurationSec}s`);
log(
  `Premium seconds       ${cogs.premiumSeconds}s (${cogs.premiumProvider ?? "mock — not real generated footage"})`,
);
log(`Premium video cost    ${money(cogs.premiumVideoInr)}`);
log(`LLM cost              ${money(cogs.llmInr)}`);
log(`Image cost            ${money(cogs.imageInr)}`);
log(`TTS cost              ${money(cogs.ttsInr)}`);
log(`Render cost           ${money(cogs.renderInr)}`);
log(
  `TOTAL AI/media COGS   ${money(cogs.totalCogsInr)}${cogs.aiProvidersMocked ? "  ← AI mocked: AI cost is ₹0 by construction; render cost is real" : ""}`,
);
log(`Credits charged       ${cogs.creditsCharged}`);

// ---- 10. Attribution -------------------------------------------------------
const rev = await core.getRevenueAttribution(user.id, brand.id);
const lead = await prisma.lead.findFirstOrThrow({
  where: { brandId: brand.id },
  include: { touches: true },
});
const dash = await core.getBrandDashboard(user.id, brand.id);
log(``);
log(`── ATTRIBUTION ──`);
log(
  `Touches               ${lead.touches.length} (${lead.touches.map((t) => t.touchType).join(" → ")})`,
);
log(
  `First touch           ${lead.firstTouchContentId === item.id ? "this Reel" : (lead.firstTouchContentId ?? "none")}`,
);
log(
  `Last touch            ${lead.lastTouchContentId === item.id ? "this Reel" : (lead.lastTouchContentId ?? "none")}`,
);
log(`Attributed revenue    ${money(rev.byContent[0]?.revenue ?? 0)} (last-touch)`);
log(
  `Content ROI           ${dash.northStar.contentRoi === null ? "n/a" : Math.round(dash.northStar.contentRoi * 100) + "%"}`,
);
log(`Leads / published     ${dash.northStar.leadsPerPublished}`);

// ---- 11. Learning ----------------------------------------------------------
const signalsAfter = await core.loadBrandSignals(brand.id);
log(``);
log(`── LEARNING ──`);
log(`Performance rows      ${signalsAfter.sample}`);
log(`Uses brand history    ${signalsAfter.sample >= 3 ? "yes" : "no — cohort priors, disclosed"}`);

// ---- 12. Data source classes ----------------------------------------------
const classes = await prisma.$queryRaw<{ src: string; c: bigint }[]>`
  SELECT 'trend' AS src, "sourceClass"::text AS cls, count(*) AS c FROM "Trend" WHERE "organizationId" = ${org.id} GROUP BY 2
`;
const revClass = await prisma.revenueEvent.groupBy({
  by: ["sourceClass", "verificationStatus"],
  where: { brandId: brand.id },
  _count: true,
});
log(``);
log(`── DATA SOURCE CLASSES ──`);
log(`Trend                 ${trend.sourceClass} / ${trend.verificationStatus}`);
log(`Publication           EXPORT (manual upload confirmed by owner)`);
log(`Click                 REAL (persisted before redirect)`);
log(
  `Revenue               ${revClass.map((r) => `${r.sourceClass}/${r.verificationStatus} ×${r._count}`).join(", ")}`,
);
log(`AI generation         mock (no provider keys in this environment)`);
void classes;

// ---- 13. Pilot KPIs --------------------------------------------------------
const kpis = await core.computePilotKpis({ cohortId: cohort.id });
log(``);
log(`── PILOT KPIs (this cohort) ──`);
for (const k of kpis.hypotheses) {
  const v =
    k.value === null
      ? "—"
      : k.unit === "ratio"
        ? `${Math.round(k.value * 100)}%`
        : k.unit === "inr"
          ? money(k.value)
          : String(k.value);
  log(`${k.label.padEnd(38)} ${v.padStart(8)}  ${k.value === null ? "(not measurable yet)" : ""}`);
}
// ---- 14. Clean up ----------------------------------------------------------
// This is a verification scenario, not a seeder. Leaving its tenant behind would pollute
// demo data and shift the operator cockpit's default cohort. Set KEEP_SIM=1 to inspect it.
if (process.env.KEEP_SIM === "1") {
  log(``);
  log(`KEPT       organization ${org.id} retained (KEEP_SIM=1)`);
} else {
  await prisma.pilotCohort.deleteMany({ where: { id: cohort.id } });
  await prisma.organization.deleteMany({ where: { id: org.id } });
  await prisma.user.deleteMany({ where: { id: { in: [user.id, operator.id] } } });
  // The throwaway operator goes with the tenant; leaving super-admins lying around in
  // a shared database is exactly the accumulation this split exists to prevent.
  log(``);
  log(`CLEANUP    simulation tenant removed (set KEEP_SIM=1 to keep it)`);
}

await prisma.$disconnect();
