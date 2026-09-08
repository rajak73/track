import type {
  PostMetrics,
  PublishInput,
  PublishPlatform,
  PublishResult,
  PublishStage,
  SocialPublisher,
} from "./types";
import { PublishError } from "./types";
import { createHash } from "node:crypto";

function seedNum(seed: string): number {
  return parseInt(createHash("sha256").update(seed).digest("hex").slice(0, 8), 16) / 0xffffffff;
}

/**
 * Mock publisher: realistic state transitions, idempotent by key, optional simulated
 * transient failure (caption containing [fail-once]) to exercise retry paths, and
 * metric curves that grow with post age.
 */
export class MockPublisher implements SocialPublisher {
  readonly kind = "MOCK" as const;
  private readonly published = new Map<string, PublishResult>();
  private readonly failedOnce = new Set<string>();

  constructor(readonly platform: PublishPlatform) {}

  isAvailable(): boolean {
    return true;
  }

  async publish(
    input: PublishInput,
    onStage?: (s: PublishStage) => Promise<void> | void,
  ): Promise<PublishResult> {
    const existing = this.published.get(input.idempotencyKey);
    if (existing) return existing; // idempotent replay
    await onStage?.("UPLOADING");
    if (input.caption.includes("[fail-once]") && !this.failedOnce.has(input.idempotencyKey)) {
      this.failedOnce.add(input.idempotencyKey);
      throw new PublishError("Simulated transient upload failure", true);
    }
    if (input.caption.includes("[fail-always]"))
      throw new PublishError("Simulated permanent rejection (policy)", false);
    await onStage?.("PROCESSING");
    const id = `${this.platform.toLowerCase()}_${createHash("sha1").update(input.idempotencyKey).digest("hex").slice(0, 12)}`;
    // Deliberately not an instagram.com / youtube.com address (pilot UX §18). A demo publication
    // that hands back a real-looking permalink teaches the owner to trust a link that 404s, and
    // makes a screenshot of the demo indistinguishable from a screenshot of a live post.
    const url = `https://mock-publisher.growthos.invalid/${this.platform.toLowerCase()}/${id}`;
    const result = { externalPostId: id, externalUrl: url, publishedAt: new Date() };
    this.published.set(input.idempotencyKey, result);
    return result;
  }

  async fetchMetrics(
    externalPostId: string,
    _token: string | null,
    publishedAt: Date,
    seed = "",
  ): Promise<PostMetrics> {
    const ageHours = Math.max(0.5, (Date.now() - publishedAt.getTime()) / 36e5);
    const s = seedNum(externalPostId + seed);
    // Logistic-ish growth: most views arrive within ~72h.
    const base = 800 + s * 12000;
    const growth = 1 - Math.exp(-ageHours / 30);
    const views = Math.round(base * growth * (this.platform === "YOUTUBE" ? 1.6 : 1));
    const engagement = 0.04 + s * 0.06;
    return {
      views,
      impressions: Math.round(views * 1.15),
      reach: Math.round(views * 0.82),
      watchTimeSec: Math.round(views * (4 + s * 6)),
      likes: Math.round(views * engagement),
      comments: Math.round(views * engagement * 0.06),
      shares: Math.round(views * engagement * 0.12),
      saves: Math.round(views * engagement * 0.2),
      profileVisits: Math.round(views * 0.02),
      linkClicks: Math.round(views * (0.006 + s * 0.01)),
      whatsappClicks: Math.round(views * (0.004 + s * 0.008)),
      followsGained: Math.round(views * 0.003),
    };
  }
}
