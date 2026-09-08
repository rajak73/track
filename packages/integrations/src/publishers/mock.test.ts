import { describe, expect, it } from "vitest";
import { MockPublisher } from "./mock";

/**
 * §18. The mock publisher exists so a pilot can be rehearsed end to end without credentials. It
 * must never leave behind an artefact that a customer, a screenshot or a support ticket could
 * mistake for a real post.
 */
describe("the mock publisher does not pretend to be a platform", () => {
  it("returns a link that cannot be mistaken for an Instagram permalink", async () => {
    const p = new MockPublisher("INSTAGRAM");
    const r = await p.publish({
      idempotencyKey: "k1",
      platform: "INSTAGRAM",
      accountExternalId: "acc",
      accessToken: null,
      caption: "hello",
      title: "t",
      hashtags: [],
      mediaUrl: null,
      mediaType: "IMAGE",
      carouselUrls: [],
      scheduledFor: new Date(0),
    });
    expect(r.externalUrl).not.toContain("instagram.com");
    expect(r.externalUrl).toContain(".invalid/");
  });

  it("does the same for YouTube", async () => {
    const p = new MockPublisher("YOUTUBE");
    const r = await p.publish({
      idempotencyKey: "k2",
      platform: "YOUTUBE",
      accountExternalId: "acc",
      accessToken: null,
      caption: "hello",
      title: "t",
      hashtags: [],
      mediaUrl: null,
      mediaType: "VIDEO",
      carouselUrls: [],
      scheduledFor: new Date(0),
    });
    expect(r.externalUrl).not.toContain("youtube.com");
    expect(r.externalUrl).toContain(".invalid/");
  });

  it("still replays idempotently, so a retry never doubles a post", async () => {
    const p = new MockPublisher("INSTAGRAM");
    const input = {
      idempotencyKey: "k3",
      platform: "INSTAGRAM" as const,
      accountExternalId: "acc",
      accessToken: null,
      caption: "hello",
      title: "t",
      hashtags: [],
      mediaUrl: null,
      mediaType: "IMAGE" as const,
      carouselUrls: [],
      scheduledFor: new Date(0),
    };
    const a = await p.publish(input);
    const b = await p.publish(input);
    expect(b.externalPostId).toBe(a.externalPostId);
  });
});
