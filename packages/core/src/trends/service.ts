import {
  prisma,
  type DataSourceClass,
  type Prisma,
  type Trend,
  type VerificationStatus,
} from "@growthos/db";
import {
  createTrendProviders,
  CompetitorWatchlistProvider,
  UserSubmittedURLProvider,
  type RawTrend,
  type TrendSourceProvider,
} from "@growthos/integrations";
import { trendClassifyOutput } from "@growthos/ai";
import {
  createLogger,
  DEFAULT_TREND_WEIGHTS,
  evidenceConfidence,
  NotFoundError,
  type TrendStatus,
} from "@growthos/shared";
import { getRouter } from "../context";
import { computeBrandFit, computeVelocities, scoreTrend } from "./scoring";
import { authorizeBrand } from "../tenancy";

const logger = createLogger("trends");

/** Upserts raw trends and their snapshots; returns counts. */
export async function upsertRawTrends(
  raws: RawTrend[],
  now = new Date(),
): Promise<{ found: number; created: number }> {
  let created = 0;
  for (const r of raws) {
    const where = {
      sourceProvider_sourceExternalId: {
        sourceProvider: r.provider,
        sourceExternalId: r.externalId,
      },
    };
    const existing = await prisma.trend.findUnique({ where });
    const data: Prisma.TrendUncheckedCreateInput = {
      organizationId: r.organizationId ?? null,
      sourceProvider: r.provider,
      sourceClass: (r.sourceClass ?? "CURATED") as DataSourceClass,
      verificationStatus: (r.verificationStatus ?? "UNVERIFIED") as VerificationStatus,
      fetchedAt: r.fetchedAt ?? now,
      sourcePlatform: r.platform,
      sourceUrl: r.sourceUrl,
      sourceExternalId: r.externalId,
      sourceCreator: r.creator,
      sourceCreatorFollowers: r.creatorFollowers ?? 0,
      title: r.title,
      description: r.description ?? "",
      transcript: r.transcript ?? "",
      hook: r.hook ?? r.title,
      format: r.format ?? "TEMPLATE_REEL",
      category: r.category ?? "general",
      subCategory: r.subCategory ?? "",
      industries: r.industries ?? [],
      language: r.language ?? "en",
      region: r.region ?? "Pan-India",
      city: r.city,
      audio: r.audio,
      hashtags: r.hashtags ?? [],
      publishedAt: r.publishedAt,
      thumbnailUrl: r.thumbnailUrl,
      views: r.metrics.views,
      likes: r.metrics.likes,
      comments: r.metrics.comments,
      shares: r.metrics.shares,
      saves: r.metrics.saves,
    };
    const trend = existing
      ? await prisma.trend.update({
          where,
          data: {
            views: data.views,
            likes: data.likes,
            comments: data.comments,
            shares: data.shares,
            saves: data.saves,
            isActive: true,
          },
        })
      : await prisma.trend.create({ data });
    if (!existing) created++;
    if (!existing && r.previousSnapshot)
      await prisma.trendSnapshot.create({
        data: {
          trendId: trend.id,
          capturedAt: r.previousSnapshot.capturedAt,
          views: r.previousSnapshot.views,
          likes: r.previousSnapshot.likes,
          comments: r.previousSnapshot.comments,
          shares: r.previousSnapshot.shares,
          saves: r.previousSnapshot.saves,
        },
      });
    await prisma.trendSnapshot.create({
      data: {
        trendId: trend.id,
        capturedAt: now,
        views: r.metrics.views,
        likes: r.metrics.likes,
        comments: r.metrics.comments,
        shares: r.metrics.shares,
        saves: r.metrics.saves,
      },
    });
  }
  return { found: raws.length, created };
}

/** Classifies (cheap model) any trend lacking industries/category, then scores it. */
export async function classifyAndScoreTrend(
  trendId: string,
  organizationId?: string,
  now = new Date(),
): Promise<Trend> {
  const trend = await prisma.trend.findUniqueOrThrow({
    where: { id: trendId },
    include: { snapshots: { orderBy: { capturedAt: "desc" }, take: 2 } },
  });
  let industries = trend.industries;
  let category = trend.category;
  let commercial = trend.commercialIntentScore;
  let safety = trend.brandSafetyScore;
  let adaptability = trend.adaptabilityScore;
  let language = trend.language;
  const needsClassification =
    industries.length === 0 ||
    trend.scoreBreakdown === null ||
    Object.keys(trend.scoreBreakdown as object).length === 0;
  if (needsClassification) {
    // Classification enriches a trend; it must never be the reason a curated trend fails.
    // Curation is the pilot's primary trend source and a human supplied every field already,
    // so a provider outage degrades the scoring inputs rather than losing the trend (§52).
    try {
      const res = await getRouter().runLLM({
        task: "trend_classify",
        input: {
          title: trend.title,
          description: trend.description,
          hashtags: trend.hashtags,
          transcript: trend.transcript,
        },
        system:
          "You classify Indian social media trends. Return JSON with category, subCategory, industries (from: beauty, salon, fashion, restaurant, fitness, d2c, saas, agency, education, realestate, healthcare), language (en|hi|hinglish|ta|te|bn|mr|gu|kn|ml|pa), hookType, commercialIntent (0-1), brandSafety (0-1), adaptability (0-1).",
        prompt: JSON.stringify({
          title: trend.title,
          description: trend.description,
          hashtags: trend.hashtags,
          transcript: trend.transcript.slice(0, 2000),
        }),
        schema: trendClassifyOutput,
        ctx: { organizationId: organizationId ?? trend.organizationId ?? "system" },
      });
      // A curator's explicit industries always win over model classification.
      if (industries.length === 0) industries = res.data.industries;
      if (category === "general") category = res.data.category;
      commercial = res.data.commercialIntent * 100;
      safety = res.data.brandSafety * 100;
      adaptability = res.data.adaptability * 100;
      if (trend.language === "en" && res.data.language !== "en") language = res.data.language;
      if (!trend.subCategory)
        await prisma.trend.update({
          where: { id: trendId },
          data: { subCategory: res.data.hookType.toLowerCase() },
        });
    } catch (err) {
      // Fall back to what the curator actually told us. Scores stay computable from the
      // metrics and freshness, which need no model at all.
      if (industries.length === 0 && trend.niche) industries = [trend.niche];
      logger.warn("trend classification unavailable, using curator-supplied values", {
        trendId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  const velocities = computeVelocities(trend.snapshots, trend.publishedAt, now);
  const niche = Math.min(100, 40 + industries.length * 12);
  const regional = trend.city ? 85 : trend.region === "Pan-India" ? 65 : 75;
  const scores = scoreTrend(
    {
      views: trend.views,
      likes: trend.likes,
      comments: trend.comments,
      shares: trend.shares,
      saves: trend.saves,
      publishedAt: trend.publishedAt,
      velocities,
      nicheRelevance: niche,
      regionalRelevance: regional,
      commercialIntent: commercial,
      brandSafety: safety,
      adaptability,
      creatorFollowers: trend.sourceCreatorFollowers,
    },
    DEFAULT_TREND_WEIGHTS,
    now,
  );
  const snapshotCount = await prisma.trendSnapshot.count({ where: { trendId } });
  const confidence = evidenceConfidence({
    sourceClass: trend.sourceClass,
    verificationStatus: trend.verificationStatus,
    snapshotCount,
    ageHours: (now.getTime() - trend.publishedAt.getTime()) / 36e5,
  });
  return prisma.trend.update({
    where: { id: trendId },
    data: {
      industries,
      category,
      confidence,
      language,
      ...velocities,
      engagementRate: scores.engagementRate,
      freshnessScore: scores.freshnessScore,
      velocityScore: scores.velocityScore,
      nicheRelevanceScore: niche,
      regionalRelevanceScore: regional,
      commercialIntentScore: commercial,
      brandSafetyScore: safety,
      adaptabilityScore: adaptability,
      saturationScore: scores.saturationScore,
      overallTrendScore: scores.overallTrendScore,
      trendStatus: scores.trendStatus as TrendStatus,
      scoreBreakdown: scores.breakdown,
    },
  });
}

export async function scoreAllTrends(organizationId?: string, now = new Date()): Promise<number> {
  const trends = await prisma.trend.findMany({
    where: {
      isActive: true,
      OR: [{ organizationId: null }, ...(organizationId ? [{ organizationId }] : [])],
    },
    select: { id: true },
  });
  for (const t of trends) await classifyAndScoreTrend(t.id, organizationId, now);
  return trends.length;
}

/** Runs every available provider and records an ingestion run per provider. */
export async function ingestTrends(
  opts: {
    providers?: TrendSourceProvider[];
    organizationId?: string;
    industries?: string[];
    now?: Date;
  } = {},
) {
  const providers = (opts.providers ?? createTrendProviders()).filter(
    (p) =>
      p.isAvailable() &&
      !(p instanceof CompetitorWatchlistProvider) &&
      !(p instanceof UserSubmittedURLProvider),
  );
  const results: {
    provider: string;
    status: string;
    found: number;
    created: number;
    error?: string;
  }[] = [];
  for (const p of providers) {
    const run = await prisma.trendIngestionRun.create({ data: { provider: p.name } });
    try {
      const raws = await p.fetchTrends({ industries: opts.industries, since: opts.now });
      const { found, created } = await upsertRawTrends(raws, opts.now);
      await prisma.trendIngestionRun.update({
        where: { id: run.id },
        data: { status: "SUCCESS", itemsFound: found, itemsNew: created, finishedAt: new Date() },
      });
      results.push({ provider: p.name, status: "SUCCESS", found, created });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.trendIngestionRun.update({
        where: { id: run.id },
        data: { status: "FAILED", error: message, finishedAt: new Date() },
      });
      results.push({ provider: p.name, status: "FAILED", found: 0, created: 0, error: message });
    }
  }
  await scoreAllTrends(opts.organizationId, opts.now);
  return results;
}

/** Brand-specific relevance for all active trends. */
export async function scoreTrendsForBrand(brandId: string): Promise<number> {
  const brand = await prisma.brand.findUniqueOrThrow({
    where: { id: brandId },
    include: { brain: true },
  });
  const trends = await prisma.trend.findMany({
    where: {
      isActive: true,
      OR: [{ organizationId: null }, { organizationId: brand.organizationId }],
    },
  });
  const brain = brand.brain;
  const products = (brain?.products as { name: string }[] | undefined) ?? [];
  const keywords = [
    ...(brain?.vocabulary ?? []),
    ...products.map((p) => p.name),
    ...(brain?.usps ?? []),
  ].map((k) => k.toLowerCase());
  for (const t of trends) {
    const fit = computeBrandFit({
      trendIndustries: t.industries,
      trendCategory: t.category,
      trendRegion: t.region,
      trendCity: t.city,
      trendLanguage: t.language,
      trendCommercialIntent: t.commercialIntentScore,
      trendHashtags: t.hashtags,
      brandIndustry: brand.industry,
      brandRegion: brand.region,
      brandCity: brand.city,
      brandLanguages: brain?.languages ?? [brand.primaryLanguage],
      brandKeywords: keywords,
      brandObjectives: brain?.contentObjectives ?? [],
    });
    await prisma.trendBrandScore.upsert({
      where: { trendId_brandId: { trendId: t.id, brandId } },
      update: { ...fit, computedAt: new Date() },
      create: { trendId: t.id, brandId, ...fit },
    });
  }
  return trends.length;
}

export interface TrendListFilters {
  status?: TrendStatus;
  platform?: "INSTAGRAM" | "YOUTUBE";
  language?: string;
  category?: string;
  search?: string;
  sort?: "score" | "fit" | "velocity" | "fresh";
  limit?: number;
}

export async function listTrendsForBrand(
  userId: string,
  brandId: string,
  filters: TrendListFilters = {},
) {
  const ctx = await authorizeBrand(userId, brandId, "trend:read");
  const where: Prisma.TrendWhereInput = {
    isActive: true,
    OR: [{ organizationId: null }, { organizationId: ctx.organizationId }],
    ...(filters.status ? { trendStatus: filters.status } : {}),
    ...(filters.platform ? { sourcePlatform: filters.platform } : {}),
    ...(filters.language ? { language: filters.language } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.search
      ? { title: { contains: filters.search, mode: "insensitive" as const } }
      : {}),
  };
  const trends = await prisma.trend.findMany({
    where,
    include: { brandScores: { where: { brandId } } },
    take: filters.limit ?? 60,
    orderBy:
      filters.sort === "velocity"
        ? { velocityScore: "desc" }
        : filters.sort === "fresh"
          ? { publishedAt: "desc" }
          : { overallTrendScore: "desc" },
  });
  const rows = trends.map((t) => ({
    ...t,
    brandFit: t.brandScores[0] ?? null,
    brandScores: undefined,
  }));
  if (filters.sort === "fit")
    rows.sort((a, b) => (b.brandFit?.overall ?? 0) - (a.brandFit?.overall ?? 0));
  return rows;
}

export async function getTrendForBrand(userId: string, brandId: string, trendId: string) {
  const ctx = await authorizeBrand(userId, brandId, "trend:read");
  const t = await prisma.trend.findFirst({
    where: { id: trendId, OR: [{ organizationId: null }, { organizationId: ctx.organizationId }] },
    include: {
      brandScores: { where: { brandId } },
      snapshots: { orderBy: { capturedAt: "asc" } },
      opportunities: { where: { brandId }, orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!t) throw new NotFoundError("Trend not found");
  return { ...t, brandFit: t.brandScores[0] ?? null };
}

export async function submitTrendUrl(userId: string, brandId: string, url: string, note?: string) {
  const ctx = await authorizeBrand(userId, brandId, "trend:submit");
  const raws = await new UserSubmittedURLProvider().fetchTrends({
    context: { url, note, organizationId: ctx.organizationId },
  });
  await upsertRawTrends(raws);
  const trend = await prisma.trend.findUniqueOrThrow({
    where: {
      sourceProvider_sourceExternalId: {
        sourceProvider: "USER_URL",
        sourceExternalId: raws[0]!.externalId,
      },
    },
  });
  await classifyAndScoreTrend(trend.id, ctx.organizationId);
  await scoreTrendsForBrand(brandId);
  return prisma.trend.findUniqueOrThrow({ where: { id: trend.id } });
}
