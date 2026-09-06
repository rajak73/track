export type PublishPlatform = "INSTAGRAM" | "YOUTUBE" | "FACEBOOK" | "LINKEDIN";

export interface PublishInput {
  idempotencyKey: string;
  platform: PublishPlatform;
  accountExternalId: string | null;
  accessToken: string | null;
  caption: string;
  title?: string;
  hashtags: string[];
  mediaUrl: string | null;
  mediaType: "IMAGE" | "VIDEO" | "CAROUSEL" | "TEXT";
  carouselUrls?: string[];
  scheduledFor: Date;
  aiDisclosure?: string;
}

export type PublishStage = "UPLOADING" | "PROCESSING" | "PUBLISHED";

export interface PublishResult {
  externalPostId: string;
  externalUrl: string;
  publishedAt: Date;
}

export interface PostMetrics {
  views: number;
  impressions: number;
  reach: number;
  watchTimeSec: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  profileVisits: number;
  linkClicks: number;
  whatsappClicks: number;
  followsGained: number;
}

export interface SocialPublisher {
  readonly platform: PublishPlatform;
  readonly kind: "MOCK" | "REAL";
  isAvailable(): boolean;
  /** Must be idempotent on `idempotencyKey`. */
  publish(
    input: PublishInput,
    onStage?: (stage: PublishStage) => Promise<void> | void,
  ): Promise<PublishResult>;
  fetchMetrics(
    externalPostId: string,
    accessToken: string | null,
    publishedAt: Date,
    seed?: string,
  ): Promise<PostMetrics>;
}

export class PublishError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "PublishError";
  }
}
