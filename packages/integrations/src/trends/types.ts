export interface RawTrend {
  provider: string;
  /** Provenance class for everything this provider returns (BR-004). */
  sourceClass?: "REAL" | "CURATED" | "USER_SUPPLIED" | "SYNTHETIC" | "MOCK";
  verificationStatus?: "UNVERIFIED" | "CURATED" | "VERIFIED";
  /** When the provider actually observed these metrics. */
  fetchedAt?: Date;
  platform: "INSTAGRAM" | "YOUTUBE" | "FACEBOOK" | "LINKEDIN";
  externalId: string;
  sourceUrl?: string;
  creator?: string;
  creatorFollowers?: number;
  title: string;
  description?: string;
  transcript?: string;
  hook?: string;
  format?: string;
  category?: string;
  subCategory?: string;
  industries?: string[];
  language?: string;
  region?: string;
  city?: string;
  audio?: string;
  hashtags?: string[];
  publishedAt: Date;
  thumbnailUrl?: string;
  metrics: { views: number; likes: number; comments: number; shares: number; saves: number };
  /** Optional earlier snapshot for velocity computation (mock providers supply this). */
  previousSnapshot?: {
    capturedAt: Date;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
  };
  organizationId?: string | null;
}

export interface TrendFetchOptions {
  region?: string;
  industries?: string[];
  limit?: number;
  since?: Date;
  /** Provider-specific context (e.g. organizationId, brandId, competitor posts) */
  context?: Record<string, unknown>;
}

export interface TrendSourceProvider {
  readonly name: string;
  isAvailable(): boolean;
  fetchTrends(opts: TrendFetchOptions): Promise<RawTrend[]>;
}
