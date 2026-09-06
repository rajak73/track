import { prisma, type Platform, type Prisma } from "@growthos/db";
import { deriveCompetitorInsights } from "@growthos/analytics";
import { hashString } from "@growthos/ai";
import { authorizeBrand } from "./tenancy";

const FORMATS = ["TEMPLATE_REEL", "VOICEOVER_REEL", "CAROUSEL", "IMAGE", "PRODUCT_REEL", "MEME"];
const HOOKS = ["TRANSFORMATION", "CURIOSITY", "POV", "MISTAKES", "COMPARISON", "STORY"];
const THEMES: Record<string, string[]> = {
  beauty: ["transformation", "education", "testimonial", "offer", "routine"],
  salon: ["transformation", "testimonial", "offer", "behind-the-scenes"],
  restaurant: ["menu", "behind-the-scenes", "offer", "testimonial", "asmr"],
  fitness: ["transformation", "education", "testimonial", "motivation"],
  d2c: ["product", "education", "unboxing", "offer", "testimonial"],
  saas: ["tutorial", "founder", "customer-story", "feature", "meme"],
};

/** Without Graph/Business Discovery credentials, competitor posts are synthesized deterministically from the handle. */
export function synthesizeCompetitorPosts(
  handle: string,
  industry: string,
  days = 60,
  now = new Date(),
) {
  const seed = hashString(handle);
  const themes = THEMES[industry] ?? THEMES.d2c!;
  const count = 12 + (seed % 10);
  const preferredFormat = FORMATS[seed % FORMATS.length]!;
  const preferredHook = HOOKS[(seed >>> 3) % HOOKS.length]!;
  const posts = [];
  for (let i = 0; i < count; i++) {
    const s = hashString(`${handle}:${i}`);
    const daysAgo = Math.floor((i / count) * days) + (s % 3);
    const recent = daysAgo < 30;
    const format =
      s % 3 === 0
        ? FORMATS[s % FORMATS.length]!
        : recent
          ? preferredFormat
          : FORMATS[(s >>> 2) % FORMATS.length]!;
    const hookType = s % 4 === 0 ? HOOKS[s % HOOKS.length]! : preferredHook;
    const theme = themes[s % themes.length]!;
    const base = 2000 + (s % 40000);
    const views = format.includes("REEL") ? base * 3 : base;
    posts.push({
      externalId: `${handle}-${i}`,
      url: `https://instagram.com/p/${handle.replace("@", "")}${i}`,
      format,
      hookType,
      theme,
      caption: `${hookType === "POV" ? "POV: " : ""}${theme} post ${i + 1} from ${handle} #${theme} #${industry}`,
      language: s % 5 === 0 ? "hinglish" : "en",
      publishedAt: new Date(now.getTime() - daysAgo * 864e5),
      views,
      likes: Math.round(views * (0.03 + (s % 7) / 100)),
      comments: Math.round(views * 0.002),
      shares: Math.round(views * 0.004),
    });
  }
  return posts;
}

export async function addCompetitor(
  userId: string,
  brandId: string,
  input: { name: string; platform: Platform; handle: string; url?: string },
) {
  const ctx = await authorizeBrand(userId, brandId, "competitor:manage");
  const handle = input.handle.startsWith("@") ? input.handle : `@${input.handle}`;
  const competitor = await prisma.competitor.upsert({
    where: { brandId_platform_handle: { brandId, platform: input.platform, handle } },
    update: { name: input.name, url: input.url || null },
    create: {
      brandId,
      name: input.name,
      platform: input.platform,
      handle,
      url: input.url || null,
      followers: 5000 + (hashString(handle) % 250000),
    },
  });
  await syncCompetitorPosts(competitor.id, ctx.brand.industry);
  await refreshCompetitorInsights(brandId);
  return competitor;
}

export async function syncCompetitorPosts(competitorId: string, industry: string) {
  const c = await prisma.competitor.findUniqueOrThrow({ where: { id: competitorId } });
  const posts = synthesizeCompetitorPosts(c.handle, industry);
  for (const p of posts) {
    const existing = await prisma.competitorPost.findFirst({
      where: { competitorId, externalId: p.externalId },
    });
    if (existing)
      await prisma.competitorPost.update({
        where: { id: existing.id },
        data: { views: p.views, likes: p.likes, comments: p.comments, shares: p.shares },
      });
    else await prisma.competitorPost.create({ data: { competitorId, ...p } });
  }
  await prisma.competitor.update({ where: { id: competitorId }, data: { lastSyncAt: new Date() } });
  return posts.length;
}

export async function refreshCompetitorInsights(brandId: string) {
  const competitors = await prisma.competitor.findMany({
    where: { brandId },
    include: { posts: true },
  });
  const rows = competitors.flatMap((c) =>
    c.posts.map((p) => ({
      competitorName: c.name,
      format: p.format,
      hookType: p.hookType,
      theme: p.theme,
      publishedAt: p.publishedAt,
      views: p.views,
      likes: p.likes,
      comments: p.comments,
      shares: p.shares,
    })),
  );
  const brandFormats = (
    await prisma.contentItem.findMany({
      where: { brandId, status: "PUBLISHED" },
      select: { format: true },
      distinct: ["format"],
    })
  ).map((c) => c.format);
  const drafts = deriveCompetitorInsights(rows, brandFormats);
  await prisma.competitorInsight.deleteMany({ where: { brandId } });
  if (drafts.length)
    await prisma.competitorInsight.createMany({
      data: drafts.map((d) => ({
        brandId,
        kind: d.kind,
        title: d.title,
        description: d.description,
        evidence: d.evidence as Prisma.InputJsonValue,
        score: d.score,
      })),
    });
  return drafts.length;
}

export async function removeCompetitor(userId: string, brandId: string, competitorId: string) {
  await authorizeBrand(userId, brandId, "competitor:manage");
  await prisma.competitor.deleteMany({ where: { id: competitorId, brandId } });
  await refreshCompetitorInsights(brandId);
}

export async function getCompetitorIntelligence(userId: string, brandId: string) {
  await authorizeBrand(userId, brandId, "brand:read");
  const competitors = await prisma.competitor.findMany({
    where: { brandId },
    include: { posts: { orderBy: { publishedAt: "desc" } } },
    orderBy: { createdAt: "asc" },
  });
  const insights = await prisma.competitorInsight.findMany({
    where: { brandId },
    orderBy: { score: "desc" },
  });
  const summary = competitors.map((c) => {
    const last30 = c.posts.filter((p) => Date.now() - p.publishedAt.getTime() < 30 * 864e5);
    const fmt = new Map<string, number>();
    for (const p of c.posts) fmt.set(p.format, (fmt.get(p.format) ?? 0) + 1);
    const topFormat = [...fmt].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "-";
    const avgEng = c.posts.length
      ? Math.round(
          c.posts.reduce((a, p) => a + p.likes + p.comments + p.shares, 0) / c.posts.length,
        )
      : 0;
    return {
      id: c.id,
      name: c.name,
      handle: c.handle,
      platform: c.platform,
      followers: c.followers,
      postsPerWeek: Math.round((last30.length / 4.3) * 10) / 10,
      topFormat,
      avgEngagement: avgEng,
      lastSyncAt: c.lastSyncAt,
      recentPosts: c.posts.slice(0, 6),
    };
  });
  return { competitors: summary, insights };
}
