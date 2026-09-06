import { NextResponse, type NextRequest } from "next/server";
import {
  getStorage,
  authorizeBrand,
  parseStorageKey,
  verifyStorageSignature,
} from "@growthos/core";
import { getSessionUser } from "@/lib/session";

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  pdf: "application/pdf",
};

/**
 * Serves locally-stored media (production activation §42).
 *
 * Customer media is private by default. A request is served when one of these holds:
 *   1. the key carries a valid, unexpired signature (external platform fetch, share link);
 *   2. the caller has a session with read access to the brand that owns the key;
 *   3. the key is under the deliberate `public/` prefix.
 *
 * With S3/R2 storage the canonical URL points at the bucket and this route is unused.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  const { key } = await ctx.params;
  const path = key.join("/");
  if (path.includes("..")) return new NextResponse("Bad key", { status: 400 });

  const parsed = parseStorageKey(path);
  const exp = Number(req.nextUrl.searchParams.get("exp") ?? "");
  const sig = req.nextUrl.searchParams.get("sig");
  const signed = Boolean(sig) && verifyStorageSignature(path, exp, sig!);

  if (!signed && !parsed.isPublic) {
    const user = await getSessionUser();
    if (!user) return new NextResponse("Unauthorized", { status: 401 });
    if (parsed.brandId) {
      try {
        await authorizeBrand(user.id, parsed.brandId, "brand:read");
      } catch {
        // Never distinguish "not yours" from "does not exist".
        return new NextResponse("Not found", { status: 404 });
      }
    } else if (!parsed.isLegacy) {
      return new NextResponse("Not found", { status: 404 });
    }
    // Legacy keys with no owner in the path (demo and seed fixtures) need a session only.
  }

  const bytes = await getStorage().get(path);
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": MIME[ext] ?? "application/octet-stream",
      // Private media must not be cached by shared proxies.
      "cache-control": parsed.isPublic
        ? "public, max-age=31536000, immutable"
        : "private, max-age=3600",
      "content-length": String(bytes.length),
    },
  });
}
