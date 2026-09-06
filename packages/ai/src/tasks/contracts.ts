import { z } from "zod";
import type { ModelTier } from "../types";

// ---- Task inputs are documented here so mock + real providers agree on shape ----

export const sceneSchema = z.object({
  index: z.number().int(),
  durationSec: z.number(),
  onScreenText: z.string(),
  voiceover: z.string().default(""),
  visual: z.string().default(""),
});
export type Scene = z.infer<typeof sceneSchema>;

export const brandExtractOutput = z.object({
  brandDescription: z.string(),
  industry: z.string(),
  subIndustry: z.string(),
  products: z.array(z.object({ name: z.string(), description: z.string(), price: z.string() })),
  targetAudiences: z.array(z.string()),
  personas: z.array(z.object({ name: z.string(), description: z.string() })),
  usps: z.array(z.string()),
  painPoints: z.array(z.string()),
  brandVoice: z.string(),
  brandTone: z.array(z.string()),
  vocabulary: z.array(z.string()),
  ctas: z.array(z.string()),
  priceRange: z.string(),
  visualStyle: z.string(),
  contentObjectives: z.array(z.string()),
  competitors: z.array(z.string()),
  brandSafetyRules: z.array(z.string()),
});
export type BrandExtractOutput = z.infer<typeof brandExtractOutput>;

export const trendClassifyOutput = z.object({
  category: z.string(),
  subCategory: z.string(),
  industries: z.array(z.string()),
  language: z.string(),
  hookType: z.string(),
  commercialIntent: z.number().min(0).max(1),
  brandSafety: z.number().min(0).max(1),
  adaptability: z.number().min(0).max(1),
});
export type TrendClassifyOutput = z.infer<typeof trendClassifyOutput>;

export const opportunityOutput = z.object({
  title: z.string(),
  hook: z.string(),
  concept: z.string(),
  reason: z.string(),
  cta: z.string(),
  targetAudience: z.string(),
});
export type OpportunityOutput = z.infer<typeof opportunityOutput>;

export const scriptOutput = z.object({
  hook: z.string(),
  caption: z.string(),
  script: z.array(sceneSchema),
  cta: z.string(),
  hashtags: z.array(z.string()),
});
export type ScriptOutput = z.infer<typeof scriptOutput>;

export const localizeOutput = z.object({
  hook: z.string(),
  caption: z.string(),
  script: z.array(sceneSchema),
  cta: z.string(),
  hashtags: z.array(z.string()),
  culturalNotes: z.array(z.string()),
});
export type LocalizeOutput = z.infer<typeof localizeOutput>;

export const hooksOutput = z.object({ hooks: z.array(z.string()) });
export const captionOutput = z.object({ caption: z.string(), hashtags: z.array(z.string()) });

/** Task → tier routing. Cheap models for classification/extraction; medium for creative work; premium reserved. */
export const TASK_TIERS: Record<string, ModelTier> = {
  brand_extract: "medium",
  trend_classify: "cheap",
  language_detect: "cheap",
  opportunity_generate: "medium",
  script_generate: "medium",
  hooks_generate: "medium",
  caption_rewrite: "cheap",
  localize: "medium",
  trend_reasoning: "premium",
};

export function tierForTask(task: string): ModelTier {
  return TASK_TIERS[task] ?? "medium";
}
