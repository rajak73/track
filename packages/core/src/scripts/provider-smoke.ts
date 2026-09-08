/**
 * Opt-in real-provider smoke tests (§48, §49).
 *
 * Normal CI must never depend on a paid provider, and a test suite must never be able to spend
 * real money by accident. So these live outside `pnpm verify` entirely: each target refuses to
 * run unless its own credentials are present, does the smallest real operation that proves the
 * adapter works end to end, and reports what it cost.
 *
 * They exist so that activating a provider is "add a key, run one command" rather than "change
 * code and hope". Every target reaches the provider through the same abstraction the product
 * uses — never a bespoke HTTP call — so a green result means the product works, not the script.
 *
 *   pnpm smoke:provider:storage
 *   pnpm smoke:provider:llm
 *   pnpm smoke:provider:fal        # ONE 3-5s clip, hard-capped
 *   pnpm smoke:provider:email      # needs SMOKE_EMAIL_TO
 *   pnpm smoke:provider:youtube
 *   pnpm smoke:provider:razorpay   # test keys only, refuses live
 *   pnpm smoke:provider:sarvam
 *   pnpm smoke:providers           # every target whose credentials exist
 */
import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(process.cwd(), ".env") });

const { currentEnvironment, resolvePaymentMode } = await import("@growthos/shared");

type Outcome = "PASS" | "FAIL" | "SKIPPED";
interface Result {
  target: string;
  outcome: Outcome;
  detail: string;
  /** Real money spent by this target, as far as it can be known. */
  costUsd?: number;
}

const results: Result[] = [];
const ok = (target: string, detail: string, costUsd?: number) =>
  results.push({ target, outcome: "PASS", detail, costUsd });
const fail = (target: string, detail: string) => results.push({ target, outcome: "FAIL", detail });
const skip = (target: string, detail: string) =>
  results.push({ target, outcome: "SKIPPED", detail });

const has = (k: string) => typeof process.env[k] === "string" && process.env[k]!.trim().length > 0;
/** Never print a credential. Only ever whether it exists. */
const state = (...keys: string[]) =>
  keys.map((k) => `${k}=${has(k) ? "CONFIGURED" : "NOT_CONFIGURED"}`).join(" ");

// ---------------------------------------------------------------------------- storage
async function smokeStorage() {
  const t = "storage";
  const { s3Configured, getStorage, resetStorageCache } = await import("@growthos/integrations");
  if (!s3Configured()) {
    skip(
      t,
      `no object storage configured — ${state("S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY")}`,
    );
    return;
  }
  resetStorageCache();
  const driver = getStorage();
  if (driver.name !== "s3") {
    fail(
      t,
      `credentials are present but getStorage() returned "${driver.name}" — check STORAGE_DRIVER`,
    );
    return;
  }
  const key = `smoke/${Date.now()}-provider-smoke.txt`;
  const body = Buffer.from(`growthos provider smoke ${new Date().toISOString()}\n`);
  try {
    const put = await driver.put(key, body, "text/plain");
    const read = await driver.get(key);
    if (!read || !read.equals(body)) throw new Error("read back did not match what was written");

    const meta = await driver.head(key);
    const signed = await driver.signedUrl(key, 60);
    if (!/^https?:\/\//.test(signed))
      throw new Error(`signed URL is not a URL: ${signed.slice(0, 20)}`);

    // A signed URL must actually serve the bytes, from outside the process that made it.
    const fetched = await fetch(signed);
    if (!fetched.ok) throw new Error(`signed URL returned HTTP ${fetched.status}`);
    const bytes = Buffer.from(await fetched.arrayBuffer());
    if (!bytes.equals(body)) throw new Error("signed URL served different bytes");

    // And the object must NOT be readable without the signature.
    const bare = `${put.url.split("?")[0]}`;
    const unsigned = await fetch(bare).catch(() => null);
    const publiclyReadable = Boolean(unsigned?.ok);

    await driver.delete(key);
    const afterDelete = await driver.get(key);
    if (afterDelete) throw new Error("object still readable after delete");

    ok(
      t,
      `put/get/head/signed-url/delete all worked on ${driver.name}` +
        `; mime=${meta?.mimeType ?? "n/a"}; size=${meta?.sizeBytes ?? body.length}B` +
        `; unsigned read ${publiclyReadable ? "SUCCEEDED — bucket is public, customer media would be world-readable" : "correctly refused"}`,
      0,
    );
    if (publiclyReadable)
      fail(
        t,
        "the bucket serves objects without a signature; customer media must not be world-readable",
      );
  } catch (err) {
    fail(t, (err as Error).message);
  }
}

// ---------------------------------------------------------------------------- llm
async function smokeLlm() {
  const t = "llm";
  if (!has("ANTHROPIC_API_KEY") && !has("OPENAI_API_KEY")) {
    skip(t, `no language model configured — ${state("ANTHROPIC_API_KEY", "OPENAI_API_KEY")}`);
    return;
  }
  const { createAIServices, ModelRouter } = await import("@growthos/ai");
  // A recorder that keeps the cost rather than writing it anywhere: this script must not need a
  // database, and a smoke run is not usage a customer should be billed for.
  const spend: { costUsd: number } = { costUsd: 0 };
  const services = createAIServices();
  if (services.llm.name === "mock") {
    fail(t, "a key is present but the registry still chose the mock — check AI_PROVIDER");
    return;
  }
  const { z } = await import("zod");
  // Deliberately tiny: this proves the adapter, the schema contract and the retry policy, not
  // the model's creative quality. Quality is judged in the fixture run, not here.
  const schema = z.object({ hooks: z.array(z.string()).min(2).max(3) });
  try {
    const router = new ModelRouter(services, {
      record: async (_ctx, usage) => {
        spend.costUsd += usage.costUsd ?? 0;
      },
    });
    const started = Date.now();
    const res = await router.runLLM({
      task: "smoke",
      input: {},
      system: "You write short Instagram hooks for Indian small businesses. Reply as JSON only.",
      prompt:
        'Give exactly 2 short Instagram hooks for a Hyderabad salon promoting a ₹3500 keratin treatment. JSON: {"hooks":["...","..."]}',
      schema,
      ctx: { organizationId: "provider-smoke" },
    });
    const ms = Date.now() - started;
    ok(
      t,
      `${services.llm.name} answered a schema-validated request in ${ms}ms` +
        `; hooks=${res.data.hooks.length}; model=${res.model}; credits=${res.credits}` +
        `; first="${res.data.hooks[0]?.slice(0, 60)}"`,
      spend.costUsd,
    );
  } catch (err) {
    fail(t, (err as Error).message);
  }
}

// ---------------------------------------------------------------------------- fal video
async function smokeFal() {
  const t = "fal-video";
  if (!has("FAL_KEY")) {
    skip(t, `no premium video configured — ${state("FAL_KEY")}`);
    return;
  }
  const { readFalVideoConfig, FalVideoLiveProvider } = await import("@growthos/ai");
  const cfg = readFalVideoConfig();
  if (!cfg) {
    fail(t, "FAL_KEY is set but readFalVideoConfig() returned null");
    return;
  }
  // §49. One clip, at the short end of the hybrid strategy's range. Never a 30s render.
  const SECONDS = 4;
  const provider = new FalVideoLiveProvider(cfg);
  const estimate = provider.estimate(SECONDS);
  if (!estimate.withinLimits) {
    fail(t, `refused before spending: ${estimate.reason ?? "outside configured limits"}`);
    return;
  }
  if (estimate.costUsd > 1) {
    fail(
      t,
      `estimated $${estimate.costUsd.toFixed(2)} for ${SECONDS}s, which is above the $1 ceiling this smoke test will spend. Lower VIDEO_MODEL cost or set VIDEO_COST_PER_SECOND_USD.`,
    );
    return;
  }
  try {
    const started = Date.now();
    const out = await provider.generate({
      prompt:
        "Close-up of glossy, freshly styled hair catching warm salon light, slow camera drift, photoreal",
      durationSec: SECONDS,
      aspect: "9:16",
    });
    const ms = Date.now() - started;
    ok(
      t,
      `${cfg.model} produced ${out.bytes?.length ?? 0}B of ${out.mimeType ?? "video"} in ${(ms / 1000).toFixed(1)}s for ${SECONDS}s requested (estimate $${estimate.costUsd.toFixed(3)})`,
      out.costUsd ?? estimate.costUsd,
    );
  } catch (err) {
    fail(t, (err as Error).message);
  }
}

// ---------------------------------------------------------------------------- email
async function smokeEmail() {
  const t = "email";
  const { emailSendingAvailable, getEmailProvider } = await import("@growthos/integrations");
  if (!emailSendingAvailable()) {
    skip(t, `email cannot send — ${state("EMAIL_FROM", "RESEND_API_KEY", "POSTMARK_API_KEY")}`);
    return;
  }
  const to = process.env.SMOKE_EMAIL_TO;
  if (!to) {
    skip(t, "set SMOKE_EMAIL_TO to an address you own; this test refuses to guess a recipient");
    return;
  }
  try {
    const provider = getEmailProvider();
    const res = await provider.send({
      to,
      subject: "GrowthOS provider smoke test",
      text: "This is a GrowthOS provider smoke test. Nothing is wrong; nobody needs to act on it.",
    });
    if (!res.sent) throw new Error(res.error ?? "provider did not accept the message");
    ok(t, `${res.provider} accepted a message for delivery`, 0);
  } catch (err) {
    fail(t, (err as Error).message);
  }
}

// ---------------------------------------------------------------------------- youtube
async function smokeYoutube() {
  const t = "youtube";
  if (!has("YOUTUBE_API_KEY")) {
    skip(t, `no trend ingestion configured — ${state("YOUTUBE_API_KEY")}`);
    return;
  }
  try {
    const { YouTubeTrendProvider } = await import("@growthos/integrations");
    const provider = new YouTubeTrendProvider(process.env.YOUTUBE_API_KEY);
    if (!provider.isAvailable()) throw new Error("provider reports itself unavailable");
    const trends = await provider.fetchTrends({ region: "IN", limit: 5 });
    if (!trends.length) throw new Error("returned no trends for region IN");
    const withIds = trends.filter((x) => x.externalId).length;
    ok(
      t,
      `fetched ${trends.length} India trends, ${withIds} carrying an external id; first="${trends[0]?.title?.slice(0, 50)}"`,
      0,
    );
  } catch (err) {
    fail(t, (err as Error).message);
  }
}

// ---------------------------------------------------------------------------- razorpay
async function smokeRazorpay() {
  const t = "razorpay";
  if (!has("RAZORPAY_KEY_ID") || !has("RAZORPAY_KEY_SECRET")) {
    skip(
      t,
      `no payments configured — ${state("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET")}`,
    );
    return;
  }
  const mode = resolvePaymentMode();
  if (mode === "LIVE") {
    fail(
      t,
      "these are LIVE keys. This smoke test refuses to run against live payments — use rzp_test_ keys.",
    );
    return;
  }
  try {
    const { getBillingProvider } = await import("@growthos/integrations");
    const billing = getBillingProvider();
    const order = await billing.createOrder({
      amountInr: 1,
      receipt: `smoke-${Date.now()}`,
      notes: { purpose: "provider smoke test" },
    });
    if (!order.orderId) throw new Error("no order id returned");
    // Signature verification is the half that protects revenue truth, and it costs nothing.
    const goodSig = billing.verifyWebhookSignature?.("{}", "sha256=deadbeef") ?? false;
    ok(
      t,
      `created a ₹1 ${mode} order (${order.orderId}); a forged webhook signature was ${goodSig ? "ACCEPTED — this is a defect" : "correctly rejected"}`,
      0,
    );
    if (goodSig) fail(t, "webhook signature verification accepted a forged signature");
  } catch (err) {
    fail(t, (err as Error).message);
  }
}

// ---------------------------------------------------------------------------- sarvam
async function smokeSarvam() {
  const t = "sarvam";
  if (!has("SARVAM_API_KEY")) {
    skip(t, `no Indic speech/translation configured — ${state("SARVAM_API_KEY")}`);
    return;
  }
  try {
    const { SarvamSpeechProvider, SarvamTranslationProvider } = await import("@growthos/ai");
    const tts = new SarvamSpeechProvider(process.env.SARVAM_API_KEY);
    const tr = new SarvamTranslationProvider(process.env.SARVAM_API_KEY);
    const spoken = await tts.synthesize({
      text: "आज का ऑफर देखिए।",
      language: "hi",
      voice: "female",
    });
    const translated = await tr.translate({
      text: "Book your keratin treatment today.",
      sourceLanguage: "en",
      targetLanguage: "hi",
    });
    ok(
      t,
      `TTS returned ${spoken.bytes.length}B of ${spoken.mimeType ?? "audio"}; translation returned "${translated.text.slice(0, 40)}"`,
      (spoken.costUsd ?? 0) + (translated.costUsd ?? 0),
    );
  } catch (err) {
    fail(t, (err as Error).message);
  }
}

// ---------------------------------------------------------------------------- run
const TARGETS: Record<string, () => Promise<void>> = {
  storage: smokeStorage,
  llm: smokeLlm,
  fal: smokeFal,
  email: smokeEmail,
  youtube: smokeYoutube,
  razorpay: smokeRazorpay,
  sarvam: smokeSarvam,
};

const requested = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const selected = requested.length ? requested : Object.keys(TARGETS);
const unknown = selected.filter((s) => !TARGETS[s]);
if (unknown.length) {
  console.error(
    `Unknown target(s): ${unknown.join(", ")}. Known: ${Object.keys(TARGETS).join(", ")}`,
  );
  process.exit(2);
}

console.log(`\nGROWTHOS PROVIDER SMOKE — environment=${currentEnvironment()}\n`);
console.log("These call real providers and may cost real money. Nothing here runs in CI.\n");

for (const name of selected) await TARGETS[name]!();

const width = Math.max(...results.map((r) => r.target.length));
for (const r of results) {
  const tag = r.outcome === "PASS" ? "  ok " : r.outcome === "SKIPPED" ? " skip" : " FAIL";
  const cost = r.costUsd ? ` [$${r.costUsd.toFixed(4)}]` : "";
  console.log(`${tag}  ${r.target.padEnd(width)}  ${r.detail}${cost}`);
}

const spent = results.reduce((a, r) => a + (r.costUsd ?? 0), 0);
const failed = results.filter((r) => r.outcome === "FAIL");
const passed = results.filter((r) => r.outcome === "PASS");
const skipped = results.filter((r) => r.outcome === "SKIPPED");
console.log(
  `\n${passed.length} passed, ${failed.length} failed, ${skipped.length} skipped — real spend $${spent.toFixed(4)}\n`,
);
if (failed.length) process.exit(1);
