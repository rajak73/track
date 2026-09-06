import { prisma, type Platform } from "@growthos/db";
import {
  evidenceConfidence,
  NotFoundError,
  ValidationError,
  verticalRegistry,
} from "@growthos/shared";
import { requireSuperAdmin } from "./admin";
import { classifyAndScoreTrend } from "./trends/service";

/**
 * Manual trend curation (BRD §7).
 *
 * Manual curation is an acceptable pilot source; fake automation is not. Every curated
 * entry must carry who curated it, why, and a reference that can be checked.
 */
export interface CurateTrendInput {
  title: string;
  sourceUrl: string;
  sourcePlatform: Platform;
  hook?: string;
  description?: string;
  format?: string;
  category?: string;
  niche?: string;
  language: string;
  region: string;
  city?: string;
  hashtags?: string[];
  publishedAt: Date;
  curationReason: string;
  sourceCreator?: string;
  metrics?: { views?: number; likes?: number; comments?: number; shares?: number; saves?: number };
  /** Set only when the curator personally confirmed the numbers on the platform. */
  verified?: boolean;
  /** Scope to one organization, or leave null for the global curated feed. */
  organizationId?: string | null;
}

/** Expands a curator's niche into the industry keys brand-fit scoring understands. */
function nicheIndustries(niche?: string): string[] {
  if (!niche) return [];
  const key = niche.toLowerCase().trim();
  const vertical = verticalRegistry.fromIndustry(key);
  const keys = new Set<string>([key]);
  if (vertical.key !== "OTHER") for (const k of vertical.industryKeys) keys.add(k);
  return [...keys];
}

export async function curateTrend(userId: string, input: CurateTrendInput) {
  await requireSuperAdmin(userId);
  if (!/^https?:\/\//.test(input.sourceUrl))
    throw new ValidationError("A checkable source URL is required for a curated trend");
  if (input.curationReason.trim().length < 10)
    throw new ValidationError(
      "Explain why this trend is worth surfacing (at least a short sentence)",
    );
  if (input.publishedAt.getTime() > Date.now() + 60_000)
    throw new ValidationError("Published date cannot be in the future");

  const curator = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true },
  });
  // Scope the key to the owning organization so two orgs curating the same URL get their
  // own rows — otherwise the second silently mutates the first org's trend.
  const scope = input.organizationId ?? "global";
  const externalId = `curated:${scope}:${Buffer.from(input.sourceUrl).toString("base64url").slice(0, 48)}`;
  const now = new Date();

  const trend = await prisma.trend.upsert({
    where: {
      sourceProvider_sourceExternalId: { sourceProvider: "MANUAL", sourceExternalId: externalId },
    },
    update: {
      title: input.title,
      description: input.description ?? "",
      hook: input.hook ?? input.title,
      curationReason: input.curationReason,
      curatedById: userId,
      curatorName: curator.name ?? curator.email,
      verificationStatus: input.verified ? "VERIFIED" : "CURATED",
      verifiedAt: input.verified ? now : null,
      fetchedAt: now,
      isActive: true,
      organizationId: input.organizationId ?? null,
      industries: nicheIndustries(input.niche),
      ...(input.metrics ?? {}),
    },
    create: {
      organizationId: input.organizationId ?? null,
      sourceProvider: "MANUAL",
      sourceExternalId: externalId,
      sourceUrl: input.sourceUrl,
      sourcePlatform: input.sourcePlatform,
      sourceCreator: input.sourceCreator,
      sourceClass: "CURATED",
      verificationStatus: input.verified ? "VERIFIED" : "CURATED",
      verifiedAt: input.verified ? now : null,
      curatedById: userId,
      curatorName: curator.name ?? curator.email,
      curationReason: input.curationReason,
      fetchedAt: now,
      title: input.title,
      description: input.description ?? "",
      hook: input.hook ?? input.title,
      format: input.format ?? "TEMPLATE_REEL",
      category: input.category ?? "general",
      niche: input.niche,
      // A curator naming a niche is an explicit relevance signal — feed it into the
      // industry tags the brand-fit scorer reads, alongside the vertical's own keys.
      industries: nicheIndustries(input.niche),
      language: input.language,
      region: input.region,
      city: input.city,
      hashtags: input.hashtags ?? [],
      publishedAt: input.publishedAt,
      views: input.metrics?.views ?? 0,
      likes: input.metrics?.likes ?? 0,
      comments: input.metrics?.comments ?? 0,
      shares: input.metrics?.shares ?? 0,
      saves: input.metrics?.saves ?? 0,
    },
  });

  // A curated entry with metrics still needs a snapshot so velocity is measured, not assumed.
  if (input.metrics?.views) {
    await prisma.trendSnapshot.create({
      data: {
        trendId: trend.id,
        views: input.metrics.views,
        likes: input.metrics.likes ?? 0,
        comments: input.metrics.comments ?? 0,
        shares: input.metrics.shares ?? 0,
        saves: input.metrics.saves ?? 0,
      },
    });
  }
  await prisma.auditLog.create({
    data: {
      userId,
      action: "trend.curated",
      entity: "Trend",
      entityId: trend.id,
      metadata: { sourceUrl: input.sourceUrl, verified: Boolean(input.verified) },
    },
  });
  return classifyAndScoreTrend(trend.id, input.organizationId ?? undefined);
}

/** Marks a curated trend as personally verified against the platform. */
export async function verifyTrend(userId: string, trendId: string) {
  await requireSuperAdmin(userId);
  const trend = await prisma.trend.findUnique({
    where: { id: trendId },
    include: { _count: { select: { snapshots: true } } },
  });
  if (!trend) throw new NotFoundError("Trend not found");
  const curator = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true },
  });
  const confidence = evidenceConfidence({
    sourceClass: trend.sourceClass,
    verificationStatus: "VERIFIED",
    snapshotCount: trend._count.snapshots,
    ageHours: (Date.now() - trend.publishedAt.getTime()) / 36e5,
  });
  return prisma.trend.update({
    where: { id: trendId },
    data: {
      verificationStatus: "VERIFIED",
      verifiedAt: new Date(),
      curatorName: trend.curatorName ?? curator.name ?? curator.email,
      confidence,
    },
  });
}

export async function retireTrend(userId: string, trendId: string, reason: string) {
  await requireSuperAdmin(userId);
  await prisma.auditLog.create({
    data: {
      userId,
      action: "trend.retired",
      entity: "Trend",
      entityId: trendId,
      metadata: { reason },
    },
  });
  return prisma.trend.update({ where: { id: trendId }, data: { isActive: false } });
}

/** Curation queue: what an operator should look at before the next weekly batch. */
export async function getCurationQueue(userId: string) {
  await requireSuperAdmin(userId);
  const [unverified, stale, recent] = await Promise.all([
    prisma.trend.findMany({
      where: { isActive: true, sourceClass: "CURATED", verificationStatus: "UNVERIFIED" },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        title: true,
        sourceUrl: true,
        curatorName: true,
        curationReason: true,
        confidence: true,
        createdAt: true,
      },
    }),
    prisma.trend.findMany({
      where: { isActive: true, fetchedAt: { lt: new Date(Date.now() - 14 * 864e5) } },
      orderBy: { fetchedAt: "asc" },
      take: 25,
      select: { id: true, title: true, fetchedAt: true, sourceClass: true, confidence: true },
    }),
    prisma.trend.findMany({
      where: { isActive: true, sourceClass: "CURATED" },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        curatorName: true,
        verificationStatus: true,
        confidence: true,
        createdAt: true,
      },
    }),
  ]);
  return { unverified, stale, recent };
}
