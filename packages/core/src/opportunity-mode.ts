import {
  CONTENT_DESTINATION_COPY,
  CREATOR_REASONS,
  type ContentDestination,
  type ProductMode,
} from "@growthos/shared";
import { getCreatorProfile, listContentPillars, type ContentPillarView } from "./creator-profile";

/**
 * The one place Business and Creator differ inside the ideas engine.
 *
 * Everything about generating an opportunity — scoring trends, routing creative, planning the
 * reel, budgeting premium seconds — is identical in both modes and stays in `opportunities.ts`
 * untouched. What genuinely differs is three small things: which prompt the model gets, which
 * theme the idea belongs to, and how the reason is phrased. Resolving all three into plain data
 * up front is what keeps the generator from sprouting a branch at every step.
 */

export interface ExplainInput {
  pillarId: string | null;
  usesOwnFootage: boolean;
  trendStatus: string | null;
  usesBrandHistory: boolean;
}

export interface ModeContext {
  mode: ProductMode;
  isCreator: boolean;
  systemPrompt: string;
  /** Which pillar the nth idea of this batch belongs to. Null in Business Mode. */
  pillarFor(index: number): string | null;
  /** Where the nth idea is meant to be posted. Null in Business Mode. */
  destinationFor(index: number): string | null;
  /** Rewrites the ranking explanation for the audience reading it. */
  explain(technical: string, input: ExplainInput): string;
}

const BUSINESS_PROMPT =
  "You are a growth strategist for Indian SMBs. Turn a trend into ONE concrete content opportunity for the brand. Respond in JSON: title, hook (in the requested language; Hinglish must read naturally, never literal translation), concept (3-5 sentences), reason (why now, cite trend status/region), cta, targetAudience.";

/**
 * The creator prompt differs from the business one in three deliberate ways: it asks for an
 * audience outcome rather than an enquiry, it forbids inventing experiences the creator did not
 * have, and it states the copying rule in the imperative. A trend tells us which *pattern* is
 * working; the execution must be the creator's own, and a model asked only to "use the trend"
 * will happily reproduce someone else's video beat for beat.
 */
const CREATOR_PROMPT = [
  "You are a content strategist for Indian short-form creators.",
  "Turn a trend into ONE concrete content idea this creator could film themselves.",
  "Learn the PATTERN from the trend — its format, hook type, pacing, structure — and write an",
  "ORIGINAL execution for this creator's own niche and pillars.",
  "Never reproduce another creator's script, voice, exact video, captions or copyrighted assets.",
  "Never invent a personal experience, result, testimonial, income figure, medical claim or",
  "brand endorsement on the creator's behalf — if the idea needs a personal story, describe the",
  "SHAPE of the story and let the creator supply what actually happened.",
  "Respond in JSON: title, hook (in the requested language; Hinglish must read naturally, never",
  "a literal translation), concept (3-5 sentences describing what to film), reason (why this is",
  "worth posting now), cta (what to ask the viewer to do — follow, comment, save, watch next),",
  "targetAudience.",
].join(" ");

function businessContext(): ModeContext {
  return {
    mode: "BUSINESS",
    isCreator: false,
    systemPrompt: BUSINESS_PROMPT,
    pillarFor: () => null,
    destinationFor: () => null,
    explain: (technical) => technical,
  };
}

/**
 * Creator-facing reasons. The ranking maths is unchanged and shared; only the sentence differs,
 * because "commercialFit 0.72, nicheRelevance 0.81" is not a reason anyone can act on.
 */
function creatorExplanation(
  pillars: ContentPillarView[],
  input: ExplainInput,
  fallback: string,
): string {
  const reasons: string[] = [];
  if (input.trendStatus === "RISING" || input.trendStatus === "EMERGING") {
    reasons.push(CREATOR_REASONS.RISING_FORMAT);
  }
  const pillar = input.pillarId ? pillars.find((p) => p.id === input.pillarId) : null;
  if (pillar) reasons.push(CREATOR_REASONS.PILLAR_MATCH(pillar.name));
  if (input.usesOwnFootage) reasons.push(CREATOR_REASONS.USES_FOOTAGE);
  if (input.usesBrandHistory) reasons.push(CREATOR_REASONS.WORKED_BEFORE);
  if (!reasons.length) reasons.push(CREATOR_REASONS.NICHE_FIT);
  // Keep the technical explanation only when there is genuinely nothing creator-facing to say,
  // rather than shipping an empty card.
  return reasons.length ? reasons.join(" · ") : fallback;
}

export async function modeContext(brandId: string, mode: ProductMode): Promise<ModeContext> {
  if (mode !== "CREATOR") return businessContext();

  const [profile, pillars] = await Promise.all([
    getCreatorProfile(brandId),
    listContentPillars(brandId),
  ]);
  const destinations = (profile?.destinations ?? ["INSTAGRAM_REEL"]) as ContentDestination[];

  return {
    mode: "CREATOR",
    isCreator: true,
    systemPrompt: CREATOR_PROMPT,
    // Round-robin across the creator's pillars so one batch of ideas spreads over the themes
    // they said they post under, instead of five variations of whichever ranked highest.
    pillarFor: (index) => (pillars.length ? (pillars[index % pillars.length]?.id ?? null) : null),
    destinationFor: (index) =>
      destinations.length
        ? CONTENT_DESTINATION_COPY[destinations[index % destinations.length]!]
          ? destinations[index % destinations.length]!
          : null
        : null,
    explain: (technical, input) => creatorExplanation(pillars, input, technical),
  };
}
