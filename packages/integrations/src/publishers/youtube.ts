import type {
  PostMetrics,
  PublishInput,
  PublishResult,
  PublishStage,
  SocialPublisher,
} from "./types";
import { PublishError } from "./types";

/** YouTube Data API v3 resumable upload for Shorts (vertical video ≤ 60s). */
export class YouTubeDataPublisher implements SocialPublisher {
  readonly platform = "YOUTUBE" as const;
  readonly kind = "REAL" as const;

  isAvailable(): boolean {
    return Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET);
  }

  async publish(
    input: PublishInput,
    onStage?: (s: PublishStage) => Promise<void> | void,
  ): Promise<PublishResult> {
    if (!input.accessToken) throw new PublishError("YouTube account not connected", false);
    if (!input.mediaUrl || input.mediaType !== "VIDEO")
      throw new PublishError("YouTube requires a video", false);
    await onStage?.("UPLOADING");
    const media = await fetch(input.mediaUrl, { signal: AbortSignal.timeout(60000) });
    if (!media.ok) throw new PublishError("Could not download rendered media", true);
    const bytes = Buffer.from(await media.arrayBuffer());
    const metadata = {
      snippet: {
        title: (input.title ?? input.caption.split("\n")[0] ?? "Short").slice(0, 100),
        description: [input.caption, input.hashtags.join(" "), input.aiDisclosure]
          .filter(Boolean)
          .join("\n\n"),
        tags: input.hashtags.map((h) => h.replace("#", "")),
      },
      status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
    };
    const init = await fetch(
      "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.accessToken}`,
          "Content-Type": "application/json",
          "X-Upload-Content-Type": "video/mp4",
          "X-Upload-Content-Length": String(bytes.length),
        },
        body: JSON.stringify(metadata),
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!init.ok)
      throw new PublishError(
        `YouTube init failed: ${init.status}`,
        init.status >= 500 || init.status === 429,
      );
    const location = init.headers.get("location");
    if (!location) throw new PublishError("YouTube did not return upload URL", true);
    await onStage?.("PROCESSING");
    const up = await fetch(location, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4", "Content-Length": String(bytes.length) },
      body: bytes,
      signal: AbortSignal.timeout(600000),
    });
    const data = (await up.json()) as { id?: string; error?: { message: string } };
    if (!up.ok || !data.id)
      throw new PublishError(
        `YouTube upload failed: ${data.error?.message ?? up.status}`,
        up.status >= 500,
      );
    return {
      externalPostId: data.id,
      externalUrl: `https://youtube.com/shorts/${data.id}`,
      publishedAt: new Date(),
    };
  }

  async fetchMetrics(externalPostId: string, accessToken: string | null): Promise<PostMetrics> {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${externalPostId}`,
      {
        headers: { Authorization: `Bearer ${accessToken ?? ""}` },
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = (await res.json()) as {
      items?: { statistics: { viewCount?: string; likeCount?: string; commentCount?: string } }[];
    };
    const s = data.items?.[0]?.statistics ?? {};
    const views = Number(s.viewCount ?? 0);
    return {
      views,
      impressions: views,
      reach: views,
      watchTimeSec: 0,
      likes: Number(s.likeCount ?? 0),
      comments: Number(s.commentCount ?? 0),
      shares: 0,
      saves: 0,
      profileVisits: 0,
      linkClicks: 0,
      whatsappClicks: 0,
      followsGained: 0,
    };
  }
}
