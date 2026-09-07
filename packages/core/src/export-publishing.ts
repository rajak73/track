import { prisma, type Platform } from "@growthos/db";
import { mediaUrl } from "./media-url";
import { NotFoundError, ValidationError, type AttributionDestination } from "@growthos/shared";

/** Maps a vertical's attribution destination onto the TrackingLink kinds the schema stores. */
const TRACKING_KIND: Record<
  AttributionDestination,
  "WEBSITE" | "WHATSAPP" | "LEAD_FORM" | "CUSTOM"
> = {
  WHATSAPP: "WHATSAPP",
  CALL: "WHATSAPP",
  WEBSITE: "WEBSITE",
  STORE: "WEBSITE",
  RESERVATION: "WEBSITE",
  LEAD_FORM: "LEAD_FORM",
  CUSTOM: "CUSTOM",
};

import { authorizeBrand } from "./tenancy";
import { createTrackingLinkInternal, trackingUrl } from "./attribution";
import { getBusinessProfile, destinationUrl } from "./business-profile";
import { syncPerformanceRecord } from "./performance";

/**
 * Export-first publishing (BRD §9, §10).
 *
 * Meta App Review is a hard external dependency, so the pilot must not wait for it.
 * The owner downloads the Reel, posts it manually, then confirms here. Attribution is
 * completely independent of API publishing: it rides on the tracking link in the caption
 * or bio, not on the platform integration.
 */

export interface ExportPackage {
  contentItemId: string;
  title: string;
  format: string;
  language: string;
  /** Final rendered media the owner uploads. */
  media: {
    assetId: string;
    url: string;
    kind: string;
    mimeType: string;
    durationSec: number | null;
    label: string | null;
  }[];
  coverImageUrl: string | null;
  caption: string;
  hashtags: string[];
  cta: string;
  /** Caption with the tracking link appended, ready to paste. */
  captionWithLink: string;
  trackingUrl: string;
  trackingCode: string;
  /** Where the CTA sends viewers — WhatsApp, a store, a reservation page. */
  ctaDestination: string;
  ctaKind: string | null;
  recommendedPostingTime: { hourLocal: number; label: string; basis: string } | null;
  sourceOpportunityId: string | null;
  sourceTrend: { id: string; title: string; sourceClass: string } | null;
  aiDisclosure: string | null;
  instructions: string[];
}

/**
 * Builds everything the owner needs to post manually. Creates a WhatsApp tracking link
 * on demand so attribution always exists before the content leaves GrowthOS.
 */
export async function buildExportPackage(
  userId: string,
  brandId: string,
  contentItemId: string,
): Promise<ExportPackage> {
  const ctx = await authorizeBrand(userId, brandId, "content:read");
  const item = await prisma.contentItem.findFirst({
    where: { id: contentItemId, brandId },
    include: {
      currentVersion: true,
      trackingLinks: true,
      opportunity: { include: { trend: { select: { id: true, title: true, sourceClass: true } } } },
    },
  });
  if (!item) throw new NotFoundError("Content not found");
  const version = item.currentVersion;
  if (!version) throw new ValidationError("Generate the content before exporting it");
  if (version.stage !== "FINAL" && item.format !== "TEXT_POST") {
    throw new ValidationError("Render the final creative before exporting");
  }

  const assets = await prisma.mediaAsset.findMany({ where: { id: { in: version.finalAssetIds } } });
  const cover = assets.find((a) => (a.metadata as { role?: string } | null)?.role === "cover");
  const media = assets
    .filter((a) => a.id !== cover?.id)
    .map((a) => ({
      assetId: a.id,
      url: mediaUrl(a),
      kind: a.kind,
      mimeType: a.mimeType,
      durationSec: a.durationSec,
      label: a.label,
    }));

  const profile = await getBusinessProfile(brandId);
  // Ensure a tracked link exists — this is what makes export-first attributable, whatever the
  // vertical's destination is (WhatsApp for a salon, a store URL for D2C).
  const preferred = profile.destinations[0];
  let link = item.trackingLinks.find((l) =>
    preferred ? l.kind === TRACKING_KIND[preferred.kind] : true,
  );
  if (!link && preferred) {
    link = await createTrackingLinkInternal(brandId, {
      kind: TRACKING_KIND[preferred.kind],
      destinationUrl: preferred.value,
      contentItemId: item.id,
      label: `Export CTA (${preferred.label})`,
    });
  }
  if (!link) link = item.trackingLinks[0];
  if (!link) {
    throw new ValidationError(
      `Add a tracked destination for this brand (${profile.vertical.attributionDestinations.slice(0, 2).join(" or ").toLowerCase()}) before exporting — without it this post cannot be attributed.`,
    );
  }

  const url = trackingUrl(link.code);
  const disclosure =
    ctx.brand.brain?.aiDisclosureEnabled && item.aiGenerated ? item.aiDisclosure : null;
  const captionWithLink = [
    version.caption,
    version.hashtags.join(" "),
    `Book here: ${url}`,
    disclosure,
  ]
    .filter(Boolean)
    .join("\n\n");

  // Recommended posting time comes from this brand's own history; null when unknown.
  const perf = await prisma.contentPerformanceRecord.findMany({
    where: { brandId },
    select: { publishHourLocal: true, leads: true },
  });
  let recommended: ExportPackage["recommendedPostingTime"] = null;
  if (perf.length >= 3) {
    const byHour = new Map<number, { leads: number; n: number }>();
    for (const p of perf) {
      const e = byHour.get(p.publishHourLocal) ?? { leads: 0, n: 0 };
      e.leads += p.leads;
      e.n += 1;
      byHour.set(p.publishHourLocal, e);
    }
    const best = [...byHour]
      .map(([hour, v]) => ({ hour, avg: v.leads / v.n, n: v.n }))
      .sort((a, b) => b.avg - a.avg)[0];
    if (best && best.n >= 2) {
      const h = best.hour % 12 === 0 ? 12 : best.hour % 12;
      recommended = {
        hourLocal: best.hour,
        label: `${h} ${best.hour >= 12 ? "PM" : "AM"} ${ctx.brand.timezone}`,
        basis: `Based on ${perf.length} published posts for this brand.`,
      };
    }
  }

  return {
    contentItemId: item.id,
    title: item.title,
    format: item.format,
    language: version.language,
    media,
    coverImageUrl: cover ? mediaUrl(cover) : null,
    caption: version.caption,
    hashtags: version.hashtags,
    cta: version.cta,
    captionWithLink,
    trackingUrl: url,
    trackingCode: link.code,
    ctaDestination: destinationUrl(profile) ?? "",
    ctaKind: preferred?.kind ?? null,
    recommendedPostingTime: recommended,
    sourceOpportunityId: item.opportunityId,
    sourceTrend: item.opportunity?.trend
      ? {
          id: item.opportunity.trend.id,
          title: item.opportunity.trend.title,
          sourceClass: item.opportunity.trend.sourceClass,
        }
      : null,
    aiDisclosure: disclosure,
    instructions: [
      "Download the Reel and upload it to Instagram or YouTube from your phone.",
      "Paste the caption below — it already contains your tracking link.",
      `Keep the link ${url} in the caption or your bio, otherwise bookings cannot be attributed.`,
      "Come back here and tap 'Mark as published' with the post link.",
    ],
  };
}

/** Records that the creative was handed to the owner for manual upload. */
export async function markExported(
  userId: string,
  brandId: string,
  contentItemId: string,
  platform: Platform,
) {
  await authorizeBrand(userId, brandId, "content:publish");
  const item = await prisma.contentItem.findFirst({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  if (!item) throw new NotFoundError("Content not found");
  if (!item.currentVersionId) throw new ValidationError("Nothing to export");
  const key = `export:${contentItemId}:${item.currentVersionId}:${platform}`;
  const publication = await prisma.publication.upsert({
    where: { idempotencyKey: key },
    update: { status: "EXPORTED", exportedAt: new Date() },
    create: {
      contentItemId,
      // Export publications are not tied to a connected account; a placeholder account is
      // used only when one exists, otherwise the row stands alone.
      socialAccountId: (await ensureExportAccount(brandId, platform)).id,
      platform,
      idempotencyKey: key,
      scheduledFor: new Date(),
      status: "EXPORTED",
      publishMode: "EXPORT",
      providerKind: "EXPORT",
      exportedAt: new Date(),
    },
  });
  await prisma.trackingLink.updateMany({
    where: { contentItemId, publicationId: null },
    data: { publicationId: publication.id },
  });
  return publication;
}

/**
 * Export publications still need a SocialAccount row for the schema relation. We create a
 * clearly-labelled EXPORT account rather than pretending an API account is connected.
 */
async function ensureExportAccount(brandId: string, platform: Platform) {
  const handle = `manual-${platform.toLowerCase()}`;
  return prisma.socialAccount.upsert({
    where: { brandId_platform_handle: { brandId, platform, handle } },
    update: {},
    create: {
      brandId,
      platform,
      handle,
      displayName: `Manual upload (${platform})`,
      providerKind: "EXPORT",
      status: "CONNECTED",
      externalId: null,
    },
  });
}

export interface MarkPublishedInput {
  platform: Platform;
  postUrl?: string;
  publishedAt?: Date;
  externalId?: string;
}

/**
 * The owner posted manually and is confirming it (BRD §9). From here the normal
 * attribution and performance loop continues unchanged.
 */
export async function markManuallyPublished(
  userId: string,
  brandId: string,
  contentItemId: string,
  input: MarkPublishedInput,
) {
  await authorizeBrand(userId, brandId, "content:publish");
  const item = await prisma.contentItem.findFirst({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  if (!item) throw new NotFoundError("Content not found");
  if (input.postUrl && !/^https?:\/\//.test(input.postUrl))
    throw new ValidationError("Enter the full post URL, starting with https://");
  const publishedAt = input.publishedAt ?? new Date();
  if (publishedAt.getTime() > Date.now() + 60_000)
    throw new ValidationError("Published time cannot be in the future");

  const key = `export:${contentItemId}:${item.currentVersionId}:${input.platform}`;
  const account = await ensureExportAccount(brandId, input.platform);
  const publication = await prisma.publication.upsert({
    where: { idempotencyKey: key },
    update: {
      status: "PUBLISHED",
      externalUrl: input.postUrl ?? null,
      externalPostId: input.externalId ?? null,
      publishedAt,
      markedPublishedById: userId,
    },
    create: {
      contentItemId,
      socialAccountId: account.id,
      platform: input.platform,
      idempotencyKey: key,
      scheduledFor: publishedAt,
      status: "PUBLISHED",
      publishMode: "EXPORT",
      providerKind: "EXPORT",
      exportedAt: new Date(),
      publishedAt,
      externalUrl: input.postUrl ?? null,
      externalPostId: input.externalId ?? null,
      markedPublishedById: userId,
    },
  });

  await prisma.trackingLink.updateMany({
    where: { contentItemId, publicationId: null },
    data: { publicationId: publication.id },
  });
  const remaining = await prisma.publication.count({
    where: { contentItemId, status: { in: ["QUEUED", "UPLOADING", "PROCESSING", "RETRYING"] } },
  });
  await prisma.contentItem.update({
    where: { id: contentItemId },
    data: {
      status: remaining ? "PUBLISHING" : "PUBLISHED",
      publishedAt: item.publishedAt ?? publishedAt,
    },
  });
  if (item.opportunityId)
    await prisma.contentOpportunity.update({
      where: { id: item.opportunityId },
      data: { status: "PUBLISHED" },
    });
  await prisma.auditLog.create({
    data: {
      organizationId: (
        await prisma.brand.findUniqueOrThrow({
          where: { id: brandId },
          select: { organizationId: true },
        })
      ).organizationId,
      userId,
      action: "content.marked_published_manually",
      entity: "ContentItem",
      entityId: contentItemId,
      metadata: { platform: input.platform, postUrl: input.postUrl ?? null, publishMode: "EXPORT" },
    },
  });
  // Manual publications have no platform metrics, but leads/revenue still attribute, so the
  // performance record must exist for the learning loop.
  await syncPerformanceRecord(publication.id).catch(() => undefined);
  return publication;
}
