/**
 * Central configuration model (production activation §3, §4).
 *
 * One place answers: which environment is this, which mode is each subsystem in, what is
 * missing, and which combinations are forbidden. Nothing here ever returns or logs a secret
 * value — only whether it is present and whether it is well-formed.
 */
import { AppError } from "./errors";
import {
  currentEnvironment,
  isProductionLike,
  looksLikeProductionDatabase,
  type Environment,
} from "./env-guards";

export type ProviderMode = "MOCK" | "REAL" | "MIXED";
export type PaymentMode = "MOCK" | "SANDBOX" | "LIVE";
export type PublishingMode = "EXPORT_FIRST" | "API";

/**
 * Why a variable matters. Missing OPTIONAL_PROVIDER config degrades one capability;
 * missing REQUIRED_FOR_BOOT config stops the process.
 */
export const CONFIG_TIERS = [
  "REQUIRED_FOR_BOOT",
  "OPTIONAL_PROVIDER",
  "REQUIRED_FOR_REAL_CUSTOMER_MODE",
  "REQUIRED_FOR_LIVE_PUBLISHING",
  /** Only meaningful when running the test suite or a demo deployment. */
  "TEST_ONLY",
] as const;
export type ConfigTier = (typeof CONFIG_TIERS)[number];

/**
 * A provider is configured as a set, not as a pile of independent keys.
 *
 * Half a provider is worse than none: it reads as configured, passes a key-presence check, and
 * then does nothing at the moment it is needed — object storage silently writing to local disk,
 * an API key that every email provider rejects for want of a sender, a Razorpay key that cannot
 * verify the webhook it depends on. Each group below says: if any of `whenAnyOf` is set, all of
 * `requires` must be too.
 */
interface ProviderGroup {
  name: string;
  whenAnyOf: string[];
  requires: string[];
  /** What stops working when the group is incomplete. */
  consequence: string;
  /** True when an incomplete group must stop a production-like boot rather than warn. */
  blocksProductionBoot: boolean;
}

export const PROVIDER_GROUPS: ProviderGroup[] = [
  {
    name: "Object storage",
    whenAnyOf: ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"],
    requires: ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"],
    consequence:
      "getStorage() silently returns the local-disk driver, so rendered media is written to a container filesystem that does not survive a restart",
    blocksProductionBoot: true,
  },
  {
    name: "Transactional email",
    whenAnyOf: ["RESEND_API_KEY", "POSTMARK_API_KEY"],
    requires: ["EMAIL_FROM"],
    consequence:
      "every provider rejects a message with no sender, so password reset silently has no delivery",
    blocksProductionBoot: false,
  },
  {
    name: "Razorpay",
    whenAnyOf: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
    requires: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
    consequence:
      "checkout cannot complete, or a payment webhook cannot be verified and verified revenue would be indistinguishable from a forged one",
    blocksProductionBoot: true,
  },
  {
    name: "Meta publishing",
    whenAnyOf: ["META_APP_ID", "META_APP_SECRET"],
    requires: ["META_APP_ID", "META_APP_SECRET"],
    consequence: "the Instagram publisher cannot authenticate and falls back to the mock",
    blocksProductionBoot: false,
  },
  {
    name: "WhatsApp Cloud messaging",
    whenAnyOf: ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    requires: ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET"],
    consequence:
      "outbound digests cannot be sent, or an inbound webhook cannot be verified. Tracked WhatsApp click attribution does not use any of these and keeps working",
    blocksProductionBoot: false,
  },
];

interface ConfigEntry {
  key: string;
  tier: ConfigTier;
  what: string;
  /** Returns a problem description, or null when the present value is acceptable. */
  validate?: (value: string, env: NodeJS.ProcessEnv) => string | null;
  /** Only required in production-like environments. */
  productionOnly?: boolean;
}

const PLACEHOLDERS = new Set([
  "change-me-please-32-bytes-minimum",
  "dev-webhook-secret",
  "changeme",
  "secret",
]);

function isUrl(value: string, protocols: string[]): string | null {
  try {
    const u = new URL(value);
    return protocols.includes(u.protocol) ? null : `must use ${protocols.join(" or ")}`;
  } catch {
    return "is not a valid URL";
  }
}

export const CONFIG_SPEC: ConfigEntry[] = [
  {
    key: "DATABASE_URL",
    tier: "REQUIRED_FOR_BOOT",
    what: "PostgreSQL connection string",
    validate: (v) => isUrl(v, ["postgres:", "postgresql:"]),
  },
  {
    key: "AUTH_SECRET",
    tier: "REQUIRED_FOR_BOOT",
    what: "Auth.js session signing secret",
    validate: (v) =>
      PLACEHOLDERS.has(v)
        ? "is still the example placeholder"
        : v.length < 32
          ? "must be at least 32 characters"
          : null,
  },
  {
    key: "APP_URL",
    tier: "REQUIRED_FOR_BOOT",
    what: "Public base URL used in tracking links and exports",
    validate: (v, env) => {
      const bad = isUrl(v, ["http:", "https:"]);
      if (bad) return bad;
      return isProductionLike(env) && !v.startsWith("https://")
        ? "must be https in staging and production"
        : null;
    },
  },
  {
    key: "TOKEN_ENCRYPTION_KEY",
    tier: "REQUIRED_FOR_BOOT",
    productionOnly: true,
    what: "AES-256-GCM key for stored OAuth tokens (32 bytes, base64)",
    validate: (v) =>
      Buffer.from(v, "base64").length === 32 ? null : "must be 32 bytes encoded as base64",
  },
  {
    key: "REDIS_URL",
    tier: "REQUIRED_FOR_BOOT",
    productionOnly: true,
    what: "Redis connection for the job queue and distributed rate limits",
    validate: (v) => isUrl(v, ["redis:", "rediss:"]),
  },
  {
    key: "WEBHOOK_SHARED_SECRET",
    tier: "REQUIRED_FOR_REAL_CUSTOMER_MODE",
    what: "HMAC secret for inbound lead and revenue webhooks",
    validate: (v) =>
      PLACEHOLDERS.has(v)
        ? "is still the example placeholder"
        : v.length < 16
          ? "should be at least 16 characters"
          : null,
  },
  {
    key: "STORAGE_DRIVER",
    tier: "REQUIRED_FOR_REAL_CUSTOMER_MODE",
    what: "Object storage driver — s3 (or S3-compatible, e.g. Cloudflare R2)",
    validate: (v) => (v === "s3" || v === "local" ? null : 'must be "s3" or "local"'),
  },
  { key: "S3_BUCKET", tier: "OPTIONAL_PROVIDER", what: "Object storage bucket" },
  { key: "S3_ACCESS_KEY_ID", tier: "OPTIONAL_PROVIDER", what: "Object storage access key" },
  { key: "S3_SECRET_ACCESS_KEY", tier: "OPTIONAL_PROVIDER", what: "Object storage secret" },
  {
    key: "S3_ENDPOINT",
    tier: "OPTIONAL_PROVIDER",
    what: "S3-compatible endpoint (required for R2)",
    validate: (v) => isUrl(v, ["https:", "http:"]),
  },
  {
    key: "S3_PUBLIC_URL",
    tier: "OPTIONAL_PROVIDER",
    what: "CDN base for objects served publicly; without it private media is proxied via /media",
    validate: (v) => isUrl(v, ["https:", "http:"]),
  },
  {
    key: "EMAIL_FROM",
    tier: "OPTIONAL_PROVIDER",
    what: 'Verified sender, e.g. "GrowthOS <hello@yourdomain.in>"',
    validate: (v) => (/.+@.+\..+/.test(v) ? null : "must contain an email address"),
  },
  { key: "RESEND_API_KEY", tier: "OPTIONAL_PROVIDER", what: "Resend transactional email" },
  { key: "POSTMARK_API_KEY", tier: "OPTIONAL_PROVIDER", what: "Postmark transactional email" },
  { key: "ANTHROPIC_API_KEY", tier: "OPTIONAL_PROVIDER", what: "Anthropic LLM (preferred)" },
  { key: "OPENAI_API_KEY", tier: "OPTIONAL_PROVIDER", what: "OpenAI LLM (fallback)" },
  { key: "FAL_KEY", tier: "OPTIONAL_PROVIDER", what: "fal.ai image and premium video" },
  {
    key: "VIDEO_MODEL",
    tier: "OPTIONAL_PROVIDER",
    what: "Premium video model id. Model choice is configuration, never a literal in business logic",
  },
  {
    key: "VIDEO_COST_PER_SECOND_USD",
    tier: "OPTIONAL_PROVIDER",
    what: "Overrides the known per-second price for the chosen model",
    validate: (v) => (Number(v) > 0 ? null : "must be a positive number"),
  },
  {
    key: "MAX_PREMIUM_SECONDS_PER_RENDER",
    tier: "OPTIONAL_PROVIDER",
    what: "Hard ceiling on premium seconds in one render (default 10)",
    // A 30s fully generative reel is not the product's strategy and must not be reachable by
    // accident from an ordinary request — that is roughly 6x the intended cost per reel.
    validate: (v) =>
      Number(v) > 0 && Number(v) <= 15
        ? null
        : "must be between 1 and 15 — a reel is a few premium seconds over the business's own footage, not thirty",
  },
  {
    key: "MAX_PREMIUM_COST_PER_RENDER",
    tier: "OPTIONAL_PROVIDER",
    what: "Hard ceiling in USD on one render's premium spend (default 1.5)",
    validate: (v) => (Number(v) > 0 && Number(v) <= 10 ? null : "must be between 0 and 10"),
  },
  {
    key: "VIDEO_PROVIDER",
    tier: "OPTIONAL_PROVIDER",
    what: 'Video provider selector — "auto" or "mock"',
    validate: (v) =>
      ["auto", "mock"].includes(v.toLowerCase()) ? null : 'must be "auto" or "mock"',
  },
  {
    key: "AI_PROVIDER",
    tier: "OPTIONAL_PROVIDER",
    what: 'Language model selector — "auto", "anthropic", "openai" or "mock"',
    validate: (v) =>
      ["auto", "anthropic", "openai", "mock"].includes(v.toLowerCase())
        ? null
        : 'must be "auto", "anthropic", "openai" or "mock"',
  },
  { key: "SARVAM_API_KEY", tier: "OPTIONAL_PROVIDER", what: "Sarvam Indic speech and translation" },
  { key: "YOUTUBE_API_KEY", tier: "OPTIONAL_PROVIDER", what: "YouTube trend ingestion" },
  { key: "RAZORPAY_KEY_ID", tier: "OPTIONAL_PROVIDER", what: "Razorpay key id" },
  { key: "RAZORPAY_KEY_SECRET", tier: "OPTIONAL_PROVIDER", what: "Razorpay secret" },
  { key: "RAZORPAY_WEBHOOK_SECRET", tier: "OPTIONAL_PROVIDER", what: "Razorpay webhook secret" },
  { key: "META_APP_ID", tier: "REQUIRED_FOR_LIVE_PUBLISHING", what: "Meta app id" },
  { key: "META_APP_SECRET", tier: "REQUIRED_FOR_LIVE_PUBLISHING", what: "Meta app secret" },
  {
    key: "WHATSAPP_ACCESS_TOKEN",
    tier: "OPTIONAL_PROVIDER",
    what: "WhatsApp Cloud API token (tracked click links do not need this)",
  },
  {
    key: "WHATSAPP_PHONE_NUMBER_ID",
    tier: "OPTIONAL_PROVIDER",
    what: "WhatsApp Cloud sender id",
  },
  {
    key: "TEST_DATABASE_URL",
    tier: "TEST_ONLY",
    what: "Database the integration suite truncates between runs",
    validate: (v) => isUrl(v, ["postgres:", "postgresql:"]),
  },
  { key: "DEMO_EMAIL", tier: "TEST_ONLY", what: "Seeded demo login" },
  { key: "DEMO_PASSWORD", tier: "TEST_ONLY", what: "Seeded demo password" },
];

export interface ConfigCheck {
  key: string;
  tier: ConfigTier;
  what: string;
  present: boolean;
  ok: boolean;
  /** Never contains the value itself. */
  message: string | null;
}

export interface ConfigModes {
  provider: ProviderMode;
  payment: PaymentMode;
  publishing: PublishingMode;
  storage: "local" | "s3";
  jobs: "inline" | "bullmq";
  demo: boolean;
  realCustomerEnvAllows: boolean;
}

export interface ConfigReport {
  environment: Environment;
  productionLike: boolean;
  modes: ConfigModes;
  checks: ConfigCheck[];
  /** Conditions that must stop a boot. */
  blockers: string[];
  /** Conditions an operator should see but that do not stop a boot. */
  warnings: string[];
  ok: boolean;
}

function present(env: NodeJS.ProcessEnv, key: string): boolean {
  const v = env[key];
  return typeof v === "string" && v.trim().length > 0;
}

/** The exact condition `getStorage()` branches on, so config and runtime cannot disagree. */
function s3Complete(env: NodeJS.ProcessEnv): boolean {
  return (
    present(env, "S3_BUCKET") &&
    present(env, "S3_ACCESS_KEY_ID") &&
    present(env, "S3_SECRET_ACCESS_KEY")
  );
}

export function resolvePaymentMode(env: NodeJS.ProcessEnv = process.env): PaymentMode {
  const explicit = (env.PAYMENT_MODE ?? "").toUpperCase();
  if (explicit === "MOCK" || explicit === "SANDBOX" || explicit === "LIVE") return explicit;
  const id = env.RAZORPAY_KEY_ID ?? "";
  if (!id.trim()) return "MOCK";
  return id.startsWith("rzp_live") ? "LIVE" : "SANDBOX";
}

export function resolveProviderMode(env: NodeJS.ProcessEnv = process.env): ProviderMode {
  const aiKeys = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "FAL_KEY", "SARVAM_API_KEY"];
  const set = aiKeys.filter((k) => present(env, k)).length;
  if (set === 0) return "MOCK";
  return set === aiKeys.length ? "REAL" : "MIXED";
}

export function resolveModes(env: NodeJS.ProcessEnv = process.env): ConfigModes {
  return {
    provider: resolveProviderMode(env),
    payment: resolvePaymentMode(env),
    publishing:
      present(env, "META_APP_ID") && present(env, "META_APP_SECRET") ? "API" : "EXPORT_FIRST",
    storage: env.STORAGE_DRIVER === "s3" ? "s3" : "local",
    jobs: env.JOB_DRIVER === "bullmq" && present(env, "REDIS_URL") ? "bullmq" : "inline",
    demo: (env.DEMO_MODE ?? "true") !== "false",
    realCustomerEnvAllows: (env.REAL_CUSTOMER_MODE ?? "false").toLowerCase() === "true",
  };
}

/**
 * Validates configuration and the combinations of modes it produces.
 *
 * Never throws. `assertBootConfig` is the enforcing wrapper.
 */
export function validateConfig(env: NodeJS.ProcessEnv = process.env): ConfigReport {
  const environment = currentEnvironment(env);
  const productionLike = isProductionLike(env);
  const modes = resolveModes(env);
  const blockers: string[] = [];
  const warnings: string[] = [];

  const checks: ConfigCheck[] = CONFIG_SPEC.map((entry) => {
    const isPresent = present(env, entry.key);
    const value = (env[entry.key] ?? "").trim();
    let message: string | null = null;
    let ok = true;

    if (isPresent && entry.validate) {
      const problem = entry.validate(value, env);
      if (problem) {
        ok = false;
        message = `${entry.key} ${problem}`;
      }
    }
    if (!isPresent) {
      const required =
        entry.tier === "REQUIRED_FOR_BOOT" && (!entry.productionOnly || productionLike);
      if (required) {
        ok = false;
        message = `${entry.key} is required to boot in ${environment} — ${entry.what}`;
      } else if (entry.tier === "REQUIRED_FOR_REAL_CUSTOMER_MODE" && modes.realCustomerEnvAllows) {
        ok = false;
        message = `${entry.key} is required when REAL_CUSTOMER_MODE is on — ${entry.what}`;
      }
    }
    if (!ok && message) {
      if (entry.tier === "REQUIRED_FOR_BOOT" || modes.realCustomerEnvAllows) blockers.push(message);
      else warnings.push(message);
    }
    return { key: entry.key, tier: entry.tier, what: entry.what, present: isPresent, ok, message };
  });

  // --- Half-configured providers ----------------------------------------------------------
  // Checked before the mode combinations below, because a half-configured provider is why a mode
  // ends up wrong in the first place.
  for (const group of PROVIDER_GROUPS) {
    const anySet = group.whenAnyOf.some((k) => present(env, k));
    if (!anySet) continue;
    const missing = group.requires.filter((k) => !present(env, k));
    if (missing.length === 0) continue;
    const message = `${group.name} is half configured: ${missing.join(", ")} ${
      missing.length === 1 ? "is" : "are"
    } missing. Without ${missing.length === 1 ? "it" : "them"}, ${group.consequence}.`;
    if (productionLike && group.blocksProductionBoot) blockers.push(message);
    else warnings.push(message);
  }

  // Credentials that exist but are not switched on. Not an error — someone may be staging a
  // change — but it is the difference between "media is on R2" and "media is on this container".
  if (modes.storage === "local" && present(env, "S3_BUCKET"))
    warnings.push(
      "S3 credentials are present but STORAGE_DRIVER is not s3, so object storage is not in use.",
    );
  if (modes.storage === "s3" && !s3Complete(env))
    (productionLike ? blockers : warnings).push(
      "STORAGE_DRIVER is s3 but the bucket or its credentials are missing, so getStorage() falls back to local disk without saying so.",
    );

  // --- Forbidden combinations -------------------------------------------------------------
  if (productionLike && modes.demo)
    blockers.push(
      "DEMO_MODE is on in a production-like environment: the demo login and seeded data would be reachable by real users.",
    );
  if (modes.payment === "LIVE" && environment !== "production")
    blockers.push(
      `PAYMENT_MODE resolves to LIVE in ${environment}. Live keys are only allowed in production — use Razorpay test keys.`,
    );
  if (environment === "test" && modes.payment !== "MOCK")
    blockers.push("Automated tests must run with PAYMENT_MODE=MOCK so no external call is made.");
  if (productionLike && modes.storage === "local")
    blockers.push(
      "Local disk storage in a production-like environment: rendered media would not survive a restart and cannot be served from more than one instance.",
    );
  if (productionLike && modes.jobs === "inline")
    blockers.push(
      "Jobs would run inline in the web process. Staging and production must run the worker against Redis (JOB_DRIVER=bullmq + REDIS_URL).",
    );
  if (productionLike && modes.provider !== "REAL") {
    const acknowledged = (env.ALLOW_MOCK_PROVIDERS ?? "").toLowerCase() === "true";
    if (acknowledged)
      warnings.push(
        "Running with mocked AI providers in a production-like environment (ALLOW_MOCK_PROVIDERS=true). Generated media is deterministic, not AI output — the UI must show this as degraded.",
      );
    else
      blockers.push(
        "AI providers are mocked in a production-like environment. Set real keys, or set ALLOW_MOCK_PROVIDERS=true to run visibly degraded on purpose.",
      );
  }
  if (productionLike && modes.payment === "MOCK")
    warnings.push(
      "Razorpay keys are not set, so paid checkout is refused. The mock checkout only runs in development and test.",
    );
  if (modes.realCustomerEnvAllows && modes.demo)
    blockers.push(
      "REAL_CUSTOMER_MODE and DEMO_MODE are both on: real customer data and demo data would share one deployment.",
    );
  if (!productionLike && looksLikeProductionDatabase(env.DATABASE_URL))
    blockers.push(
      `DATABASE_URL looks like a production database but APP_ENV is ${environment}. Refusing to continue.`,
    );
  if (modes.publishing === "API" && environment !== "production")
    warnings.push(
      "Meta credentials are present outside production. Publishing must stay on a test account until pilot authorization is explicit.",
    );
  if (!present(env, "TOKEN_ENCRYPTION_KEY") && !productionLike)
    warnings.push(
      "TOKEN_ENCRYPTION_KEY is unset; stored provider tokens use a key derived from AUTH_SECRET. Acceptable in development only.",
    );

  return {
    environment,
    productionLike,
    modes,
    checks,
    blockers,
    warnings,
    ok: blockers.length === 0,
  };
}

/**
 * Boot-time enforcement. Called by the web and worker entrypoints.
 *
 * A missing optional provider never stops a boot — it degrades one capability, which
 * `getProviderHealth()` reports. Only a blocker stops the process.
 */
export function assertBootConfig(env: NodeJS.ProcessEnv = process.env): ConfigReport {
  const report = validateConfig(env);
  if (!report.ok) {
    throw new AppError(
      `Refusing to start in ${report.environment}:\n  - ${report.blockers.join("\n  - ")}`,
      { status: 500, code: "CONFIG_INVALID", details: { environment: report.environment } },
    );
  }
  return report;
}

/** One-line, secret-free summary for startup logs. */
export function describeConfig(report: ConfigReport): string {
  const m = report.modes;
  return `env=${report.environment} providers=${m.provider} payments=${m.payment} publishing=${m.publishing} storage=${m.storage} jobs=${m.jobs} demo=${m.demo} realCustomers=${m.realCustomerEnvAllows} warnings=${report.warnings.length}`;
}
