import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import { sweepMedia, MEDIA_RETENTION_RULES } from "./media-lifecycle";
import { getStorage, tenantMediaKey } from "./context";

let f: Fixture;
let brandId: string;
const old = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

beforeAll(async () => {
  f = await createFixture();
  brandId = f.brandId;
}, 120000);

async function asset(
  scope: "previews" | "uploads" | "renders" | "tmp",
  name: string,
  extra: Record<string, unknown> = {},
) {
  const key = tenantMediaKey({ organizationId: f.orgId, brandId, scope, name });
  await getStorage().put(key, Buffer.from("bytes-for-test"), "image/png");
  return prisma.mediaAsset.create({
    data: {
      brandId,
      kind: "IMAGE",
      storageKey: key,
      url: `/media/${key}`,
      mimeType: "image/png",
      sizeBytes: 14,
      source: "RENDERED",
      createdAt: old,
      ...extra,
    },
  });
}

describe("§8 media lifecycle", () => {
  it("documents rules that only ever target pipeline intermediates", () => {
    expect(MEDIA_RETENTION_RULES.map((r) => r.key)).toEqual([
      "tmp",
      "failed_render",
      "superseded_previews",
    ]);
    for (const r of MEDIA_RETENTION_RULES) expect(r.why.length).toBeGreaterThan(20);
  });

  it("dry runs by default and never deletes on a dry run", async () => {
    const preview = await asset("previews", "frame-1.png");
    const result = await sweepMedia();
    expect(result.dryRun).toBe(true);
    expect(result.deleted).toBe(0);
    expect(result.candidates.some((c) => c.id === preview.id)).toBe(true);
    expect(await getStorage().get(preview.storageKey)).not.toBeNull();
  });

  it("reclaims old intermediates but never uploaded source media", async () => {
    const uploaded = await asset("uploads", "customer-photo.png", { source: "UPLOAD" });
    const consented = await asset("previews", "consented.png", {
      customerConsentConfirmed: true,
    });
    const preview = await asset("previews", "frame-2.png");

    const result = await sweepMedia({ dryRun: false });
    expect(result.deleted).toBeGreaterThan(0);

    const [afterPreview, afterUpload, afterConsent] = await Promise.all([
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: preview.id } }),
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: uploaded.id } }),
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: consented.id } }),
    ]);
    expect(afterPreview.lifecycle).toBe("DELETED");
    expect(afterPreview.purgedAt).not.toBeNull();
    expect(await getStorage().get(preview.storageKey)).toBeNull();

    // The customer's own media is untouched, bytes and all.
    expect(afterUpload.lifecycle).toBe("READY");
    expect(await getStorage().get(uploaded.storageKey)).not.toBeNull();
    expect(afterConsent.lifecycle).toBe("READY");
  });

  it("keeps the row so history and cost accounting survive the purge", async () => {
    const rows = await prisma.mediaAsset.findMany({ where: { brandId, lifecycle: "DELETED" } });
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.sizeBytes).toBeGreaterThan(0);
  });
});
