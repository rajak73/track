import { prisma } from "@growthos/db";
import { createBrand, updateBrandBrain } from "../brand-brain";
import { upsertCreatorProfile, setContentPillars } from "../creator-profile";
import { generateOpportunities, decideOpportunity } from "../opportunities";
import { generatePreview, generateFinal } from "../content/generation";
import { processPublication } from "../content/publishing";
import { scheduleContent } from "../content/service";
import { syncPerformanceRecord } from "../performance";
import { scoreTrendsForBrand } from "../trends/service";

/**
 * Creator demo workspace (§43).
 *
 * A tech creator with pillars, ideas she has and has not decided on, one Reel already rendered,
 * two posts published and numbers against them — enough that every Creator surface has something
 * real-shaped to show without a single fabricated claim.
 *
 * Every metric here is written with sourceClass SYNTHETIC, never USER_SUPPLIED. The distinction
 * matters: USER_SUPPLIED means a person typed it, and nobody typed these. A demo workspace that
 * labelled its invented numbers as the creator's own entries would be teaching the product to lie
 * in exactly the way the provenance system exists to prevent.
 */

const PILLARS = [
  {
    key: "TUTORIAL" as const,
    name: "Tutorial",
    description: "Show the steps, in order, on screen.",
  },
  {
    key: "EDUCATIONAL" as const,
    name: "Educational",
    description: "One thing about React they did not know.",
  },
  {
    key: "OPINION" as const,
    name: "Opinion",
    description: "A clear position on how juniors should learn.",
  },
  {
    key: "PERSONAL_EXPERIENCE" as const,
    name: "Personal experience",
    description: "What I actually tried, and what happened.",
  },
];

/** Invented reach for the demo. Shaped like a small account's real numbers, not a viral one. */
const DEMO_METRICS = [
  { views: 8420, likes: 612, comments: 47, shares: 88, saves: 210, follows: 96, subs: 0 },
  { views: 3180, likes: 214, comments: 19, shares: 26, saves: 71, follows: 31, subs: 12 },
];

function daysAgo(n: number, hour = 19): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/**
 * Creator-relevant trends for the demo pool.
 *
 * The seeded business trends are beauty, food and fitness — a tech creator scored against them
 * gets ideas about monsoon skincare, which is a fair demonstration of the scorer working and a
 * terrible demonstration of the product. These are the same shape as any other CURATED trend and
 * go through the same scorer; there is no creator-specific trend architecture, only creator
 * material in the pool.
 */
const CREATOR_TRENDS = [
  {
    title: "One-take screen recording explainers, no face",
    hook: "Nobody tells you this about useEffect",
    description:
      "Short screen recordings with voiceover, one idea per video, no talking head. Rising among Indian dev creators.",
    category: "tech",
    subCategory: "developer",
    industries: ["tech", "education", "other"],
    format: "TEMPLATE_REEL",
    views: 412_000,
    likes: 38_400,
  },
  {
    title: "The mistake I made in my first dev job",
    hook: "I broke production in week two",
    description: "Personal-story format about early-career mistakes, told plainly. Strong saves.",
    category: "tech",
    subCategory: "career",
    industries: ["tech", "career", "education", "other"],
    format: "TALKING_HEAD",
    views: 286_000,
    likes: 31_900,
  },
  {
    title: "Three things in five seconds each",
    hook: "Three TypeScript tricks in fifteen seconds",
    description: "Tight list format with hard cuts. Works because it promises and delivers fast.",
    category: "tech",
    subCategory: "tips",
    industries: ["tech", "education", "other"],
    format: "TEMPLATE_REEL",
    views: 190_000,
    likes: 17_200,
  },
  {
    title: "Before and after refactor, side by side",
    hook: "Same feature, forty fewer lines",
    description: "Split-screen code comparison with a voiceover explaining the why.",
    category: "tech",
    subCategory: "developer",
    industries: ["tech", "other"],
    format: "TEMPLATE_REEL",
    views: 154_000,
    likes: 12_800,
  },
  {
    title: "Answering the comment everyone left",
    hook: "You all asked the same thing",
    description: "Reaction format responding to a recurring question from the last video.",
    category: "tech",
    subCategory: "community",
    industries: ["tech", "education", "other"],
    format: "TALKING_HEAD",
    views: 98_000,
    likes: 9_100,
  },
];

/** Adds the creator trends to the shared pool and scores them like any other. */
async function seedCreatorTrends(brandId: string) {
  for (const [i, t] of CREATOR_TRENDS.entries()) {
    await prisma.trend.create({
      data: {
        sourceProvider: "MANUAL",
        sourcePlatform: "INSTAGRAM",
        sourceCreator: "demo_pool",
        title: t.title,
        description: t.description,
        hook: t.hook,
        format: t.format,
        category: t.category,
        subCategory: t.subCategory,
        industries: t.industries,
        language: "en",
        region: "Pan-India",
        publishedAt: daysAgo(2 + i),
        views: t.views,
        likes: t.likes,
        comments: Math.round(t.likes * 0.06),
        shares: Math.round(t.likes * 0.11),
        saves: Math.round(t.likes * 0.34),
        engagementRate: t.likes / t.views,
        trendStatus: i < 2 ? "RISING" : "EMERGING",
        sourceClass: "SYNTHETIC",
        isActive: true,
      },
    });
  }
  await scoreTrendsForBrand(brandId);
}

export async function seedCreatorDemo(input: {
  ownerId: string;
  editorId: string;
  organizationId: string;
}) {
  const { ownerId, editorId, organizationId } = input;

  const brand = await createBrand({
    userId: ownerId,
    organizationId,
    name: "Ananya Codes",
    mode: "CREATOR",
    // A creator sells nothing, so there is no vertical pack that describes them.
    industry: "other",
    vertical: "OTHER",
    city: "Bengaluru",
    instagramHandle: "ananyacodes",
    primaryLanguage: "en",
    isDemo: true,
  });

  await updateBrandBrain(ownerId, brand.id, {
    brandName: "Ananya Codes",
    brandDescription:
      "Short, practical React and TypeScript explainers for engineers in their first job.",
    industry: "other",
    location: "Bengaluru",
    languages: ["en", "hinglish"],
    targetAudiences: ["Engineering students", "Developers in their first two years"],
    brandVoice: "Direct, warm, no hype. Explains the why before the how.",
    brandTone: ["clear", "encouraging"],
    contentObjectives: ["AWARENESS", "ENGAGEMENT", "FOLLOWERS"],
    // A creator's claim safety is the same machinery as a business's, pointed at different lies.
    brandSafetyRules: [
      "Never promise a salary, a job or an interview outcome.",
      "Never claim a tool is sponsored unless it actually is.",
    ],
  });

  await upsertCreatorProfile(brand.id, {
    displayName: "Ananya Codes",
    handle: "ananyacodes",
    niche: "TECHNOLOGY",
    subNiche: "React and TypeScript for first-job engineers",
    primaryPlatform: "INSTAGRAM",
    secondaryPlatforms: ["YOUTUBE"],
    audienceDescription:
      "Engineering students and juniors in their first two years, mostly watching on a phone at night.",
    goals: ["GROW_FOLLOWERS", "IMPROVE_ENGAGEMENT", "POST_CONSISTENTLY"],
    postingFrequency: "TWICE_A_WEEK",
    preferredCta: "FOLLOW",
    contentStyle: "Screen recording with voiceover, fast cuts, no face on camera.",
  });

  await setContentPillars(
    brand.id,
    PILLARS.map((p, i) => ({ ...p, priority: PILLARS.length - i })),
  );

  // Social accounts so the export-first publish path has somewhere to point. Demo providers,
  // never a real connection — the Connections page reads provider state, not these rows.
  await prisma.socialAccount.createMany({
    data: [
      {
        brandId: brand.id,
        platform: "INSTAGRAM",
        handle: "ananyacodes",
        externalId: `demo_ig_${brand.id}`,
        status: "CONNECTED",
        providerKind: "MOCK",
      },
      {
        brandId: brand.id,
        platform: "YOUTUBE",
        handle: "AnanyaCodes",
        externalId: `demo_yt_${brand.id}`,
        status: "CONNECTED",
        providerKind: "MOCK",
      },
    ],
    skipDuplicates: true,
  });

  // Creator material in the shared trend pool, then score it for this brand — the same
  // path any trend takes.
  await seedCreatorTrends(brand.id);

  const opportunities = await generateOpportunities(brand.id, { limit: 7 });

  // Two approved and taken through generation, one rejected (so the decision history the
  // recommender reads is not uniformly positive), the rest left proposed for the Ideas screen.
  const approved = [];
  for (const [i, o] of opportunities.entries()) {
    if (i < 3) {
      approved.push(await decideOpportunity(ownerId, brand.id, o.id, { decision: "APPROVE" }));
    } else if (i === 3) {
      await decideOpportunity(ownerId, brand.id, o.id, {
        decision: "REJECT",
        rejectionReason: "NOT_MY_BRAND",
        note: "Too close to a trend I would not actually make.",
      });
    }
  }

  const accounts = await prisma.socialAccount.findMany({ where: { brandId: brand.id } });
  const ig = accounts.find((a) => a.platform === "INSTAGRAM")!;

  const items = [];
  for (const o of approved) {
    const { item } = await generatePreview(o.id, { userId: editorId });
    items.push(item);
  }
  // The first two get a finished render; the third stays a draft awaiting approval, which is what
  // the "drafts waiting" nudge on Home needs to have something to point at.
  for (const item of items.slice(0, 2)) await generateFinal(item.id, { userId: editorId });

  for (const [index, item] of items.slice(0, 2).entries()) {
    const publishedAt = daysAgo(3 + index * 5);
    const sched = await scheduleContent(ownerId, brand.id, item.id, {
      scheduledAt: publishedAt,
      timezone: "Asia/Kolkata",
      socialAccountIds: [ig.id],
    });
    for (const p of sched.publications) {
      const pub = await processPublication(p.id);
      await prisma.publication.update({
        where: { id: pub.id },
        data: { publishedAt, createdAt: publishedAt, scheduledFor: publishedAt },
      });
      // Replace whatever the mock publisher invented with one clearly-demo snapshot, so the
      // page shows a coherent story rather than two competing sets of made-up numbers.
      await prisma.postMetricSnapshot.deleteMany({ where: { publicationId: pub.id } });
      const m = DEMO_METRICS[index]!;
      await prisma.postMetricSnapshot.create({
        data: {
          publicationId: pub.id,
          capturedAt: publishedAt,
          views: m.views,
          likes: m.likes,
          comments: m.comments,
          shares: m.shares,
          saves: m.saves,
          followsGained: m.follows,
          subscribersGained: m.subs,
          profileVisits: Math.round(m.views * 0.04),
          sourceClass: "SYNTHETIC",
        },
      });
      await syncPerformanceRecord(pub.id);
    }
    await prisma.contentItem.update({
      where: { id: item.id },
      data: { publishedAt, createdAt: daysAgo(5 + index * 5), status: "PUBLISHED" },
    });
  }

  return { brand, opportunities: opportunities.length, published: 2 };
}
