import type { RawTrend, TrendFetchOptions, TrendSourceProvider } from "./types";
import { SEED_TRENDS } from "./seed-trends";

/**
 * The built-in demo trend baseline. Always available, so it is what a brand sees before any real
 * trend source is connected.
 *
 * These trends are invented (see seed-trends.ts) — plausible Indian formats with fictional
 * creators and plausible-looking metrics. They are therefore SYNTHETIC, not CURATED: CURATED in
 * the provenance model means a human verified something that actually happened, and the owner
 * reads that chip as "GrowthOS saw this post". A business owner must never film a Reel because
 * of a trend nobody observed. Operator-curated real trends come through curateTrend() instead,
 * which sets CURATED and records a curator and a reason.
 */
export class ManualTrendProvider implements TrendSourceProvider {
  readonly name = "MANUAL";
  isAvailable(): boolean {
    return true;
  }
  async fetchTrends(opts: TrendFetchOptions): Promise<RawTrend[]> {
    const now = opts.since ?? new Date();
    const items = SEED_TRENDS.filter(
      (t) => !opts.industries?.length || t.industries.some((i) => opts.industries!.includes(i)),
    );
    return items.slice(0, opts.limit ?? items.length).map((t) => {
      const publishedAt = new Date(now.getTime() - t.ageHours * 36e5);
      const platform = t.platform === ("LINKEDIN" as unknown) ? "INSTAGRAM" : t.platform;
      return {
        provider: this.name,
        sourceClass: "SYNTHETIC" as const,
        verificationStatus: "UNVERIFIED" as const,
        fetchedAt: now,
        platform,
        externalId: t.id,
        sourceUrl:
          platform === "YOUTUBE"
            ? `https://youtube.com/shorts/${t.id}`
            : `https://instagram.com/reel/${t.id}`,
        creator: t.creator,
        creatorFollowers: t.followers,
        title: t.title,
        description: t.description,
        transcript: t.transcript,
        hook: t.hook,
        format: t.format,
        category: t.category,
        subCategory: t.subCategory,
        industries: t.industries,
        language: t.language,
        region: t.region,
        city: t.city,
        audio: t.audio,
        hashtags: t.hashtags,
        publishedAt,
        metrics: {
          views: t.views,
          likes: t.likes,
          comments: t.comments,
          shares: t.shares,
          saves: t.saves,
        },
        previousSnapshot: {
          capturedAt: new Date(now.getTime() - 24 * 36e5),
          views: Math.round(t.views * t.prevRatio),
          likes: Math.round(t.likes * t.prevRatio),
          comments: Math.round(t.comments * t.prevRatio),
          shares: Math.round(t.shares * t.prevRatio),
          saves: Math.round(t.saves * t.prevRatio),
        },
      };
    });
  }
}

interface YouTubeVideo {
  id: string;
  snippet: {
    title: string;
    description: string;
    channelTitle: string;
    publishedAt: string;
    tags?: string[];
    thumbnails?: { high?: { url: string } };
    defaultAudioLanguage?: string;
  };
  statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
}

/** YouTube Data API v3 `videos.list?chart=mostPopular&regionCode=IN`. Official, quota-based. */
export class YouTubeTrendProvider implements TrendSourceProvider {
  readonly name = "YOUTUBE";
  constructor(private readonly apiKey = process.env.YOUTUBE_API_KEY) {}
  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }
  async fetchTrends(opts: TrendFetchOptions): Promise<RawTrend[]> {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet,statistics");
    url.searchParams.set("chart", "mostPopular");
    url.searchParams.set("regionCode", "IN");
    url.searchParams.set("maxResults", String(Math.min(opts.limit ?? 25, 50)));
    url.searchParams.set("key", this.apiKey ?? "");
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`YouTube API error ${res.status}`);
    const data = (await res.json()) as { items: YouTubeVideo[] };
    const fetchedAt = new Date();
    return data.items.map((v) => ({
      provider: this.name,
      sourceClass: "REAL" as const,
      verificationStatus: "VERIFIED" as const,
      fetchedAt,
      platform: "YOUTUBE" as const,
      externalId: v.id,
      sourceUrl: `https://www.youtube.com/watch?v=${v.id}`,
      creator: v.snippet.channelTitle,
      title: v.snippet.title,
      description: v.snippet.description?.slice(0, 1000),
      hook: v.snippet.title,
      format: "VOICEOVER_REEL",
      language: v.snippet.defaultAudioLanguage?.startsWith("hi") ? "hi" : "en",
      region: "Pan-India",
      hashtags: (v.snippet.tags ?? [])
        .slice(0, 10)
        .map((t) => `#${t.replace(/\s+/g, "").toLowerCase()}`),
      publishedAt: new Date(v.snippet.publishedAt),
      thumbnailUrl: v.snippet.thumbnails?.high?.url,
      metrics: {
        views: Number(v.statistics.viewCount ?? 0),
        likes: Number(v.statistics.likeCount ?? 0),
        comments: Number(v.statistics.commentCount ?? 0),
        shares: 0,
        saves: 0,
      },
    }));
  }
}

export interface CompetitorPostLike {
  competitorName: string;
  competitorHandle: string;
  competitorFollowers: number;
  platform: "INSTAGRAM" | "YOUTUBE";
  externalId: string | null;
  url: string | null;
  format: string;
  hookType: string | null;
  theme: string | null;
  caption: string | null;
  language: string;
  publishedAt: Date;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  industry: string;
  region: string;
}

/** Turns high-performing competitor posts (supplied via context) into trend candidates scoped to the org. */
export class CompetitorWatchlistProvider implements TrendSourceProvider {
  readonly name = "COMPETITOR";
  isAvailable(): boolean {
    return true;
  }
  async fetchTrends(opts: TrendFetchOptions): Promise<RawTrend[]> {
    const posts = (opts.context?.posts as CompetitorPostLike[] | undefined) ?? [];
    const organizationId = (opts.context?.organizationId as string | undefined) ?? null;
    return posts
      .filter((p) => p.views >= 5000)
      .map((p) => ({
        provider: this.name,
        sourceClass:
          (opts.context?.sourceClass as RawTrend["sourceClass"]) ?? ("SYNTHETIC" as const),
        verificationStatus: "UNVERIFIED" as const,
        fetchedAt: new Date(),
        platform: p.platform,
        externalId: `${p.competitorHandle}:${p.externalId ?? p.publishedAt.toISOString()}`,
        sourceUrl: p.url ?? undefined,
        creator: p.competitorHandle,
        creatorFollowers: p.competitorFollowers,
        title:
          p.caption?.split("\n")[0]?.slice(0, 120) ||
          `${p.competitorName} ${p.format.toLowerCase().replace(/_/g, " ")}`,
        description: p.caption ?? "",
        hook: p.caption?.split("\n")[0] ?? "",
        format: p.format,
        category: p.industry,
        subCategory: p.theme ?? "",
        industries: [p.industry],
        language: p.language,
        region: p.region,
        hashtags: (p.caption?.match(/#\w+/g) ?? []).slice(0, 10),
        publishedAt: p.publishedAt,
        metrics: {
          views: p.views,
          likes: p.likes,
          comments: p.comments,
          shares: p.shares,
          saves: Math.round(p.likes * 0.15),
        },
        organizationId,
      }));
  }
}

/** Converts user-pasted URLs into a trend candidate (metadata via oEmbed when reachable, else URL heuristics). */
export class UserSubmittedURLProvider implements TrendSourceProvider {
  readonly name = "USER_URL";
  isAvailable(): boolean {
    return true;
  }
  async fetchTrends(opts: TrendFetchOptions): Promise<RawTrend[]> {
    const url = opts.context?.url as string | undefined;
    if (!url) return [];
    const organizationId = (opts.context?.organizationId as string | undefined) ?? null;
    const note = (opts.context?.note as string | undefined) ?? "";
    const parsed = new URL(url);
    const isYt = /youtube\.com|youtu\.be/.test(parsed.hostname);
    const platform = isYt ? ("YOUTUBE" as const) : ("INSTAGRAM" as const);
    let title = note || `Submitted ${platform.toLowerCase()} post`;
    let creator: string | undefined;
    let thumbnailUrl: string | undefined;
    if (isYt) {
      try {
        const o = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
          { signal: AbortSignal.timeout(5000) },
        );
        if (o.ok) {
          const d = (await o.json()) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          title = d.title ?? title;
          creator = d.author_name;
          thumbnailUrl = d.thumbnail_url;
        }
      } catch {
        /* offline: keep heuristics */
      }
    }
    const idMatch = parsed.pathname.match(/\/(reel|p|shorts|watch)\/?([\w-]+)?/);
    const externalId =
      parsed.searchParams.get("v") ?? idMatch?.[2] ?? parsed.pathname.replace(/\W+/g, "-");
    return [
      {
        provider: this.name,
        sourceClass: "USER_SUPPLIED" as const,
        verificationStatus: "UNVERIFIED" as const,
        fetchedAt: new Date(),
        platform,
        externalId: `${organizationId ?? "global"}:${externalId}`,
        sourceUrl: url,
        creator,
        title,
        description: note,
        hook: title,
        format: parsed.pathname.includes("/p/") ? "IMAGE" : "TEMPLATE_REEL",
        language: "en",
        region: "Pan-India",
        hashtags: [],
        publishedAt: new Date(),
        thumbnailUrl,
        metrics: { views: 0, likes: 0, comments: 0, shares: 0, saves: 0 },
        organizationId,
      },
    ];
  }
}

/** Placeholders for licensed data / Meta official APIs. Explicitly unavailable until credentials & agreements exist. */
export class LicensedTrendProvider implements TrendSourceProvider {
  readonly name = "LICENSED";
  isAvailable(): boolean {
    return false;
  }
  async fetchTrends(): Promise<RawTrend[]> {
    return [];
  }
}

export class MetaTrendProvider implements TrendSourceProvider {
  readonly name = "META";
  isAvailable(): boolean {
    return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET) && false; // hashtag search API requires app review
  }
  async fetchTrends(): Promise<RawTrend[]> {
    return [];
  }
}

export function createTrendProviders(env: NodeJS.ProcessEnv = process.env): TrendSourceProvider[] {
  return [
    new ManualTrendProvider(),
    new YouTubeTrendProvider(env.YOUTUBE_API_KEY),
    new CompetitorWatchlistProvider(),
    new UserSubmittedURLProvider(),
    new LicensedTrendProvider(),
    new MetaTrendProvider(),
  ];
}
