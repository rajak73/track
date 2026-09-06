import type {
  SpeechProvider,
  SpeechRequest,
  SpeechResponse,
  TranslationProvider,
  TranslationRequest,
  TranslationResponse,
} from "../types";
import { MEDIA_PRICING } from "../pricing";

const SARVAM_BASE = "https://api.sarvam.ai";
const LANG_CODES: Record<string, string> = {
  en: "en-IN",
  hi: "hi-IN",
  hinglish: "hi-IN",
  ta: "ta-IN",
  te: "te-IN",
  bn: "bn-IN",
  mr: "mr-IN",
  gu: "gu-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  pa: "pa-IN",
};

/** Sarvam AI — Indic translation + TTS. Used when SARVAM_API_KEY is set. */
export class SarvamTranslationProvider implements TranslationProvider {
  readonly name = "sarvam";
  constructor(private readonly apiKey = process.env.SARVAM_API_KEY) {}
  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }
  async translate(req: TranslationRequest): Promise<TranslationResponse> {
    const started = Date.now();
    const res = await fetch(`${SARVAM_BASE}/translate`, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey ?? "", "content-type": "application/json" },
      body: JSON.stringify({
        input: req.text,
        source_language_code: LANG_CODES[req.sourceLanguage] ?? "en-IN",
        target_language_code: LANG_CODES[req.targetLanguage] ?? "hi-IN",
        mode:
          req.mode === "code-mixed" || req.targetLanguage === "hinglish"
            ? "code-mixed"
            : req.mode === "colloquial"
              ? "modern-colloquial"
              : "formal",
        model: "mayura:v1",
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok)
      throw new Error(`Sarvam translate failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { translated_text: string };
    return {
      text: data.translated_text,
      provider: this.name,
      model: "mayura:v1",
      latencyMs: Date.now() - started,
      costUsd: (req.text.length / 1000) * MEDIA_PRICING["sarvam-translate-per-1k-chars"],
    };
  }
}

export class SarvamSpeechProvider implements SpeechProvider {
  readonly name = "sarvam";
  constructor(private readonly apiKey = process.env.SARVAM_API_KEY) {}
  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }
  async synthesize(req: SpeechRequest): Promise<SpeechResponse> {
    const started = Date.now();
    const res = await fetch(`${SARVAM_BASE}/text-to-speech`, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey ?? "", "content-type": "application/json" },
      body: JSON.stringify({
        inputs: [req.text.slice(0, 500)],
        target_language_code: LANG_CODES[req.language] ?? "hi-IN",
        speaker: req.voice ?? "meera",
        pace: req.speed ?? 1,
        speech_sample_rate: 22050,
        model: "bulbul:v1",
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok)
      throw new Error(`Sarvam TTS failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { audios: string[] };
    const bytes = Buffer.from(data.audios[0] ?? "", "base64");
    const words = req.text.split(/\s+/).length;
    return {
      bytes,
      mimeType: "audio/wav",
      durationSec: (words / 150) * 60,
      provider: this.name,
      model: "bulbul:v1",
      latencyMs: Date.now() - started,
      costUsd: (req.text.length / 1000) * MEDIA_PRICING["sarvam-tts-per-1k-chars"],
    };
  }
}
