import type {
  PostMetrics,
  PublishInput,
  PublishResult,
  PublishStage,
  SocialPublisher,
} from "./types";
import { PublishError } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

/**
 * Instagram Graph API (Content Publishing). Requires a Business/Creator account linked
 * to a Facebook Page, an app with instagram_content_publish, and a long-lived token.
 * Flow: create media container → poll status → publish container.
 */
export class InstagramGraphPublisher implements SocialPublisher {
  readonly platform = "INSTAGRAM" as const;
  readonly kind = "REAL" as const;

  isAvailable(): boolean {
    return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
  }

  async publish(
    input: PublishInput,
    onStage?: (s: PublishStage) => Promise<void> | void,
  ): Promise<PublishResult> {
    if (!input.accessToken || !input.accountExternalId)
      throw new PublishError("Instagram account not connected", false);
    if (!input.mediaUrl && input.mediaType !== "TEXT")
      throw new PublishError("Instagram requires media", false);
    await onStage?.("UPLOADING");
    const caption = [input.caption, input.hashtags.join(" "), input.aiDisclosure]
      .filter(Boolean)
      .join("\n\n");
    const params: Record<string, string> = { access_token: input.accessToken, caption };
    if (input.mediaType === "VIDEO") {
      params.media_type = "REELS";
      params.video_url = input.mediaUrl!;
      params.share_to_feed = "true";
    } else {
      params.image_url = input.mediaUrl!;
    }
    const create = await fetch(`${GRAPH}/${input.accountExternalId}/media`, {
      method: "POST",
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(30000),
    });
    const created = (await create.json()) as {
      id?: string;
      error?: { message: string; code: number };
    };
    if (!create.ok || !created.id)
      throw new PublishError(
        `IG container failed: ${created.error?.message ?? create.status}`,
        create.status >= 500,
      );
    await onStage?.("PROCESSING");
    // Poll container status (video processing)
    for (let i = 0; i < 30; i++) {
      const st = await fetch(
        `${GRAPH}/${created.id}?fields=status_code&access_token=${input.accessToken}`,
        { signal: AbortSignal.timeout(15000) },
      );
      const s = (await st.json()) as { status_code?: string };
      if (s.status_code === "FINISHED") break;
      if (s.status_code === "ERROR") throw new PublishError("IG media processing error", false);
      await new Promise((r) => setTimeout(r, 4000));
    }
    const pub = await fetch(`${GRAPH}/${input.accountExternalId}/media_publish`, {
      method: "POST",
      body: new URLSearchParams({ creation_id: created.id, access_token: input.accessToken }),
      signal: AbortSignal.timeout(30000),
    });
    const published = (await pub.json()) as { id?: string; error?: { message: string } };
    if (!pub.ok || !published.id)
      throw new PublishError(
        `IG publish failed: ${published.error?.message ?? pub.status}`,
        pub.status >= 500,
      );
    const info = await fetch(
      `${GRAPH}/${published.id}?fields=permalink&access_token=${input.accessToken}`,
    );
    const meta = (await info.json()) as { permalink?: string };
    return {
      externalPostId: published.id,
      externalUrl: meta.permalink ?? `https://instagram.com/p/${published.id}`,
      publishedAt: new Date(),
    };
  }

  async fetchMetrics(externalPostId: string, accessToken: string | null): Promise<PostMetrics> {
    if (!accessToken) throw new PublishError("Missing token", false);
    const res = await fetch(
      `${GRAPH}/${externalPostId}/insights?metric=plays,reach,likes,comments,shares,saved,total_interactions,profile_visits&access_token=${accessToken}`,
      { signal: AbortSignal.timeout(15000) },
    );
    const data = (await res.json()) as { data?: { name: string; values: { value: number }[] }[] };
    const get = (n: string) => data.data?.find((d) => d.name === n)?.values?.[0]?.value ?? 0;
    return {
      views: get("plays"),
      impressions: get("plays"),
      reach: get("reach"),
      watchTimeSec: 0,
      likes: get("likes"),
      comments: get("comments"),
      shares: get("shares"),
      saves: get("saved"),
      profileVisits: get("profile_visits"),
      linkClicks: 0,
      whatsappClicks: 0,
      followsGained: 0,
    };
  }
}
