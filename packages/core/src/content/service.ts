import { prisma, type ContentStatus, type Prisma } from "@growthos/db";
import { TZDate } from "@date-fns/tz";
import { NotFoundError, randomCode, ValidationError, type ContentFormat } from "@growthos/shared";
import { templatesForFormat } from "@growthos/rendering";
import { withMediaUrls } from "../media-url";
import { authorizeBrand } from "../tenancy";
import { sha256 } from "@growthos/integrations";
import type { Scene } from "@growthos/ai";
import { brandStyle, renderPreviewFrames } from "./generation";

export const contentInclude = {
  currentVersion: true,
  versions: { orderBy: { version: "desc" as const } },
  opportunity: {
    include: { trend: { select: { id: true, title: true, trendStatus: true, category: true } } },
  },
  publications: {
    include: {
      socialAccount: { select: { platform: true, handle: true } },
      metrics: { orderBy: { capturedAt: "desc" as const }, take: 1 },
    },
  },
  trackingLinks: true,
} satisfies Prisma.ContentItemInclude;

export async function getContentItem(userId: string, brandId: string, contentItemId: string) {
  await authorizeBrand(userId, brandId, "content:read");
  const item = await prisma.contentItem.findFirst({
    where: { id: contentItemId, brandId },
    include: contentInclude,
  });
  if (!item) throw new NotFoundError("Content not found");
  const assetIds = item.versions.flatMap((v) => [...v.previewAssetIds, ...v.finalAssetIds]);
  const assets = await prisma.mediaAsset.findMany({ where: { id: { in: assetIds } } });
  // Resolve URLs here, at the edge of the server, so client components keep reading `asset.url`
  // without any of them knowing where the bytes actually live (§2A).
  return { ...item, assets: withMediaUrls(assets), templates: templatesForFormat(item.format) };
}

export async function listContent(
  userId: string,
  brandId: string,
  filters: {
    status?: ContentStatus[];
    from?: Date;
    to?: Date;
    format?: string;
    language?: string;
  } = {},
) {
  await authorizeBrand(userId, brandId, "content:read");
  return prisma.contentItem.findMany({
    where: {
      brandId,
      ...(filters.status?.length ? { status: { in: filters.status } } : {}),
      ...(filters.format ? { format: filters.format } : {}),
      ...(filters.language ? { language: filters.language } : {}),
      ...(filters.from || filters.to
        ? {
            OR: [
              { scheduledAt: { gte: filters.from, lte: filters.to } },
              { scheduledAt: null, createdAt: { gte: filters.from, lte: filters.to } },
            ],
          }
        : {}),
    },
    include: {
      currentVersion: {
        select: {
          hook: true,
          language: true,
          previewAssetIds: true,
          finalAssetIds: true,
          stage: true,
        },
      },
      publications: {
        select: { id: true, platform: true, status: true, externalUrl: true, scheduledFor: true },
      },
      opportunity: { select: { trend: { select: { title: true } } } },
    },
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }],
  });
}

export interface VersionPatch {
  hook?: string;
  caption?: string;
  cta?: string;
  hashtags?: string[];
  script?: Scene[];
  templateKey?: string;
  note?: string;
}

/** Every edit creates a new version; previous versions remain intact. */
export async function updateVersion(
  userId: string,
  brandId: string,
  contentItemId: string,
  patch: VersionPatch,
) {
  await authorizeBrand(userId, brandId, "content:update");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  if (item.status === "PUBLISHED" || item.status === "PUBLISHING")
    throw new ValidationError("Published content cannot be edited; duplicate it instead");
  const v = item.currentVersion;
  if (!v) throw new ValidationError("No current version");
  const nv = await prisma.contentVersion.create({
    data: {
      contentItemId,
      version: (await prisma.contentVersion.count({ where: { contentItemId } })) + 1,
      reelPlan: (v.reelPlan ?? {}) as Prisma.InputJsonValue,
      premiumSeconds: v.premiumSeconds,
      estimatedCredits: v.estimatedCredits,
      language: v.language,
      region: v.region,
      hook: patch.hook ?? v.hook,
      caption: patch.caption ?? v.caption,
      cta: patch.cta ?? v.cta,
      hashtags: patch.hashtags ?? v.hashtags,
      script: (patch.script ?? v.script) as Prisma.InputJsonValue,
      templateKey: patch.templateKey ?? v.templateKey,
      stage: "PREVIEW",
      localizedFromId: v.localizedFromId,
      culturalNotes: v.culturalNotes,
      createdById: userId,
      note: patch.note ?? "Manual edit",
      storyboard: v.storyboard as Prisma.InputJsonValue,
    },
  });
  const style = await brandStyle(brandId);
  const previews = await renderPreviewFrames(
    contentItemId,
    nv.id,
    nv.script as unknown as Scene[],
    nv.cta,
    item.format,
    nv.templateKey ?? "bold-hook",
    style,
  );
  await prisma.contentVersion.update({
    where: { id: nv.id },
    data: { previewAssetIds: previews.map((p) => p.id) },
  });
  await prisma.contentItem.update({
    where: { id: contentItemId },
    data: { currentVersionId: nv.id, status: item.status === "DRAFT" ? "DRAFT" : "NEEDS_APPROVAL" },
  });
  return nv;
}

export async function setCurrentVersion(
  userId: string,
  brandId: string,
  contentItemId: string,
  versionId: string,
) {
  await authorizeBrand(userId, brandId, "content:update");
  const v = await prisma.contentVersion.findFirst({
    where: { id: versionId, contentItemId, contentItem: { brandId } },
  });
  if (!v) throw new NotFoundError("Version not found");
  return prisma.contentItem.update({
    where: { id: contentItemId },
    data: {
      currentVersionId: versionId,
      language: v.language,
      status: v.stage === "FINAL" ? "APPROVED" : "NEEDS_APPROVAL",
    },
  });
}

export async function changeFormat(
  userId: string,
  brandId: string,
  contentItemId: string,
  format: ContentFormat,
) {
  await authorizeBrand(userId, brandId, "content:update");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  if (item.status === "PUBLISHED")
    throw new ValidationError("Published content cannot change format");
  const template = templatesForFormat(format)[0]!;
  await prisma.contentItem.update({
    where: { id: contentItemId },
    data: { format, status: "NEEDS_APPROVAL" },
  });
  return updateVersion(userId, brandId, contentItemId, {
    templateKey: template.key,
    note: `Format changed to ${format}`,
  });
}

/** Approve for publishing (reviewer role). */
export async function approveContent(userId: string, brandId: string, contentItemId: string) {
  await authorizeBrand(userId, brandId, "content:approve");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  if (!item.currentVersion) throw new ValidationError("Nothing to approve");
  return prisma.contentItem.update({ where: { id: contentItemId }, data: { status: "APPROVED" } });
}

export function idempotencyKeyFor(
  contentItemId: string,
  socialAccountId: string,
  versionId: string,
): string {
  return sha256(`${contentItemId}:${socialAccountId}:${versionId}`).slice(0, 40);
}

/** Schedule = create Publication rows (one per account). Idempotent per (content, account, version). */
export async function scheduleContent(
  userId: string,
  brandId: string,
  contentItemId: string,
  input: { scheduledAt: Date; timezone: string; socialAccountIds: string[] },
) {
  await authorizeBrand(userId, brandId, "content:schedule");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  if (!item.currentVersion) throw new ValidationError("Generate content before scheduling");
  if (!["APPROVED", "SCHEDULED", "NEEDS_APPROVAL", "FAILED"].includes(item.status))
    throw new ValidationError(`Cannot schedule content in status ${item.status}`);
  if (item.currentVersion.stage !== "FINAL" && item.format !== "TEXT_POST")
    throw new ValidationError("Render the final creative before scheduling");
  const accounts = await prisma.socialAccount.findMany({
    where: { id: { in: input.socialAccountIds }, brandId, status: "CONNECTED" },
  });
  if (accounts.length !== input.socialAccountIds.length)
    throw new ValidationError("One or more social accounts are not connected to this brand");
  const scheduledUtc = new TZDate(input.scheduledAt, input.timezone);
  const publications = [];
  for (const acc of accounts) {
    const key = idempotencyKeyFor(contentItemId, acc.id, item.currentVersion.id);
    publications.push(
      await prisma.publication.upsert({
        where: { idempotencyKey: key },
        update: { scheduledFor: scheduledUtc, status: "QUEUED", attempts: 0, lastError: null },
        create: {
          contentItemId,
          socialAccountId: acc.id,
          platform: acc.platform,
          idempotencyKey: key,
          scheduledFor: scheduledUtc,
          providerKind: acc.providerKind,
        },
      }),
    );
  }
  const updated = await prisma.contentItem.update({
    where: { id: contentItemId },
    data: { status: "SCHEDULED", scheduledAt: scheduledUtc, timezone: input.timezone },
  });
  return { item: updated, publications };
}

export async function rescheduleContent(
  userId: string,
  brandId: string,
  contentItemId: string,
  scheduledAt: Date,
  timezone?: string,
) {
  await authorizeBrand(userId, brandId, "content:schedule");
  const item = await prisma.contentItem.findFirstOrThrow({ where: { id: contentItemId, brandId } });
  if (item.status === "PUBLISHED" || item.status === "PUBLISHING")
    throw new ValidationError("Cannot reschedule published content");
  const tz = timezone ?? item.timezone;
  const when = new TZDate(scheduledAt, tz);
  await prisma.publication.updateMany({
    where: { contentItemId, status: { in: ["QUEUED", "FAILED", "RETRYING"] } },
    data: { scheduledFor: when, status: "QUEUED", attempts: 0, lastError: null },
  });
  return prisma.contentItem.update({
    where: { id: contentItemId },
    data: { scheduledAt: when, timezone: tz, status: "SCHEDULED" },
  });
}

export async function cancelSchedule(userId: string, brandId: string, contentItemId: string) {
  await authorizeBrand(userId, brandId, "content:schedule");
  const item = await prisma.contentItem.findFirstOrThrow({ where: { id: contentItemId, brandId } });
  if (item.status === "PUBLISHED" || item.status === "PUBLISHING")
    throw new ValidationError("Cannot cancel a publication in progress");
  await prisma.publication.updateMany({
    where: { contentItemId, status: { in: ["QUEUED", "FAILED", "RETRYING"] } },
    data: { status: "CANCELLED" },
  });
  return prisma.contentItem.update({
    where: { id: contentItemId },
    data: { status: "APPROVED", scheduledAt: null },
  });
}

export async function duplicateContent(userId: string, brandId: string, contentItemId: string) {
  await authorizeBrand(userId, brandId, "content:create");
  const item = await prisma.contentItem.findFirstOrThrow({
    where: { id: contentItemId, brandId },
    include: { currentVersion: true },
  });
  const v = item.currentVersion;
  const copy = await prisma.contentItem.create({
    data: {
      brandId,
      opportunityId: item.opportunityId,
      campaignId: item.campaignId,
      title: `${item.title} (copy)`,
      format: item.format,
      language: item.language,
      objective: item.objective,
      attributionCode: randomCode(8),
      status: "DRAFT",
      aiGenerated: item.aiGenerated,
      aiDisclosure: item.aiDisclosure,
      provenance: { duplicatedFrom: item.id },
    },
  });
  if (v) {
    const nv = await prisma.contentVersion.create({
      data: {
        contentItemId: copy.id,
        version: 1,
        language: v.language,
        region: v.region,
        hook: v.hook,
        caption: v.caption,
        script: v.script as Prisma.InputJsonValue,
        cta: v.cta,
        hashtags: v.hashtags,
        templateKey: v.templateKey,
        stage: "PREVIEW",
        previewAssetIds: v.previewAssetIds,
        culturalNotes: v.culturalNotes,
        createdById: userId,
        note: "Duplicated",
        storyboard: v.storyboard as Prisma.InputJsonValue,
      },
    });
    await prisma.contentItem.update({
      where: { id: copy.id },
      data: { currentVersionId: nv.id, status: "NEEDS_APPROVAL" },
    });
  }
  return copy;
}

export async function deleteContent(userId: string, brandId: string, contentItemId: string) {
  await authorizeBrand(userId, brandId, "content:update");
  const item = await prisma.contentItem.findFirstOrThrow({ where: { id: contentItemId, brandId } });
  if (item.status === "PUBLISHED")
    throw new ValidationError("Published content is kept for attribution; archive instead");
  await prisma.contentItem.delete({ where: { id: contentItemId } });
}
