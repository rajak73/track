import { InstagramGraphPublisher } from "./instagram";
import { YouTubeDataPublisher } from "./youtube";
import { MockPublisher } from "./mock";
import type { PublishPlatform, SocialPublisher } from "./types";

export * from "./types";
export { MockPublisher, InstagramGraphPublisher, YouTubeDataPublisher };

const mocks = new Map<PublishPlatform, MockPublisher>();

/** Chooses a real publisher only when both credentials exist and the account was connected via a real provider. */
export function getPublisher(platform: PublishPlatform, providerKind: string): SocialPublisher {
  if (providerKind !== "MOCK") {
    if (platform === "INSTAGRAM") {
      const p = new InstagramGraphPublisher();
      if (p.isAvailable()) return p;
    }
    if (platform === "YOUTUBE") {
      const p = new YouTubeDataPublisher();
      if (p.isAvailable()) return p;
    }
  }
  let m = mocks.get(platform);
  if (!m) {
    m = new MockPublisher(platform);
    mocks.set(platform, m);
  }
  return m;
}
