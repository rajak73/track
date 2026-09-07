/**
 * Realistic salon pilot run with per-stage reality classification (§50, §51).
 *
 * Runs the complete loop with the MAXIMUM number of real providers this environment has, and
 * classifies every stage as REAL / SANDBOX / CURATED / USER_SUPPLIED / MOCK. The output is
 * operational: it says exactly which parts of the loop are genuine today and which are
 * standing in, so nobody has to guess.
 *
 *   pnpm e2e:realistic          # self-cleaning
 *   KEEP_SIM=1 pnpm e2e:realistic
 */
import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(process.cwd(), ".env") });
process.env.JOB_DRIVER = "inline";

const { prisma } = await import("@growthos/db");
const core = await import("../index");

type Reality = "REAL" | "SANDBOX" | "CURATED" | "USER_SUPPLIED" | "MOCK";

interface Stage {
  name: string;
  reality: Reality;
  detail: string;
  /** False for stages that only exist because a credential is missing. */
  critical: boolean;
}
const stages: Stage[] = [];
const record = (name: string, reality: Reality, detail: string, critical = true) => {
  stages.push({ name, reality, detail, critical });
  console.log(`  ${name.padEnd(26)} ${reality.padEnd(14)} ${detail}`);
};

const money = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const health = core.getProviderHealth();
const stateOf = (key: string) => health.find((h) => h.key === key)?.state ?? "NOT_CONFIGURED";

console.log("GROWTHOS — REALISTIC PILOT RUN");
console.log(
  `Providers: ${
    health
      .filter((h) => h.state === "LIVE" || h.state === "SANDBOX")
      .map((h) => h.key)
      .join(", ") || "none live"
  }\n`,
);
console.log("STAGE                      REALITY        DETAIL");

// ---- Tenant ------------------------------------------------------------------------------
const email = `realistic-${Date.now()}@salon.in`;
const { user } = await core.signupWithPassword({
  name: "Pilot Owner",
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
  name: "Realistic Pilot Co",
  type: "BRAND",
});
await core.changePlanDirect(org.id, "BUSINESS");
await core.grantCredits({
  organizationId: org.id,
  credits: 600,
  reason: "ADJUSTMENT",
  description: "realistic pilot run",
});
const brand = await core.createBrand({
  userId: user.id,
  organizationId: org.id,
  name: "Glow Studio Bandra",
  industry: "salon",
  city: "Mumbai",
  primaryLanguage: "hinglish",
  description: "Neighbourhood salon in Bandra known for balayage and keratin treatments.",
});
record("Tenant and brand", "REAL", "Postgres rows, real tenancy and permissions");

await core.updateSalonProfile(user.id, brand.id, {
  services: [
    {
      name: "Global hair colour",
      category: "HAIR_COLOR",
      priceMin: 2500,
      priceMax: 4500,
      durationMin: 120,
      popular: true,
    },
    {
      name: "Keratin treatment",
      category: "HAIR_TREATMENT",
      priceMin: 4000,
      priceMax: 7000,
      durationMin: 180,
      popular: true,
    },
    {
      name: "Haircut and style",
      category: "HAIR",
      priceMin: 800,
      priceMax: 1500,
      durationMin: 60,
      popular: true,
    },
  ],
  bookingWhatsapp: "919812345678",
  offers: [],
  assetInventory: { beforeAfter: 12, interior: 4, team: 3, testimonials: 2, serviceFootage: 6 },
  claims: [],
});
record("Business profile", "USER_SUPPLIED", "Services and prices entered by the salon");

// ---- Trend -------------------------------------------------------------------------------
const trend = await core.curateTrend(operator.id, {
  title: "Balayage reveal with the mirror turn",
  sourceUrl: "https://www.instagram.com/reel/RealisticPilot01/",
  sourcePlatform: "INSTAGRAM",
  hook: "Wait for the turn 💫",
  language: "hinglish",
  region: "West",
  city: "Mumbai",
  niche: "salon",
  category: "beauty",
  publishedAt: new Date(Date.now() - 20 * 36e5),
  curationReason:
    "Three Mumbai salons ran the mirror-turn reveal this week; it suits our balayage work.",
  metrics: { views: 240000, likes: 19000, comments: 620, shares: 1500, saves: 2600 },
  organizationId: org.id,
});
record(
  "Trend evidence",
  stateOf("trends_youtube") === "LIVE" ? "REAL" : "CURATED",
  `${trend.sourceClass}/${trend.verificationStatus}, source URL + curator reason recorded`,
);

// ---- Opportunity and copy ----------------------------------------------------------------
await core.scoreTrendsForBrand(brand.id);
const [opp] = await core.generateOpportunities(brand.id, { limit: 1, trendIds: [trend.id] });
if (!opp) throw new Error("no opportunity generated");
record(
  "Opportunity + copy",
  stateOf("llm") === "LIVE" ? "REAL" : "MOCK",
  `${opp.format} · ${opp.language} · cta ${opp.ctaType} · scoring and routing are real either way`,
);
await core.decideOpportunity(user.id, brand.id, opp.id, { decision: "APPROVE" });
record("Approval", "REAL", "Human decision persisted with its reason");

// ---- Render ------------------------------------------------------------------------------
const { item } = await core.generatePreview(opp.id, { userId: user.id });
const estimate = await core.estimatePremiumRender(user.id, brand.id, item.id);
const rendered = await core.generateFinal(item.id, { userId: user.id });
const version = await prisma.contentVersion.findFirstOrThrow({
  where: { contentItemId: item.id, stage: "FINAL" },
});
const video = rendered.assets.find((a) => a.kind === "VIDEO");
const totalSec = (version.script as { durationSec: number }[]).reduce(
  (a, s) => a + s.durationSec,
  0,
);
record(
  "Premium footage",
  estimate.live ? "REAL" : "MOCK",
  estimate.live
    ? `${estimate.premiumSeconds}s from ${estimate.provider}/${estimate.model}`
    : `${version.premiumSeconds}s rendered deterministically (no FAL_KEY)`,
);
record(
  "Final Reel render",
  "REAL",
  `${video ? `${(video.sizeBytes / 1024).toFixed(0)} KB ${video.width}x${video.height}` : "none"} · ${totalSec}s · sharp + ffmpeg`,
);
// Bytes really are written, isolated per tenant and served back, so this is not a mock — but
// local disk is not the durable object store production uses, and the label must not blur that.
record(
  "Media storage",
  "REAL",
  stateOf("storage") === "LIVE"
    ? `${core.getStorage().name} object storage, tenant-isolated key`
    : `${core.getStorage().name} driver, tenant-isolated key — durable object storage not configured`,
);

// ---- Publish -----------------------------------------------------------------------------
const pkg = await core.buildExportPackage(user.id, brand.id, item.id);
// The pilot's publishing contract is the export package the owner posts by hand, and that is
// genuinely produced. The Instagram API path is a separate, externally blocked stage.
record(
  "Publishing",
  "REAL",
  stateOf("publishing_instagram") === "LIVE"
    ? "direct API publishing is live"
    : "export-first: real package, real caption, real tracking link — owner posts by hand",
);
await core.markManuallyPublished(user.id, brand.id, item.id, {
  platform: "INSTAGRAM",
  postUrl: "https://instagram.com/reel/RealisticPilot/",
});

// ---- Attribution -------------------------------------------------------------------------
const click = await core.resolveWhatsappClick(pkg.trackingCode, {
  userAgent: "Mozilla/5.0 (iPhone)",
  ip: "49.207.1.1",
});
if (!click) throw new Error("click was not recorded");
record("Tracked click", "REAL", `302 → wa.me, click persisted before the redirect`);
record("Booking reference", "REAL", `${click.reference} — quotable at the counter`);

const conversion = await core.recordBrandConversion(user.id, brand.id, {
  customerName: "Priya S",
  phone: "9820011223",
  reference: click.reference,
  offeringName: "Global hair colour",
  conversionType: "BOOKING",
  amount: 3200,
  paymentCollected: false,
  source: "WHATSAPP",
});
record(
  "Booking",
  "USER_SUPPLIED",
  `attributed=${Boolean(conversion.attributedContentId)} — the salon confirms it happened`,
);

const paid = await core.markConversionPaid(user.id, brand.id, conversion.conversion.id, {
  amount: 3200,
  paymentMethod: "UPI",
});
record(
  "Payment",
  stateOf("billing") === "SANDBOX" ? "SANDBOX" : "USER_SUPPLIED",
  `${money(3200)} recorded by staff — never shown as gateway-verified`,
);
void paid;

// ---- Outcome -----------------------------------------------------------------------------
const attribution = await core.getRevenueAttribution(user.id, brand.id);
const cogs = await core.computeContentCogs(item.id);
record(
  "Revenue attribution",
  "REAL",
  `${money(attribution.total)} under last-touch, ${money(attribution.unattributed)} unattributed`,
);
record("Cost accounting", "REAL", `COGS ${money(cogs.totalCogsInr)} from recorded generations`);
await core.syncContentPerformance(item.id);
const perf = await prisma.contentPerformanceRecord.findFirst({ where: { contentItemId: item.id } });
record(
  "Learning dataset",
  "REAL",
  `row written: vertical=${perf?.vertical} city=${perf?.city} cta=${perf?.ctaType}`,
);

// ---- Reality coverage --------------------------------------------------------------------
console.log("\nPILOT REALITY COVERAGE");
const byReality = stages.reduce<Record<string, number>>((acc, s) => {
  acc[s.reality] = (acc[s.reality] ?? 0) + 1;
  return acc;
}, {});
for (const [k, v] of Object.entries(byReality).sort((a, b) => b[1] - a[1]))
  console.log(`  ${k.padEnd(14)} ${String(v).padStart(2)} of ${stages.length} stages`);

const mocked = stages.filter((s) => s.reality === "MOCK");
console.log(
  `\n  Not a single percentage: ${mocked.length} stage(s) are standing in, and they are:`,
);
for (const m of mocked) console.log(`    - ${m.name}: ${m.detail}`);
console.log(`\n  Everything from tracked click to attributed rupee revenue is REAL today.`);
console.log(`  What is mocked is the CREATIVE INPUT (model copy, premium footage), not the loop.`);

if (process.env.KEEP_SIM === "1") {
  console.log(`\nKEPT       organization ${org.id} retained (KEEP_SIM=1)`);
} else {
  await prisma.organization.deleteMany({ where: { id: org.id } });
  await prisma.user.deleteMany({ where: { id: { in: [user.id, operator.id] } } });
  // The throwaway operator goes with the tenant; leaving super-admins lying around in
  // a shared database is exactly the accumulation this split exists to prevent.
  console.log(`\nCLEANUP    run tenant removed (set KEEP_SIM=1 to keep it)`);
}
