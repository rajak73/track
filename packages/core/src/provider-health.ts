import { aiStatus } from "./context";
import {
  getWhatsAppProvider,
  getBillingProvider,
  emailSendingAvailable,
  s3Configured,
} from "@growthos/integrations";
import { readFalVideoConfig } from "@growthos/ai";

/**
 * Provider health (BRD §38).
 *
 * A boolean "connected" hides reality. Each provider reports one of these states so an
 * operator can always tell whether a capability is genuinely live, sandboxed, mocked, or
 * blocked on something only a human can obtain.
 */
export const PROVIDER_STATES = [
  "NOT_CONFIGURED",
  "MOCK",
  "SANDBOX",
  "LIVE",
  "DEGRADED",
  "ERROR",
  "BLOCKED_EXTERNAL",
] as const;
export type ProviderState = (typeof PROVIDER_STATES)[number];

export const PROVIDER_STATE_LABELS: Record<ProviderState, string> = {
  NOT_CONFIGURED: "Not configured",
  MOCK: "Mock",
  SANDBOX: "Sandbox",
  LIVE: "Live",
  DEGRADED: "Degraded",
  ERROR: "Error",
  BLOCKED_EXTERNAL: "Blocked externally",
};

export interface ProviderHealth {
  key: string;
  label: string;
  capability: string;
  state: ProviderState;
  /** What is actually serving requests right now. */
  activeProvider: string;
  /** Why it is in this state, in one sentence an operator can act on. Names env vars; not for customers. */
  detail: string;
  /** Environment variables that would change the state. */
  requires: string[];
  /** True when a human must obtain an approval, not just paste a key. */
  needsExternalApproval: boolean;
}

/**
 * Asked of the email factory, not re-derived from env names (§20). A key without EMAIL_FROM sends
 * nothing, and this board must not report LIVE for a channel that cannot deliver.
 */
function emailConfigured(env: NodeJS.ProcessEnv): boolean {
  return emailSendingAvailable(env);
}

function envSet(key: string, env: NodeJS.ProcessEnv): boolean {
  const v = env[key];
  return typeof v === "string" && v.trim().length > 0;
}

/** Reports every provider's real state. Never claims live without a configured credential. */
export function getProviderHealth(env: NodeJS.ProcessEnv = process.env): ProviderHealth[] {
  const ai = aiStatus();
  const wa = getWhatsAppProvider().name;
  const billing = getBillingProvider().name;
  const fal = readFalVideoConfig(env);

  const out: ProviderHealth[] = [
    {
      key: "llm",
      label: "Language model",
      capability: "Brand Brain, opportunities, scripts, localization",
      state: ai.llm === "mock" ? "MOCK" : "LIVE",
      activeProvider: ai.llm,
      detail:
        ai.llm === "mock"
          ? "Deterministic mock copy. Output is brand-aware but template-shaped, not model-generated."
          : `Live calls through ${ai.llm}.`,
      requires: ["ANTHROPIC_API_KEY", "OPENAI_API_KEY"],
      needsExternalApproval: false,
    },
    {
      key: "video",
      label: "Premium video",
      capability: "The 3–7 second generated hook segment",
      state: fal ? "LIVE" : "MOCK",
      activeProvider: fal ? `fal (${fal.model})` : "mock",
      detail: fal
        ? `Live. Capped at ${fal.maxSecondsPerRender}s and $${fal.maxCostUsdPerRender} per render.`
        : "Premium segments render deterministically. This is not real generated footage and is labelled as such.",
      requires: ["FAL_KEY"],
      needsExternalApproval: false,
    },
    {
      key: "image",
      label: "Image generation",
      capability: "Static creatives when no brand asset exists",
      state: ai.image === "mock" ? "MOCK" : "LIVE",
      activeProvider: ai.image,
      detail:
        ai.image === "mock"
          ? "Branded gradient composition, not a generated image."
          : `Live via ${ai.image}.`,
      requires: ["FAL_KEY"],
      needsExternalApproval: false,
    },
    {
      key: "speech",
      label: "Voiceover (TTS)",
      capability: "Hindi/Hinglish voiceover on reels",
      state: ai.speech === "mock" ? "MOCK" : "LIVE",
      activeProvider: ai.speech,
      detail:
        ai.speech === "mock"
          ? "Silent WAV of the correct duration. The reel renders, but there is no speech."
          : `Live via ${ai.speech}.`,
      requires: ["SARVAM_API_KEY"],
      needsExternalApproval: false,
    },
    {
      key: "translation",
      label: "Translation",
      capability: "Indic localization support",
      state: ai.translation === "mock" ? "MOCK" : "LIVE",
      activeProvider: ai.translation,
      detail:
        ai.translation === "mock"
          ? "Phrase-dictionary substitution, not machine translation."
          : `Live via ${ai.translation}.`,
      requires: ["SARVAM_API_KEY"],
      needsExternalApproval: false,
    },
    {
      key: "trends_youtube",
      label: "YouTube trend data",
      capability: "Live India trend ingestion",
      state: envSet("YOUTUBE_API_KEY", env) ? "LIVE" : "NOT_CONFIGURED",
      activeProvider: envSet("YOUTUBE_API_KEY", env) ? "youtube" : "none",
      detail: envSet("YOUTUBE_API_KEY", env)
        ? "Live. Curated trends continue alongside it."
        : "No live trend source. Curated trends with recorded provenance are the active source.",
      requires: ["YOUTUBE_API_KEY"],
      needsExternalApproval: false,
    },
    {
      key: "publishing_instagram",
      label: "Instagram publishing",
      capability: "Publishing reels through the Graph API",
      state: envSet("META_APP_ID", env) ? "SANDBOX" : "BLOCKED_EXTERNAL",
      activeProvider: envSet("META_APP_ID", env) ? "meta" : "export-first",
      detail: envSet("META_APP_ID", env)
        ? "App configured. Live publishing on accounts you do not own still needs App Review."
        : "Requires a Meta app and App Review. Export-first publishing is the active path and keeps identical attribution.",
      requires: ["META_APP_ID", "META_APP_SECRET"],
      needsExternalApproval: true,
    },
    {
      key: "publishing_youtube",
      label: "YouTube publishing",
      capability: "Uploading Shorts",
      state: envSet("YOUTUBE_CLIENT_ID", env) ? "SANDBOX" : "NOT_CONFIGURED",
      activeProvider: envSet("YOUTUBE_CLIENT_ID", env) ? "google" : "export-first",
      detail: envSet("YOUTUBE_CLIENT_ID", env)
        ? "OAuth configured. Uploads beyond your own channel need an audit."
        : "Not configured. Export-first upload is the active path.",
      requires: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"],
      needsExternalApproval: true,
    },
    {
      key: "whatsapp_click",
      label: "WhatsApp click attribution",
      capability: "Tracked click-to-chat with a quotable reference",
      // This is the pilot-critical path and it needs no credentials at all.
      state: "LIVE",
      activeProvider: "growthos",
      detail: "Live. Tracked redirects to wa.me work without any WhatsApp API credential.",
      requires: [],
      needsExternalApproval: false,
    },
    {
      key: "whatsapp_cloud",
      label: "WhatsApp Cloud messaging",
      capability: "Outbound digests and reply-to-approve",
      state: wa === "cloud" ? "LIVE" : "MOCK",
      activeProvider: wa,
      detail:
        wa === "cloud"
          ? "Live Cloud API messaging."
          : "Messages are stored locally and can be simulated. Click attribution is unaffected.",
      requires: ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN"],
      needsExternalApproval: true,
    },
    {
      key: "billing",
      label: "Payments",
      capability: "Subscription checkout and verified revenue",
      state:
        billing === "RAZORPAY"
          ? envSet("RAZORPAY_KEY_ID", env) && (env.RAZORPAY_KEY_ID ?? "").startsWith("rzp_test")
            ? "SANDBOX"
            : "LIVE"
          : "MOCK",
      activeProvider: billing.toLowerCase(),
      detail:
        billing === "RAZORPAY"
          ? "Razorpay configured. Revenue from verified webhooks is marked VERIFIED."
          : "Mock checkout. Manual revenue entry is USER_SUPPLIED and never shown as verified.",
      requires: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
      needsExternalApproval: false,
    },
    {
      key: "storage",
      label: "Media storage",
      capability: "Rendered reels and uploaded assets",
      // Asked of the storage factory's own condition, not re-derived here (§12). Setting
      // STORAGE_DRIVER=s3 and S3_BUCKET without credentials used to report "LIVE · s3" while
      // every byte went to local disk.
      state: s3Configured(env) ? "LIVE" : "DEGRADED",
      activeProvider: s3Configured(env) ? "s3" : "local-disk",
      detail: s3Configured(env)
        ? "Object storage configured."
        : "Local disk. Media does not survive a container restart and will not scale past one instance.",
      requires: ["STORAGE_DRIVER", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"],
      needsExternalApproval: false,
    },
    {
      key: "email",
      label: "Email delivery",
      capability: "Password reset links and account emails",
      // Without this, an owner who forgets their password cannot recover the account on their
      // own. The product refuses to claim an email was sent when nothing can send it, so the
      // limitation has to be visible here rather than discovered at the worst moment.
      state: emailConfigured(env) ? "LIVE" : "NOT_CONFIGURED",
      activeProvider: emailConfigured(env) ? "transactional-email" : "none",
      detail: emailConfigured(env)
        ? "Password reset links are emailed to the customer."
        : "No email provider (needs EMAIL_FROM plus RESEND_API_KEY or POSTMARK_API_KEY). Reset links are shown on screen in development; in a deployed environment nothing is sent and an operator must issue a link from /admin → Customer account recovery.",
      requires: ["EMAIL_FROM", "RESEND_API_KEY", "POSTMARK_API_KEY"],
      needsExternalApproval: false,
    },
  ];
  return out;
}

export interface ProviderSummary {
  live: number;
  sandbox: number;
  mock: number;
  blocked: number;
  degraded: number;
  notConfigured: number;
  /** True when every AI capability is mocked. */
  allAiMocked: boolean;
}

export function summarizeProviders(health: ProviderHealth[]): ProviderSummary {
  const count = (s: ProviderState) => health.filter((h) => h.state === s).length;
  const aiKeys = ["llm", "video", "image", "speech", "translation"];
  return {
    live: count("LIVE"),
    sandbox: count("SANDBOX"),
    mock: count("MOCK"),
    blocked: count("BLOCKED_EXTERNAL"),
    degraded: count("DEGRADED"),
    notConfigured: count("NOT_CONFIGURED"),
    allAiMocked: health.filter((h) => aiKeys.includes(h.key)).every((h) => h.state === "MOCK"),
  };
}

/**
 * The same truth in the owner's words (§51).
 *
 * `detail` is written for whoever can fix it and names environment variables. A salon owner
 * reading "No email provider (needs EMAIL_FROM plus RESEND_API_KEY...)" learns nothing she can
 * act on and quite a lot about our plumbing. She needs to know what the capability does for her
 * business and whether it is on — and, where it is not, whether that is her problem or ours.
 */
export interface OwnerFacingProvider {
  key: string;
  label: string;
  /** What this does for her business. */
  what: string;
  /** The underlying state, so the existing customer-facing badge renders the wording. */
  state: ProviderState;
  status: "CONNECTED" | "NOT_CONNECTED" | "TEST_MODE" | "AWAITING_APPROVAL" | "NEEDS_ATTENTION";
  /** One sentence, in her words, about what that means for her. */
  meaning: string;
}

const OWNER_STATUS_FOR: Record<ProviderState, OwnerFacingProvider["status"]> = {
  LIVE: "CONNECTED",
  SANDBOX: "TEST_MODE",
  MOCK: "NOT_CONNECTED",
  NOT_CONFIGURED: "NOT_CONNECTED",
  BLOCKED_EXTERNAL: "AWAITING_APPROVAL",
  DEGRADED: "NEEDS_ATTENTION",
  ERROR: "NEEDS_ATTENTION",
};

/** What each capability is FOR, said once, in business terms. */
const OWNER_WHAT: Record<string, string> = {
  llm: "Writes your hooks, captions and scripts.",
  video: "Adds a few seconds of premium video to a reel.",
  image: "Creates images when you have not uploaded your own.",
  speech: "Reads your script aloud as a voiceover.",
  translation: "Turns your content into Hindi and Hinglish.",
  trends_youtube: "Finds what is trending in India right now.",
  publishing_instagram: "Posts your reels to Instagram for you.",
  publishing_youtube: "Posts your reels to YouTube for you.",
  whatsapp_click: "Tracks which customers came from which post.",
  whatsapp_cloud: "Sends you a daily WhatsApp with ideas to approve.",
  payments: "Takes subscription payments and confirms them automatically.",
  storage: "Stores your photos, videos and finished reels.",
  email: "Emails you a link if you forget your password.",
};

const OWNER_MEANING: Record<OwnerFacingProvider["status"], string> = {
  CONNECTED: "Working.",
  TEST_MODE: "Running in test mode — nothing here charges a real card.",
  NOT_CONNECTED: "Not switched on yet. GrowthOS uses a stand-in, and says so wherever it appears.",
  AWAITING_APPROVAL:
    "Waiting on the platform to approve us. You can still download the reel and post it yourself — every click is tracked either way.",
  NEEDS_ATTENTION: "Something is wrong at our end. We can see it; you do not need to do anything.",
};

export function getOwnerFacingProviders(
  env: NodeJS.ProcessEnv = process.env,
): OwnerFacingProvider[] {
  return getProviderHealth(env).map((p) => {
    const status = OWNER_STATUS_FOR[p.state];
    return {
      key: p.key,
      label: p.label,
      what: OWNER_WHAT[p.key] ?? p.capability,
      state: p.state,
      status,
      meaning: OWNER_MEANING[status],
    };
  });
}
