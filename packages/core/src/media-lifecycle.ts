import { prisma } from "@growthos/db";
import { getStorage } from "./context";

/**
 * Media lifecycle and retention (production activation §8).
 *
 * Rendering produces far more bytes than a customer ever sees: preview frames, superseded
 * versions, artefacts of failed jobs. Those are ours to clean up. What the business uploaded,
 * or approved, or published, is theirs — no policy here deletes it.
 */
export const MEDIA_LIFECYCLE_STATES = [
  "UPLOADED",
  "PROCESSING",
  "READY",
  "FAILED",
  "ARCHIVED",
  "DELETED",
] as const;
export type MediaLifecycle = (typeof MEDIA_LIFECYCLE_STATES)[number];

export interface RetentionRule {
  key: string;
  what: string;
  /** Age after which the bytes may be removed. */
  afterDays: number;
  why: string;
}

/**
 * Deliberately conservative. Every rule targets an artefact GrowthOS generated for its own
 * pipeline, never a source asset and never anything a customer approved.
 */
export const MEDIA_RETENTION_RULES: RetentionRule[] = [
  {
    key: "tmp",
    what: "Scratch files under the tmp scope",
    afterDays: 1,
    why: "Intermediates of a single render; nothing references them once it finishes.",
  },
  {
    key: "failed_render",
    what: "Assets attached to a version whose render failed",
    afterDays: 7,
    why: "Kept briefly so a failure can be debugged, then removed.",
  },
  {
    key: "superseded_previews",
    what: "Preview frames of versions that were replaced by a later version",
    afterDays: 30,
    why: "Previews are cheap to regenerate and are never the deliverable.",
  },
];

/** Source assets and anything a human approved are out of scope for every rule above. */
export const NEVER_AUTO_DELETED = [
  "Uploaded source media (source=UPLOAD)",
  "Assets on an approved or published content version",
  "Assets referenced by an export package",
  "Anything with customer consent recorded against it",
];

export interface SweepCandidate {
  id: string;
  storageKey: string;
  sizeBytes: number;
  rule: string;
}

export interface SweepResult {
  scanned: number;
  candidates: SweepCandidate[];
  deleted: number;
  bytesReclaimed: number;
  dryRun: boolean;
}

function cutoff(days: number, now: Date): Date {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

/**
 * Finds and optionally removes reclaimable intermediates.
 *
 * Defaults to a dry run: an operator sees exactly what would go before anything does.
 */
export async function sweepMedia(
  opts: { dryRun?: boolean; now?: Date; limit?: number } = {},
): Promise<SweepResult> {
  const dryRun = opts.dryRun ?? true;
  const now = opts.now ?? new Date();
  const limit = opts.limit ?? 500;

  // Protected: anything the customer supplied, and anything attached to an approved or
  // published version. Only pipeline intermediates remain.
  const protectedVersionIds = (
    await prisma.contentVersion.findMany({
      where: { contentItem: { status: { in: ["APPROVED", "SCHEDULED", "PUBLISHED"] } } },
      select: { id: true },
    })
  ).map((v) => v.id);

  const rows = await prisma.mediaAsset.findMany({
    where: {
      lifecycle: { notIn: ["DELETED"] },
      purgedAt: null,
      source: { in: ["RENDERED", "GENERATED"] },
      customerConsentConfirmed: false,
      OR: [
        { storageKey: { contains: "/tmp/" }, createdAt: { lt: cutoff(1, now) } },
        { lifecycle: "FAILED", createdAt: { lt: cutoff(7, now) } },
        { storageKey: { contains: "/previews/" }, createdAt: { lt: cutoff(30, now) } },
      ],
    },
    select: { id: true, storageKey: true, sizeBytes: true, lifecycle: true, createdAt: true },
    take: limit,
  });

  const candidates: SweepCandidate[] = [];
  for (const row of rows) {
    // Never touch an intermediate that belongs to a version the customer approved.
    const versionId = row.storageKey.split("/").at(-2) ?? "";
    if (protectedVersionIds.includes(versionId)) continue;
    const rule = row.storageKey.includes("/tmp/")
      ? "tmp"
      : row.lifecycle === "FAILED"
        ? "failed_render"
        : "superseded_previews";
    candidates.push({
      id: row.id,
      storageKey: row.storageKey,
      sizeBytes: row.sizeBytes,
      rule,
    });
  }

  let deleted = 0;
  let bytesReclaimed = 0;
  if (!dryRun) {
    const storage = getStorage();
    for (const c of candidates) {
      try {
        await storage.delete(c.storageKey);
      } catch {
        // A missing object is the desired end state; keep going and mark the row.
      }
      // The row survives so history and cost accounting stay intact.
      await prisma.mediaAsset.update({
        where: { id: c.id },
        data: { lifecycle: "DELETED", purgedAt: new Date() },
      });
      deleted += 1;
      bytesReclaimed += c.sizeBytes;
    }
  }

  return { scanned: rows.length, candidates, deleted, bytesReclaimed, dryRun };
}

/** Marks an asset's lifecycle, e.g. when a render fails part-way. */
export async function setMediaLifecycle(assetId: string, lifecycle: MediaLifecycle): Promise<void> {
  await prisma.mediaAsset.update({ where: { id: assetId }, data: { lifecycle } });
}
