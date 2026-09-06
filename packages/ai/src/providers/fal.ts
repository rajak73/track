import type {
  ImageProvider,
  ImageRequest,
  ImageResponse,
  VideoProvider,
  VideoRequest,
  VideoResponse,
} from "../types";
import { MEDIA_PRICING } from "../pricing";

/** fal.ai adapter using the synchronous queue endpoints. Used when FAL_KEY is set. */
export class FalImageProvider implements ImageProvider {
  readonly name = "fal";
  constructor(private readonly apiKey = process.env.FAL_KEY) {}
  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }
  async generate(req: ImageRequest): Promise<ImageResponse> {
    const started = Date.now();
    const res = await fetch("https://fal.run/fal-ai/flux/schnell", {
      method: "POST",
      headers: { Authorization: `Key ${this.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        prompt: `${req.prompt}. ${req.style ?? ""}`,
        image_size: { width: req.width, height: req.height },
        num_images: 1,
        seed: req.seed,
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok)
      throw new Error(`fal image failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as {
      images: { url: string; width: number; height: number; content_type: string }[];
    };
    const img = data.images[0];
    if (!img) throw new Error("fal returned no image");
    const bytes = Buffer.from(await (await fetch(img.url)).arrayBuffer());
    return {
      bytes,
      mimeType: img.content_type ?? "image/png",
      provider: this.name,
      model: "flux-schnell",
      latencyMs: Date.now() - started,
      costUsd: MEDIA_PRICING["fal-flux-schnell"],
      width: img.width,
      height: img.height,
    };
  }
}

export class FalVideoProvider implements VideoProvider {
  readonly name = "fal";
  constructor(private readonly apiKey = process.env.FAL_KEY) {}
  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }
  async generate(req: VideoRequest): Promise<VideoResponse> {
    const started = Date.now();
    const res = await fetch("https://fal.run/fal-ai/minimax/video-01", {
      method: "POST",
      headers: { Authorization: `Key ${this.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ prompt: req.prompt, aspect_ratio: req.aspect }),
      signal: AbortSignal.timeout(300000),
    });
    if (!res.ok)
      throw new Error(`fal video failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { video: { url: string } };
    const bytes = Buffer.from(await (await fetch(data.video.url)).arrayBuffer());
    return {
      bytes,
      mimeType: "video/mp4",
      placeholder: false,
      provider: this.name,
      model: "minimax-video-01",
      latencyMs: Date.now() - started,
      costUsd: MEDIA_PRICING["fal-video-5s"] * Math.ceil(req.durationSec / 5),
    };
  }
}
