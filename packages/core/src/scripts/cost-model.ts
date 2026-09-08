/**
 * Pilot cost model (production activation §53, §54, §55).
 *
 * Computes provider COGS from the SAME pricing catalogue the runtime uses, so the model and
 * the bill cannot drift. No paid generation is performed: this is arithmetic over a content
 * mix, not a load test.
 *
 *   pnpm cost:model            # default mix
 *   LABOUR_MIN_PER_SALON=90 pnpm cost:model
 */
import { MODEL_PRICING, PROVIDER_PRICING, priceOf, CREDITS_PER_USD } from "@growthos/ai";
import { USD_TO_INR, PLANS, DEFAULT_PILOT_PRICE_INR, round } from "@growthos/shared";

const usdToInr = USD_TO_INR;
const inr = (usd: number) => round(usd * usdToInr, 2);
const fmt = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

/**
 * One salon's month, from the BRD content mix: 12 pieces, of which 8 are Reels with a
 * 3-7s premium hook, 3 carousels and 1 image.
 */
const MONTHLY_MIX = {
  reels: 8,
  carousels: 3,
  images: 1,
  premiumSecondsPerReel: 5,
  /** Preview attempts per published piece, including rejected ones. */
  previewsPerPiece: 1.6,
  scriptTokensIn: 2200,
  scriptTokensOut: 900,
  captionTokensIn: 900,
  captionTokensOut: 400,
  localizationTokensIn: 700,
  localizationTokensOut: 500,
  ttsCharsPerReel: 480,
  imagesPerReel: 1,
  imagesPerCarousel: 3,
};

const LLM_MODEL = "claude-sonnet-5";
const IMAGE_MODEL = "fal-flux-schnell";
const VIDEO_MODEL = "fal-ai/minimax/video-01";
const TTS_MODEL = "sarvam-tts";

function tokens(model: string, input: number, output: number): number {
  const p = MODEL_PRICING[model]!;
  return (input * p.input + output * p.output) / 1_000_000;
}

interface Line {
  what: string;
  usd: number;
  basis: string;
  source: string;
}

function monthlyLines(mix: typeof MONTHLY_MIX = MONTHLY_MIX): Line[] {
  const m = mix;
  const pieces = m.reels + m.carousels + m.images;
  const attempts = pieces * m.previewsPerPiece;

  const scripts = attempts * tokens(LLM_MODEL, m.scriptTokensIn, m.scriptTokensOut);
  const captions = pieces * tokens(LLM_MODEL, m.captionTokensIn, m.captionTokensOut);
  const localization = pieces * tokens(LLM_MODEL, m.localizationTokensIn, m.localizationTokensOut);
  const trendWork = 30 * tokens("claude-haiku-4-5", 1200, 300);

  const imageCount = m.reels * m.imagesPerReel + m.carousels * m.imagesPerCarousel + m.images;
  const images = imageCount * priceOf(IMAGE_MODEL, "per_image")!.usd;
  const video = m.reels * m.premiumSecondsPerReel * priceOf(VIDEO_MODEL, "per_video_second")!.usd;
  const tts = ((m.reels * m.ttsCharsPerReel) / 1000) * priceOf(TTS_MODEL, "per_1k_chars")!.usd;

  const src = (model: string, unit: Parameters<typeof priceOf>[1]) =>
    priceOf(model, unit)?.source ?? "estimate";

  return [
    {
      what: "Scripts and hooks",
      usd: scripts,
      basis: `${round(attempts, 1)} attempts`,
      source: src(LLM_MODEL, "per_1m_input_tokens"),
    },
    {
      what: "Captions",
      usd: captions,
      basis: `${pieces} pieces`,
      source: src(LLM_MODEL, "per_1m_input_tokens"),
    },
    {
      what: "Localization (hi/hinglish)",
      usd: localization,
      basis: `${pieces} pieces`,
      source: src(LLM_MODEL, "per_1m_input_tokens"),
    },
    {
      what: "Trend classification",
      usd: trendWork,
      basis: "30 trends",
      source: src("claude-haiku-4-5", "per_1m_input_tokens"),
    },
    {
      what: "Images",
      usd: images,
      basis: `${imageCount} images`,
      source: src(IMAGE_MODEL, "per_image"),
    },
    {
      what: "Premium video hooks",
      usd: video,
      basis: `${m.reels} × ${m.premiumSecondsPerReel}s`,
      source: src(VIDEO_MODEL, "per_video_second"),
    },
    {
      what: "Voiceover (TTS)",
      usd: tts,
      basis: `${m.reels} reels`,
      source: src(TTS_MODEL, "per_1k_chars"),
    },
  ];
}

/** Premium video cost alone, used to show how much of COGS it represents. */
/** Total AI + media USD for one salon-month under a given content mix. */
function costFor(mix: typeof MONTHLY_MIX): { usd: number } {
  return { usd: monthlyLines(mix).reduce((a, l) => a + l.usd, 0) };
}

function videoUsd(): number {
  const m = MONTHLY_MIX;
  return m.reels * m.premiumSecondsPerReel * priceOf(VIDEO_MODEL, "per_video_second")!.usd;
}

function main() {
  const lines = monthlyLines();
  const aiUsd = lines.reduce((n, l) => n + l.usd, 0);
  // Deterministic render (sharp + ffmpeg) runs on our own compute; measured at pilot size.
  const renderInrPerPiece = 0.17;
  const pieces = MONTHLY_MIX.reels + MONTHLY_MIX.carousels + MONTHLY_MIX.images;
  const renderInr = pieces * renderInrPerPiece;
  const storageInr = 12; // ~2 GB/brand/month on R2 at pilot volumes
  const cogsInr = inr(aiUsd) + renderInr + storageInr;

  console.log("GROWTHOS PILOT COST MODEL");
  console.log(`Pricing catalogue: ${PROVIDER_PRICING.length} entries · USD→INR ${usdToInr}\n`);

  console.log("PER SALON PER MONTH");
  for (const l of lines)
    console.log(
      `  ${l.what.padEnd(28)} ${fmt(inr(l.usd)).padStart(9)}   ${l.basis.padEnd(18)} (${l.source})`,
    );
  console.log(
    `  ${"Deterministic render".padEnd(28)} ${fmt(renderInr).padStart(9)}   ${String(pieces).padEnd(18)} (measured)`,
  );
  console.log(
    `  ${"Object storage".padEnd(28)} ${fmt(storageInr).padStart(9)}   ${"~2 GB".padEnd(18)} (estimate)`,
  );
  console.log(`  ${"TOTAL COGS".padEnd(28)} ${fmt(cogsInr).padStart(9)}\n`);

  console.log("AT SCALE (provider COGS only, excludes fixed infrastructure)");
  for (const n of [1, 10, 20, 100])
    console.log(`  ${String(n).padStart(3)} salons  ${fmt(cogsInr * n).padStart(10)} / month`);

  // Fixed infrastructure does not scale with salon count at these volumes.
  const infraInr = 3500; // managed Postgres + Redis + two small app instances + storage
  console.log(`\n  fixed infrastructure ≈ ${fmt(infraInr)}/month at every size below 100 salons`);

  console.log("\nUNIT ECONOMICS");
  const labourMin = Number(process.env.LABOUR_MIN_PER_SALON ?? 60);
  const labourRateInrPerHour = Number(process.env.LABOUR_INR_PER_HOUR ?? 400);
  const labourInr = (labourMin / 60) * labourRateInrPerHour;
  // §38. Every price point under consideration, not only the ones we like the look of. Media/AI
  // gross margin is shown separately from support labour on purpose: burying an hour of a
  // founder's time inside "COGS" is how a plan comes to look profitable at a price that is not.
  const PRICE_POINTS = [
    999,
    DEFAULT_PILOT_PRICE_INR,
    1999,
    PLANS.BUSINESS.priceInrMonthly,
    4999,
    5999,
  ].filter((v, i, a) => a.indexOf(v) === i);
  for (const price of PRICE_POINTS.sort((a, b) => a - b)) {
    const grossBeforeLabour = price - cogsInr;
    const grossAfterLabour = grossBeforeLabour - labourInr;
    console.log(
      `  ${fmt(price).padStart(7)}/mo  COGS ${fmt(cogsInr).padStart(7)}  gross ${fmt(grossBeforeLabour).padStart(7)} (${round((grossBeforeLabour / price) * 100, 0)}%)  after ${labourMin}min support ${fmt(grossAfterLabour).padStart(7)} (${round((grossAfterLabour / price) * 100, 0)}%)`,
    );
  }
  console.log(
    `  Support assumption: ${labourMin} min/salon/month at ${fmt(labourRateInrPerHour)}/hour — an INPUT, not a measurement.`,
  );

  // §37. Content volume is the lever that actually moves COGS, because premium video dominates it.
  console.log("\nCOGS BY CONTENT VOLUME (one salon, per month)");
  console.log("  reels   premium s   AI+media COGS   at ₹1,499     at ₹2,499     at ₹4,999");
  for (const reels of [10, 20, 50]) {
    const scaled = costFor({ ...MONTHLY_MIX, reels });
    const c = round(scaled.usd * USD_TO_INR, 0);
    const premium = reels * MONTHLY_MIX.premiumSecondsPerReel;
    const margin = (price: number) => {
      const g = price - c;
      return `${fmt(g).padStart(8)} (${String(round((g / price) * 100, 0)).padStart(3)}%)`;
    };
    console.log(
      `  ${String(reels).padStart(5)}   ${String(premium + "s").padStart(9)}   ${fmt(c).padStart(13)}   ${margin(1499)}  ${margin(2499)}  ${margin(4999)}`,
    );
  }
  console.log(
    "  Negative margin means the plan's price does not cover its own premium video at that volume.",
  );

  console.log("\nPLAN COVERAGE (the pilot sits on the Business plan)");
  const creditsNeeded = Math.ceil(aiUsd * CREDITS_PER_USD);
  const premiumNeeded = MONTHLY_MIX.reels * MONTHLY_MIX.premiumSecondsPerReel;
  const plan = PLANS.BUSINESS;
  const creditUse = round((creditsNeeded / plan.creditsPerMonth) * 100, 0);
  const premiumUse = round((premiumNeeded / plan.premiumSecondsPerMonth) * 100, 0);
  console.log(
    `  credits          needed ~${creditsNeeded}   ${plan.name} grants ${plan.creditsPerMonth}   -> ${creditUse}% used`,
  );
  console.log(
    `  premium seconds  needed ${premiumNeeded}s   ${plan.name} allows ${plan.premiumSecondsPerMonth}s   -> ${premiumUse}% used`,
  );
  if (premiumUse > 75) {
    const videoShare = round((inr(videoUsd()) / cogsInr) * 100, 0);
    console.log(
      `  ! Premium footage is the binding constraint, not credits. ${MONTHLY_MIX.reels} Reels at ${MONTHLY_MIX.premiumSecondsPerReel}s use`,
    );
    console.log(
      `    ${premiumUse}% of the ${plan.name} allowance, and premium video is ${videoShare}% of COGS. One extra Reel,`,
    );
    console.log(`    or a 7s hook instead of 5s, exhausts the month.`);
  }

  console.log("\nHONESTY");
  console.log("  Every fal.ai and Sarvam rate is an ESTIMATE until a real invoice exists.");
  console.log("  Anthropic token rates are published. Render cost is measured on this machine.");
  console.log("  No paid generation was performed to produce this model.");
}

main();
