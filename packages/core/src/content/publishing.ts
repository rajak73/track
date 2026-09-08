import { prisma, type Publication } from "@growthos/db";
import { mediaSignedUrl } from "../media-url";
import { decryptSecret, getPublisher, PublishError } from "@growthos/integrations";
import { appUrl, getStorage } from "../context";

const BACKOFF_MINUTES = [2, 10, 30];

/** A platform must finish pulling the media well within this window. */
const PUBLISH_URL_TTL_SEC = 6 * 60 * 60;

/**
 * Processes one publication with safe retries. State machine:
 * QUEUED → UPLOADING → PROCESSING → PUBLISHED | RETRYING (→ QUEUED) | FAILED.
 * Idempotency: publisher receives the same key on every attempt, so a retry after a
 * crash between provider success and DB write never double-publishes.
 */
export async function processPublication(
  publicationId: string,
  now = new Date(),
): Promise<Publication> {
  const pub = await prisma.publication.findUniqueOrThrow({
    where: { id: publicationId },
    include: {
      socialAccount: true,
      contentItem: { include: { currentVersion: true, brand: { include: { brain: true } } } },
    },
  });
  if (pub.status === "PUBLISHED" || pub.status === "CANCELLED") return pub;
  if (pub.status === "UPLOADING" || pub.status === "PROCESSING") {
    // A previous attempt is in flight or crashed mid-way; treat as retry (publisher is idempotent).
    if (now.getTime() - pub.updatedAt.getTime() < 60_000) return pub;
  }
  const version = pub.contentItem.currentVersion;
  if (!version) return fail(pub.id, "Content has no version", false);
  const assets = await prisma.mediaAsset.findMany({ where: { id: { in: version.finalAssetIds } } });
  const video = assets.find((a) => a.kind === "VIDEO");
  const images = assets.filter(
    (a) => a.kind === "IMAGE" && (a.metadata as { role?: string } | null)?.role !== "cover",
  );
  const mediaType = video
    ? "VIDEO"
    : images.length > 1
      ? "CAROUSEL"
      : images.length === 1
        ? "IMAGE"
        : "TEXT";
  const trackingLink = await prisma.trackingLink.findFirst({
    where: { contentItemId: pub.contentItemId },
    orderBy: { createdAt: "asc" },
  });
  const caption = [version.caption, trackingLink ? `${appUrl()}/r/${trackingLink.code}` : null]
    .filter(Boolean)
    .join("\n\n");
  // A platform fetches these bytes from its own servers, with no session and no cookie, so the
  // canonical (session-authorized) URL would 403. Signed, expiring URLs are the only ones that
  // actually work off-platform — and they are derived now rather than read from a frozen column.
  const [videoUrl, ...carouselUrls] = await Promise.all([
    video ? mediaSignedUrl(video, PUBLISH_URL_TTL_SEC) : Promise.resolve(null),
    ...images.map((i) => mediaSignedUrl(i, PUBLISH_URL_TTL_SEC)),
  ]);
  const publisher = getPublisher(pub.platform, pub.socialAccount.providerKind);
  const token = pub.socialAccount.accessTokenEnc
    ? safeDecrypt(pub.socialAccount.accessTokenEnc)
    : null;
  await prisma.publication.update({
    where: { id: pub.id },
    data: { attempts: { increment: 1 }, status: "UPLOADING" },
  });
  try {
    const result = await publisher.publish(
      {
        idempotencyKey: pub.idempotencyKey,
        platform: pub.platform,
        accountExternalId: pub.socialAccount.externalId,
        accessToken: token,
        caption,
        title: pub.contentItem.title,
        hashtags: version.hashtags,
        mediaUrl: videoUrl ?? carouselUrls[0] ?? null,
        mediaType,
        carouselUrls,
        scheduledFor: pub.scheduledFor,
        aiDisclosure:
          pub.contentItem.brand.brain?.aiDisclosureEnabled && pub.contentItem.aiGenerated
            ? pub.contentItem.aiDisclosure
            : undefined,
      },
      async (stage) => {
        await prisma.publication.update({
          where: { id: pub.id },
          data: { status: stage === "PUBLISHED" ? "PUBLISHED" : stage },
        });
      },
    );
    const updated = await prisma.publication.update({
      where: { id: pub.id },
      data: {
        status: "PUBLISHED",
        externalPostId: result.externalPostId,
        externalUrl: result.externalUrl,
        publishedAt: result.publishedAt,
        lastError: null,
        // Which publisher actually did this, recorded at the moment it happened rather than
        // re-derived later from an account that may since have been reconnected for real (§18).
        providerKind: publisher.kind === "MOCK" ? "MOCK" : pub.socialAccount.providerKind,
      },
    });
    await prisma.trackingLink.updateMany({
      where: { contentItemId: pub.contentItemId, publicationId: null },
      data: { publicationId: pub.id },
    });
    const remaining = await prisma.publication.count({
      where: {
        contentItemId: pub.contentItemId,
        status: { in: ["QUEUED", "UPLOADING", "PROCESSING", "RETRYING"] },
      },
    });
    await prisma.contentItem.update({
      where: { id: pub.contentItemId },
      data: {
        status: remaining ? "PUBLISHING" : "PUBLISHED",
        publishedAt: pub.contentItem.publishedAt ?? result.publishedAt,
      },
    });
    if (pub.contentItem.opportunityId)
      await prisma.contentOpportunity.update({
        where: { id: pub.contentItem.opportunityId },
        data: { status: "PUBLISHED" },
      });
    return updated;
  } catch (err) {
    const retryable = err instanceof PublishError ? err.retryable : true;
    const message = err instanceof Error ? err.message : String(err);
    const attempts = pub.attempts + 1;
    if (retryable && attempts < pub.maxAttempts) {
      const delay = BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)]!;
      const next = new Date(now.getTime() + delay * 60_000);
      await prisma.contentItem.update({
        where: { id: pub.contentItemId },
        data: { status: "SCHEDULED" },
      });
      return prisma.publication.update({
        where: { id: pub.id },
        data: { status: "RETRYING", lastError: message, scheduledFor: next },
      });
    }
    return fail(pub.id, message, true);
  }
}

async function fail(id: string, message: string, markItem: boolean) {
  const p = await prisma.publication.update({
    where: { id },
    data: { status: "FAILED", lastError: message },
  });
  if (markItem)
    await prisma.contentItem.update({ where: { id: p.contentItemId }, data: { status: "FAILED" } });
  return p;
}

function safeDecrypt(enc: string): string | null {
  try {
    return decryptSecret(enc);
  } catch {
    return null;
  }
}

/** Finds publications due now (QUEUED or RETRYING with scheduledFor <= now). */
export async function findDuePublications(now = new Date(), limit = 50) {
  return prisma.publication.findMany({
    where: { status: { in: ["QUEUED", "RETRYING"] }, scheduledFor: { lte: now } },
    orderBy: { scheduledFor: "asc" },
    take: limit,
    select: { id: true },
  });
}

export async function retryPublication(publicationId: string) {
  await prisma.publication.update({
    where: { id: publicationId },
    data: { status: "QUEUED", scheduledFor: new Date(), attempts: 0, lastError: null },
  });
  return processPublication(publicationId);
}

/** Pull latest metrics for a published post and persist a snapshot. */
export async function syncPublicationMetrics(publicationId: string) {
  const pub = await prisma.publication.findUniqueOrThrow({
    where: { id: publicationId },
    include: { socialAccount: true, trackingLinks: true },
  });
  if (pub.status !== "PUBLISHED" || !pub.externalPostId) return null;
  const publisher = getPublisher(pub.platform, pub.socialAccount.providerKind);
  const token = pub.socialAccount.accessTokenEnc
    ? safeDecrypt(pub.socialAccount.accessTokenEnc)
    : null;
  const m = await publisher.fetchMetrics(
    pub.externalPostId,
    token,
    pub.publishedAt ?? pub.createdAt,
    pub.contentItemId,
  );
  const linkClicks = pub.trackingLinks
    .filter((l) => l.kind !== "WHATSAPP")
    .reduce((a, l) => a + l.clicks, 0);
  const waClicks = pub.trackingLinks
    .filter((l) => l.kind === "WHATSAPP")
    .reduce((a, l) => a + l.clicks, 0);
  // Where these numbers came from, recorded at the moment they are created (§18). The column
  // existed and nothing ever wrote it, so every snapshot silently defaulted to MOCK while the
  // dashboard summed it as though it were observed reach.
  //
  // EXPORT is its own case: the owner posted by hand, so GrowthOS never saw the post and any
  // "reach" for it is invention rather than measurement.
  const sourceClass =
    pub.publishMode === "EXPORT" ? "USER_SUPPLIED" : publisher.kind === "MOCK" ? "MOCK" : "REAL";
  const snapshot = await prisma.postMetricSnapshot.create({
    data: {
      publicationId,
      ...m,
      sourceClass,
      // Tracked clicks are ours: they are counted by our own redirect before the customer ever
      // reaches the platform, so they are real whoever published the post.
      linkClicks: Math.max(m.linkClicks, linkClicks),
      whatsappClicks: Math.max(m.whatsappClicks, waClicks),
    },
  });
  await prisma.socialAccount.update({
    where: { id: pub.socialAccountId },
    data: { lastSyncAt: new Date() },
  });
  return snapshot;
}

export { getStorage };
