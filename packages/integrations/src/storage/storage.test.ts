import { afterEach, describe, expect, it } from "vitest";
import {
  tenantMediaKey,
  publicMediaKey,
  parseStorageKey,
  signStorageKey,
  verifyStorageSignature,
} from "./keys";
import { workspaceRoot } from "./index";
import path from "node:path";
import os from "node:os";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("§7 tenant-isolated storage keys", () => {
  it("puts the owner in the path", () => {
    const key = tenantMediaKey({
      organizationId: "org_1",
      brandId: "brand_2",
      scope: "renders",
      parts: ["content_3", "version_4"],
      name: "final.mp4",
    });
    expect(key).toBe("org/org_1/brand/brand_2/renders/content_3/version_4/final.mp4");
    const parsed = parseStorageKey(key);
    expect(parsed.organizationId).toBe("org_1");
    expect(parsed.brandId).toBe("brand_2");
    expect(parsed.isPublic).toBe(false);
  });

  it("rejects traversal instead of rewriting it into another tenant's prefix", () => {
    for (const bad of [
      { organizationId: "../x", brandId: "b", scope: "uploads" as const, name: "a.png" },
      { organizationId: "o", brandId: "b/../c", scope: "uploads" as const, name: "a.png" },
      { organizationId: "o", brandId: "b", scope: "uploads" as const, name: "../../a.png" },
      { organizationId: "o", brandId: "b", scope: "uploads" as const, parts: [".."], name: "a.png" },
      { organizationId: "", brandId: "b", scope: "uploads" as const, name: "a.png" },
    ]) {
      expect(() => tenantMediaKey(bad), JSON.stringify(bad)).toThrow(/Invalid storage/);
    }
  });

  it("still resolves the owner of brand-scoped keys written earlier", () => {
    const parsed = parseStorageKey("brands/brand_9/uploads/logo.png");
    expect(parsed.brandId).toBe("brand_9");
    expect(parsed.isLegacy).toBe(true);
    expect(parsed.isPublic).toBe(false);
  });

  it("marks only the deliberate public prefix as public", () => {
    expect(parseStorageKey(publicMediaKey("reel.mp4", "tok123")).isPublic).toBe(true);
    expect(parseStorageKey("org/o/brand/b/renders/reel.mp4").isPublic).toBe(false);
    expect(parseStorageKey("seed/demo.png").isPublic).toBe(false);
  });
});

describe("§42 signed media URLs", () => {
  it("accepts its own signature and rejects tampering", () => {
    process.env.AUTH_SECRET = "s".repeat(40);
    const key = "org/o/brand/b/renders/final.mp4";
    const exp = Math.floor(Date.now() / 1000) + 600;
    const sig = signStorageKey(key, exp);
    expect(verifyStorageSignature(key, exp, sig)).toBe(true);
    expect(verifyStorageSignature("org/o/brand/other/renders/final.mp4", exp, sig)).toBe(false);
    expect(verifyStorageSignature(key, exp + 1, sig)).toBe(false);
    expect(verifyStorageSignature(key, exp, "x".repeat(43))).toBe(false);
  });

  it("rejects an expired signature", () => {
    process.env.AUTH_SECRET = "s".repeat(40);
    const key = "org/o/brand/b/renders/final.mp4";
    const exp = Math.floor(Date.now() / 1000) - 1;
    expect(verifyStorageSignature(key, exp, signStorageKey(key, exp))).toBe(false);
  });
});

describe("workspace root resolution", () => {
  it("finds the workspace root from Next's standalone working directory", () => {
    // Next's standalone server does process.chdir(__dirname), landing six levels below the
    // root. If the search gives up before reaching it, relative STORAGE_LOCAL_DIR paths point
    // at a directory that does not exist and every locally-stored image 404s in production.
    const root = workspaceRoot();
    const standaloneCwd = path.join(root, "apps/web/.next/standalone/apps/web");
    expect(workspaceRoot(standaloneCwd)).toBe(root);
  });

  it("returns the starting directory when there is no workspace above it", () => {
    expect(workspaceRoot(os.tmpdir())).toBe(os.tmpdir());
  });
});
