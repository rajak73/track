import { prisma } from "@growthos/db";
import {
  CREATOR_GOAL_REGISTRY,
  CREATOR_METRIC_SOURCE_LABEL,
  ValidationError,
  creatorMetricSourceFor,
  engagementRate,
  manualMetricsSchema,
  type CreatorGoal,
  type CreatorMetricSource,
  type DataSourceClass,
  type ManualMetricsInput,
} from "@growthos/shared";
import { authorizeBrand } from "./tenancy";
import { syncPerformanceRecord } from "./performance";
import { getCreatorProfile } from "./creator-profile";

/**
 * Creator performance (§20–§25).
 *
 * There is no second analytics pipeline here. A creator's numbers land in the same
 * PostMetricSnapshot the mock and platform publishers write to, carry the same DataSourceClass,
 * and flow into the same ContentPerformanceRecord the business dataset is built from. What this
 * file adds is the manual entry path — because Instagram and YouTube are not connected, and the
 * only honest alternative to a creator typing their own numbers is having none at all.
 *
 * The one rule that must never bend: a number a creator typed is USER_SUPPLIED, and no surface
 * may present it as something a platform reported.
 */

export interface CreatorPostResult {
  publicationId: string;
  contentItemId: string;
  title: string;
  platform: string;
  publishedAt: Date;
  format: string;
  contentPillar: string | null;
  hook: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  followersGained: number;
  subscribersGained: number;
  profileVisits: number;
  engagementRate: number | null;
  source: CreatorMetricSource;
  sourceLabel: string;
  /** True when nobody has supplied numbers yet — an empty state, not a zero result. */
  awaitingMetrics: boolean;
}

export interface CreatorPerformanceSummary {
  postsPublished: number;
  postsWithMetrics: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  followersGained: number;
  subscribersGained: number;
  profileVisits: number;
  engagementRate: number | null;
  /** Which provenance classes contributed, so the page can badge the totals honestly. */
  sources: CreatorMetricSource[];
  /** Posts in the last 28 days versus the creator's stated rhythm. */
  consistency: {
    postsLast28Days: number;
    targetLast28Days: number;
    daysSinceLastPost: number | null;
    onTrack: boolean;
  };
  primaryGoal: { key: CreatorGoal; label: string; metric: string; value: number | null } | null;
}

/** True when this snapshot carries no signal at all — every counter still at zero. */
function isEmptySnapshot(m: {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  followsGained: number;
  subscribersGained: number;
  profileVisits: number;
}): boolean {
  return (
    m.views +
      m.likes +
      m.comments +
      m.shares +
      m.saves +
      m.followsGained +
      m.subscribersGained +
      m.profileVisits ===
    0
  );
}

export async function listCreatorResults(brandId: string): Promise<CreatorPostResult[]> {
  const pubs = await prisma.publication.findMany({
    where: { contentItem: { brandId }, status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    include: {
      metrics: { orderBy: { capturedAt: "desc" }, take: 1 },
      contentItem: {
        include: {
          currentVersion: { select: { hook: true } },
          opportunity: { select: { contentPillarId: true } },
        },
      },
    },
  });
  const pillarIds = [
    ...new Set(
      pubs.map((p) => p.contentItem.opportunity?.contentPillarId).filter((x): x is string => !!x),
    ),
  ];
  const pillars = pillarIds.length
    ? await prisma.contentPillar.findMany({
        where: { id: { in: pillarIds } },
        select: { id: true, name: true },
      })
    : [];
  const pillarName = new Map(pillars.map((p) => [p.id, p.name]));

  return pubs
    .filter((p) => p.publishedAt)
    .map((p) => {
      const m = p.metrics[0];
      const awaiting = !m || isEmptySnapshot(m);
      const source = creatorMetricSourceFor((m?.sourceClass ?? "SYNTHETIC") as DataSourceClass);
      return {
        publicationId: p.id,
        contentItemId: p.contentItemId,
        title: p.contentItem.title,
        platform: p.platform,
        publishedAt: p.publishedAt!,
        format: p.contentItem.format,
        contentPillar: p.contentItem.opportunity?.contentPillarId
          ? (pillarName.get(p.contentItem.opportunity.contentPillarId) ?? null)
          : null,
        hook: p.contentItem.currentVersion?.hook ?? "",
        views: m?.views ?? 0,
        likes: m?.likes ?? 0,
        comments: m?.comments ?? 0,
        shares: m?.shares ?? 0,
        saves: m?.saves ?? 0,
        followersGained: m?.followsGained ?? 0,
        subscribersGained: m?.subscribersGained ?? 0,
        profileVisits: m?.profileVisits ?? 0,
        engagementRate: m
          ? engagementRate({
              views: m.views,
              likes: m.likes,
              comments: m.comments,
              shares: m.shares,
              saves: m.saves,
            })
          : null,
        source,
        sourceLabel: CREATOR_METRIC_SOURCE_LABEL[source],
        awaitingMetrics: awaiting,
      };
    });
}

export async function listCreatorResultsForUser(userId: string, brandId: string) {
  await authorizeBrand(userId, brandId, "analytics:read");
  return listCreatorResults(brandId);
}

export async function getCreatorPerformance(brandId: string): Promise<CreatorPerformanceSummary> {
  const [results, profile] = await Promise.all([
    listCreatorResults(brandId),
    getCreatorProfile(brandId),
  ]);
  const measured = results.filter((r) => !r.awaitingMetrics);
  const sum = (pick: (r: CreatorPostResult) => number) => measured.reduce((a, r) => a + pick(r), 0);

  const views = sum((r) => r.views);
  const likes = sum((r) => r.likes);
  const comments = sum((r) => r.comments);
  const shares = sum((r) => r.shares);
  const saves = sum((r) => r.saves);

  const now = Date.now();
  const last28 = results.filter((r) => now - r.publishedAt.getTime() <= 28 * 864e5).length;
  const target = Math.round((profile?.postsPerWeek ?? 2) * 4);
  const daysSince = results.length
    ? Math.floor((now - results[0]!.publishedAt.getTime()) / 864e5)
    : null;

  const primaryGoalKey = profile?.primaryGoal ?? null;
  const goalValue = (key: CreatorGoal): number | null => {
    switch (CREATOR_GOAL_REGISTRY[key].primaryMetric) {
      case "views":
        return views;
      case "followersGained":
        return sum((r) => r.followersGained);
      case "subscribersGained":
        return sum((r) => r.subscribersGained);
      case "profileVisits":
        return sum((r) => r.profileVisits);
      case "postsPublished":
        return results.length;
      case "engagementRate":
        return engagementRate({ views, likes, comments, shares, saves });
      default:
        return null;
    }
  };

  return {
    postsPublished: results.length,
    postsWithMetrics: measured.length,
    views,
    likes,
    comments,
    shares,
    saves,
    followersGained: sum((r) => r.followersGained),
    subscribersGained: sum((r) => r.subscribersGained),
    profileVisits: sum((r) => r.profileVisits),
    engagementRate: engagementRate({ views, likes, comments, shares, saves }),
    sources: [...new Set(measured.map((r) => r.source))],
    consistency: {
      postsLast28Days: last28,
      targetLast28Days: target,
      daysSinceLastPost: daysSince,
      onTrack: last28 >= target,
    },
    primaryGoal: primaryGoalKey
      ? {
          key: primaryGoalKey,
          label: CREATOR_GOAL_REGISTRY[primaryGoalKey].label,
          metric: CREATOR_GOAL_REGISTRY[primaryGoalKey].primaryMetric,
          value: goalValue(primaryGoalKey),
        }
      : null,
  };
}

export async function getCreatorPerformanceForUser(userId: string, brandId: string) {
  await authorizeBrand(userId, brandId, "analytics:read");
  return getCreatorPerformance(brandId);
}

/**
 * Records numbers the creator read off their own app.
 *
 * Written as a PostMetricSnapshot with sourceClass USER_SUPPLIED — the same table a real
 * platform sync would write to, differing only in provenance. That is what makes the honesty
 * automatic: every aggregate downstream already filters on sourceClass, so nothing has to
 * remember to treat these differently.
 */
export async function recordManualMetrics(
  userId: string,
  brandId: string,
  publicationId: string,
  input: ManualMetricsInput,
) {
  await authorizeBrand(userId, brandId, "performance:record");
  const parsed = manualMetricsSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? "Those numbers are not valid");
  }
  const m = parsed.data;
  const pub = await prisma.publication.findFirst({
    where: { id: publicationId, contentItem: { brandId } },
    select: { id: true, status: true },
  });
  if (!pub) throw new ValidationError("That post does not belong to this profile");
  if (pub.status !== "PUBLISHED") {
    throw new ValidationError("Add results after the post is marked published");
  }
  // Engagement above reach is a typo, not a viral post, and letting it through would poison
  // every rate the learning loop computes afterwards.
  const interactions = m.likes + m.comments + m.shares + m.saves;
  if (m.views > 0 && interactions > m.views * 5) {
    throw new ValidationError(
      "Those interactions are far above the view count — check the numbers before saving",
    );
  }

  await prisma.postMetricSnapshot.create({
    data: {
      publicationId,
      views: m.views,
      likes: m.likes,
      comments: m.comments,
      shares: m.shares,
      saves: m.saves,
      profileVisits: m.profileVisits,
      followsGained: m.followersGained,
      subscribersGained: m.subscribersGained,
      sourceClass: "USER_SUPPLIED",
    },
  });
  if (m.postUrl) {
    await prisma.publication.update({
      where: { id: publicationId },
      data: { externalUrl: m.postUrl },
    });
  }
  await syncPerformanceRecord(publicationId);
  return { ok: true as const, source: "USER_SUPPLIED" as CreatorMetricSource };
}

/**
 * Which pillars and formats actually worked for this creator. This is the learning signal the
 * recommendation engine reads, and it deliberately requires real numbers: with nothing but
 * SYNTHETIC demo rows it returns nothing rather than inventing a preference.
 */
export async function creatorLearningSignals(brandId: string) {
  const rows = await prisma.contentPerformanceRecord.findMany({
    where: { brandId, sourceClass: { in: ["REAL", "USER_SUPPLIED"] } },
    select: {
      contentPillar: true,
      contentFormat: true,
      hookType: true,
      views: true,
      likes: true,
      comments: true,
      shares: true,
      saves: true,
      followersGained: true,
    },
  });
  if (!rows.length) return { samples: 0, byPillar: [], byFormat: [] };

  const group = <K extends string>(key: (r: (typeof rows)[number]) => K | null) => {
    const acc = new Map<K, { n: number; views: number; engagement: number; followers: number }>();
    for (const r of rows) {
      const k = key(r);
      if (!k) continue;
      const cur = acc.get(k) ?? { n: 0, views: 0, engagement: 0, followers: 0 };
      cur.n += 1;
      cur.views += r.views;
      cur.engagement += r.likes + r.comments + r.shares + r.saves;
      cur.followers += r.followersGained;
      acc.set(k, cur);
    }
    return [...acc.entries()]
      .map(([k, v]) => ({
        key: k,
        posts: v.n,
        avgViews: Math.round(v.views / v.n),
        avgEngagement: Math.round(v.engagement / v.n),
        followersGained: v.followers,
      }))
      .sort((a, b) => b.avgViews - a.avgViews);
  };

  return {
    samples: rows.length,
    byPillar: group((r) => r.contentPillar),
    byFormat: group((r) => r.contentFormat),
  };
}
