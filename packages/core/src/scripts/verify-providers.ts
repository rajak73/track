/**
 * BRD §31–34 — live provider verification.
 * Makes the MINIMUM number of real calls needed to prove each integration, and records
 * exactly what came back. Never generates more premium footage than necessary.
 */
import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(process.cwd(), ".env") });

const only = process.argv[2];
const log = (s: string) => console.log(s);

if (!only || only === "youtube") {
  log("── YOUTUBE TREND INGESTION ──");
  const { YouTubeTrendProvider } = await import("@growthos/integrations");
  const p = new YouTubeTrendProvider(process.env.YOUTUBE_API_KEY);
  if (!p.isAvailable()) log("SKIP  YOUTUBE_API_KEY not set");
  else {
    try {
      const trends = await p.fetchTrends({ limit: 5 });
      log(`OK    ${trends.length} real India trends fetched (quota cost: 1 unit)`);
      for (const t of trends.slice(0, 3)) {
        log(
          `      "${t.title.slice(0, 58)}" · ${t.creator} · ${t.metrics.views.toLocaleString("en-IN")} views`,
        );
      }
      const sample = trends[0];
      if (sample)
        log(`      provenance: provider=${sample.provider} url=${sample.sourceUrl?.slice(0, 44)}`);
    } catch (e) {
      log(`ERROR ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

if (!only || only === "sarvam") {
  log("\n── SARVAM TTS + TRANSLATION ──");
  const { SarvamSpeechProvider, SarvamTranslationProvider } = await import("@growthos/ai");
  const tts = new SarvamSpeechProvider(process.env.SARVAM_API_KEY);
  const tr = new SarvamTranslationProvider(process.env.SARVAM_API_KEY);
  if (!tts.isAvailable()) log("SKIP  SARVAM_API_KEY not set");
  else {
    try {
      const r = await tr.translate({
        text: "Book your appointment today",
        sourceLanguage: "en",
        targetLanguage: "hi",
        mode: "colloquial",
      });
      log(
        `OK    translate → "${r.text}" (${r.provider}/${r.model}, $${r.costUsd.toFixed(5)}, ${r.latencyMs}ms)`,
      );
    } catch (e) {
      log(`ERROR translate: ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`);
    }
    try {
      const a = await tts.synthesize({ text: "Aaj hi apna slot book karo", language: "hi" });
      const isWav = a.bytes.subarray(0, 4).toString() === "RIFF";
      log(
        `OK    tts → ${(a.bytes.length / 1024).toFixed(1)} KB ${isWav ? "WAV" : a.mimeType} (${a.provider}/${a.model}, $${a.costUsd.toFixed(5)}, ${a.latencyMs}ms)`,
      );
    } catch (e) {
      log(`ERROR tts: ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`);
    }
  }
}

if (only === "fal") {
  log("\n── FAL.AI PREMIUM VIDEO (PAID — minimum clip only) ──");
  const { FalVideoLiveProvider, readFalVideoConfig } = await import("@growthos/ai");
  const cfg = readFalVideoConfig();
  if (!cfg) log("SKIP  FAL_KEY not set");
  else {
    const p = new FalVideoLiveProvider(cfg);
    const est = p.estimate(3);
    log(
      `ESTIMATE ${est.seconds}s via ${est.model} ≈ $${est.costUsd} (cap $${cfg.maxCostUsdPerRender}) withinLimits=${est.withinLimits}`,
    );
    if (!est.withinLimits) log(`SKIP  ${est.reason}`);
    else {
      try {
        const started = Date.now();
        const r = await p.generate({
          prompt: "Close-up of steam rising from a biryani handi, warm light, 9:16",
          durationSec: 3,
          aspect: "9:16",
        });
        log(
          `OK    ${(r.bytes!.length / 1024).toFixed(0)} KB mp4 · requested ${r.requestedDurationSec}s actual ${r.actualDurationSec}s`,
        );
        log(
          `      provider=${r.provider} model=${r.model} externalId=${r.externalId} cost=$${r.costUsd} latency=${Math.round((Date.now() - started) / 1000)}s`,
        );
      } catch (e) {
        log(`ERROR ${e instanceof Error ? e.message.slice(0, 240) : String(e)}`);
      }
    }
  }
}

process.exit(0);
