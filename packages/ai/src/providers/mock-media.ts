import sharp from "sharp";
import type {
  ImageProvider,
  ImageRequest,
  ImageResponse,
  SpeechProvider,
  SpeechRequest,
  SpeechResponse,
  TranslationProvider,
  TranslationRequest,
  TranslationResponse,
  VideoProvider,
  VideoRequest,
  VideoResponse,
} from "../types";
import { hashString } from "../util";

function escapeXml(s: string): string {
  return s.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c] ?? c,
  );
}

function wrap(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars) {
      if (cur) lines.push(cur.trim());
      cur = w;
    } else cur = `${cur} ${w}`;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.slice(0, 6);
}

/** Generates a branded gradient "AI image" placeholder with the prompt rendered as text. */
export class MockImageProvider implements ImageProvider {
  readonly name = "mock";
  isAvailable(): boolean {
    return true;
  }
  async generate(req: ImageRequest): Promise<ImageResponse> {
    const started = Date.now();
    const h = hashString(req.prompt + (req.seed ?? ""));
    const colors = req.brandColors?.length
      ? req.brandColors
      : [`hsl(${h % 360}, 70%, 45%)`, `hsl(${(h + 60) % 360}, 65%, 30%)`];
    const c1 = colors[0] ?? "#6d28d9";
    const c2 = colors[1] ?? colors[0] ?? "#1e1b4b";
    const lines = wrap(req.label ?? req.prompt, Math.floor(req.width / 42));
    const fontSize = Math.round(req.width / 16);
    const textY = req.height / 2 - (lines.length * fontSize) / 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${req.width}" height="${req.height}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <circle cx="${req.width * 0.8}" cy="${req.height * 0.2}" r="${req.width * 0.25}" fill="white" fill-opacity="0.08"/>
      <circle cx="${req.width * 0.15}" cy="${req.height * 0.85}" r="${req.width * 0.3}" fill="white" fill-opacity="0.06"/>
      ${lines.map((l, i) => `<text x="50%" y="${textY + i * fontSize * 1.25}" font-family="Helvetica, Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="white" text-anchor="middle" dominant-baseline="hanging">${escapeXml(l)}</text>`).join("")}
      <text x="50%" y="${req.height - fontSize}" font-family="Helvetica, Arial, sans-serif" font-size="${Math.round(fontSize * 0.45)}" fill="white" fill-opacity="0.7" text-anchor="middle">AI-generated preview (mock provider)</text>
    </svg>`;
    const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
    return {
      bytes,
      mimeType: "image/png",
      provider: this.name,
      model: "mock-image",
      latencyMs: Date.now() - started,
      costUsd: 0,
      width: req.width,
      height: req.height,
    };
  }
}

/** Mock generative video: returns no bytes and flags placeholder so the renderer composes a slideshow instead. */
export class MockVideoProvider implements VideoProvider {
  readonly name = "mock";
  isAvailable(): boolean {
    return true;
  }
  async generate(_req: VideoRequest): Promise<VideoResponse> {
    return {
      bytes: null,
      mimeType: "video/mp4",
      placeholder: true,
      provider: this.name,
      model: "mock-video",
      latencyMs: 5,
      costUsd: 0,
    };
  }
}

/** Produces a valid silent 16kHz mono WAV of the estimated speech duration (≈ 150 wpm). */
export class MockSpeechProvider implements SpeechProvider {
  readonly name = "mock";
  isAvailable(): boolean {
    return true;
  }
  async synthesize(req: SpeechRequest): Promise<SpeechResponse> {
    const words = req.text.trim().split(/\s+/).filter(Boolean).length;
    const durationSec = Math.max(1, Math.min(60, (words / 150) * 60 * (1 / (req.speed ?? 1))));
    const sampleRate = 16000;
    const samples = Math.floor(durationSec * sampleRate);
    const dataSize = samples * 2;
    const buf = Buffer.alloc(44 + dataSize);
    buf.write("RIFF", 0);
    buf.writeUInt32LE(36 + dataSize, 4);
    buf.write("WAVE", 8);
    buf.write("fmt ", 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write("data", 36);
    buf.writeUInt32LE(dataSize, 40);
    return {
      bytes: buf,
      mimeType: "audio/wav",
      durationSec,
      provider: this.name,
      model: "mock-tts",
      latencyMs: 8,
      costUsd: 0,
    };
  }
}

const PHRASES: Record<string, Record<string, string>> = {
  hi: {
    "order now": "अभी ऑर्डर करें",
    "book now": "अभी बुक करें",
    today: "आज",
    free: "मुफ़्त",
    offer: "ऑफ़र",
    "limited time": "सीमित समय",
    "link in bio": "लिंक बायो में",
    "dm us": "हमें DM करें",
  },
  hinglish: {
    "order now": "abhi order karo",
    "book now": "abhi book karo",
    today: "aaj",
    free: "free",
    offer: "offer",
    "limited time": "limited time",
    "link in bio": "link bio mein",
    "dm us": "DM karo",
  },
};

export class MockTranslationProvider implements TranslationProvider {
  readonly name = "mock";
  isAvailable(): boolean {
    return true;
  }
  async translate(req: TranslationRequest): Promise<TranslationResponse> {
    const dict = PHRASES[req.targetLanguage];
    let text = req.text;
    if (dict)
      for (const [k, v] of Object.entries(dict))
        text = text.replace(new RegExp(`\\b${k}\\b`, "gi"), v);
    return { text, provider: this.name, model: "mock-translate", latencyMs: 4, costUsd: 0 };
  }
}
