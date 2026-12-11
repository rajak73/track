import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ModelRouter } from "./router";
import { MockLLMProvider } from "./providers/mock-llm";
import {
  MockImageProvider,
  MockSpeechProvider,
  MockTranslationProvider,
  MockVideoProvider,
} from "./providers/mock-media";
import { creditsForCost, tokenCostUsd } from "./pricing";
import type { UsageRecord } from "./types";
import { scriptOutput, localizeOutput, brandExtractOutput } from "./tasks/contracts";

function makeRouter(records: UsageRecord[]) {
  return new ModelRouter(
    {
      llm: new MockLLMProvider(),
      image: new MockImageProvider(),
      video: new MockVideoProvider(),
      speech: new MockSpeechProvider(),
      translation: new MockTranslationProvider(),
    },
    {
      record: async (_ctx, u) => {
        records.push(u);
        return "gen_1";
      },
    },
  );
}

describe("ModelRouter", () => {
  it("routes tasks to tiers and records usage", async () => {
    const records: UsageRecord[] = [];
    const router = makeRouter(records);
    const res = await router.runLLM({
      task: "trend_classify",
      input: { title: "Glow up skincare routine" },
      system: "s",
      prompt: "p",
      schema: z.object({ category: z.string() }),
      ctx: { organizationId: "org" },
    });
    expect(res.data.category).toBe("beauty");
    expect(records[0]?.tier).toBe("cheap");
    expect(records[0]?.status).toBe("SUCCESS");
    expect(res.generationId).toBe("gen_1");
  });

  it("answers the in-app assistant honestly when no AI provider is configured", async () => {
    const router = makeRouter([]);
    const res = await router.runLLM({
      task: "chat",
      input: { message: "How do I add a brand?" },
      system: "s",
      prompt: "How do I add a brand?",
      schema: z.object({ message: z.string() }),
      ctx: { organizationId: "org" },
    });
    expect(res.data.message).toMatch(/without an AI provider/);
    expect(res.data.message).toContain("How do I add a brand?");
  });

  it("produces schema-valid scripts and localizations from the mock", async () => {
    const router = makeRouter([]);
    const script = await router.runLLM({
      task: "script_generate",
      input: {
        brain: { brandName: "Aura", industry: "beauty", location: "Mumbai" },
        opportunity: {
          hook: "Stop scrolling if you're in Mumbai",
          cta: "Order on WhatsApp",
          language: "en",
        },
        sceneCount: 5,
      },
      system: "",
      prompt: "",
      schema: scriptOutput,
      ctx: { organizationId: "o" },
    });
    expect(script.data.script).toHaveLength(5);
    const loc = await router.runLLM({
      task: "localize",
      input: { source: script.data, targetLanguage: "hinglish", region: "Delhi" },
      system: "",
      prompt: "",
      schema: localizeOutput,
      ctx: { organizationId: "o" },
    });
    expect(loc.data.hook).toContain("ruk jao");
    expect(loc.data.culturalNotes.length).toBeGreaterThan(0);
    const hi = await router.runLLM({
      task: "localize",
      input: { source: script.data, targetLanguage: "hi" },
      system: "",
      prompt: "",
      schema: localizeOutput,
      ctx: { organizationId: "o" },
    });
    expect(hi.data.hook).toMatch(/[ऀ-ॿ]/);
  });

  it("records failures when schema validation cannot be satisfied", async () => {
    const records: UsageRecord[] = [];
    const router = makeRouter(records);
    await expect(
      router.runLLM({
        task: "trend_classify",
        input: {},
        system: "",
        prompt: "",
        schema: z.object({ definitelyMissing: z.number() }),
        ctx: { organizationId: "o" },
      }),
    ).rejects.toThrow(/Schema validation/);
    expect(records.at(-1)?.status).toBe("FAILED");
  });

  it("brand extraction mock respects industry", async () => {
    const router = makeRouter([]);
    const res = await router.runLLM({
      task: "brand_extract",
      input: { name: "Spice Route", industry: "restaurant" },
      system: "",
      prompt: "",
      schema: brandExtractOutput,
      ctx: { organizationId: "o" },
    });
    expect(res.data.products[0]?.name).toContain("Biryani");
  });

  it("generates media through mock providers", async () => {
    const router = makeRouter([]);
    const img = await router.generateImage(
      { prompt: "Kumkumadi serum on marble", width: 540, height: 960 },
      { organizationId: "o" },
    );
    expect(img.bytes.length).toBeGreaterThan(1000);
    const tts = await router.synthesize(
      { text: "Namaste doston, aaj ka offer dekho", language: "hinglish" },
      { organizationId: "o" },
    );
    expect(tts.bytes.subarray(0, 4).toString()).toBe("RIFF");
    const vid = await router.generateVideo(
      { prompt: "x", durationSec: 5, aspect: "9:16" },
      { organizationId: "o" },
    );
    expect(vid.placeholder).toBe(true);
    // sharp and the WAV encoder are cold on first use; this asserts output shape, not speed.
  }, 30_000);
});

describe("pricing", () => {
  it("computes token cost and credits with margin", () => {
    expect(tokenCostUsd("claude-haiku-4-5", 1_000_000, 0)).toBe(1);
    expect(creditsForCost(0.5)).toBe(10);
    expect(creditsForCost(0, 2)).toBe(2);
  });
});
