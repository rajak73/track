import { NextResponse, type NextRequest } from "next/server";
import { getStorage } from "@growthos/core";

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

/** Serves locally-stored media. With S3/R2 storage the public URL points at the bucket instead. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  const { key } = await ctx.params;
  const path = key.join("/");
  if (path.includes("..")) return new NextResponse("Bad key", { status: 400 });
  const bytes = await getStorage().get(path);
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "cache-control": "public, max-age=31536000, immutable",
      "content-length": String(bytes.length),
    },
  });
}
