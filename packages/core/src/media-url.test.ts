import { describe, it, expect, afterEach } from "vitest";
import { resetStorageCache } from "@growthos/integrations";
import { mediaUrl, mediaSignedUrl, withMediaUrl, withMediaUrls } from "./media-url";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  resetStorageCache();
});

/** Moves the app to a different origin the way a deploy would: env change, then rebuild the driver. */
function runningAt(origin: string) {
  process.env.APP_URL = origin;
  delete process.env.STORAGE_DRIVER;
  resetStorageCache();
}

const asset = { id: "a1", storageKey: "org/o1/brand/b1/renders/final.mp4", label: "Final reel" };

describe("§2A media URLs are resolved at read time, never stored", () => {
  it("derives the URL from the storage key and the current origin", () => {
    runningAt("http://localhost:3000");
    expect(mediaUrl(asset)).toBe("http://localhost:3000/media/org/o1/brand/b1/renders/final.mp4");
  });

  it("follows the app across origins with no database rewrite", () => {
    // The asset row is byte-for-byte identical across all three reads. Only the deployment moved.
    runningAt("http://localhost:3000");
    const onLaptop = mediaUrl(asset);
    runningAt("https://staging.growthos.in");
    const onStaging = mediaUrl(asset);
    runningAt("https://app.growthos.in");
    const onProduction = mediaUrl(asset);

    expect(onLaptop).toBe("http://localhost:3000/media/org/o1/brand/b1/renders/final.mp4");
    expect(onStaging).toBe("https://staging.growthos.in/media/org/o1/brand/b1/renders/final.mp4");
    expect(onProduction).toBe("https://app.growthos.in/media/org/o1/brand/b1/renders/final.mp4");

    // The durable half — the path built from storageKey — is identical everywhere.
    const paths = new Set([onLaptop, onStaging, onProduction].map((u) => new URL(u).pathname));
    expect(paths.size).toBe(1);
  });

  it("attaches a resolved url without mutating the row", () => {
    runningAt("https://app.growthos.in");
    const withUrl = withMediaUrl(asset);
    expect(withUrl.url).toBe("https://app.growthos.in/media/org/o1/brand/b1/renders/final.mp4");
    expect(withUrl.label).toBe("Final reel");
    // The source object stays a pure database row; the URL is a view over it.
    expect("url" in asset).toBe(false);
  });

  it("resolves a list", () => {
    runningAt("https://app.growthos.in");
    const out = withMediaUrls([asset, { ...asset, id: "a2", storageKey: "public/logo.png" }]);
    expect(out.map((a) => a.url)).toEqual([
      "https://app.growthos.in/media/org/o1/brand/b1/renders/final.mp4",
      "https://app.growthos.in/media/public/logo.png",
    ]);
  });

  it("signs a URL an off-platform fetcher can use, on the current origin", async () => {
    process.env.AUTH_SECRET = "s".repeat(40);
    runningAt("https://app.growthos.in");
    const signed = await mediaSignedUrl(asset, 600);
    const u = new URL(signed);
    expect(u.origin).toBe("https://app.growthos.in");
    expect(u.pathname).toBe("/media/org/o1/brand/b1/renders/final.mp4");
    expect(u.searchParams.get("sig")).toBeTruthy();
    expect(Number(u.searchParams.get("exp"))).toBeGreaterThan(Date.now() / 1000);
  });
});

describe("§39 private object storage resolves through the app, not the bucket", () => {
  /** Switches the app to S3/R2 the way a production deploy would. */
  function usingS3(extra: Record<string, string> = {}) {
    process.env.APP_URL = "https://app.growthos.in";
    process.env.STORAGE_DRIVER = "s3";
    process.env.S3_BUCKET = "growthos-media";
    process.env.S3_REGION = "auto";
    process.env.S3_ACCESS_KEY_ID = "test-key";
    process.env.S3_SECRET_ACCESS_KEY = "test-secret";
    delete process.env.S3_PUBLIC_URL;
    Object.assign(process.env, extra);
    resetStorageCache();
  }

  it("routes private bucket media through the app so the session is checked", () => {
    usingS3();
    // Not https://growthos-media.s3.auto.amazonaws.com/... — that bucket is private and would
    // 403 in the browser for every image in the product.
    expect(mediaUrl(asset)).toBe("https://app.growthos.in/media/org/o1/brand/b1/renders/final.mp4");
  });

  it("serves straight from a CDN only when one is deliberately configured", () => {
    usingS3({ S3_PUBLIC_URL: "https://cdn.growthos.in" });
    expect(mediaUrl(asset)).toBe("https://cdn.growthos.in/org/o1/brand/b1/renders/final.mp4");
  });

  it("keeps the same media path whichever driver is in use", () => {
    process.env.APP_URL = "https://app.growthos.in";
    delete process.env.STORAGE_DRIVER;
    resetStorageCache();
    const onLocalDisk = mediaUrl(asset);
    usingS3();
    expect(mediaUrl(asset)).toBe(onLocalDisk);
  });
});
