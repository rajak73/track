import { describe, expect, it } from "vitest";
import { validateConfig, assertBootConfig, resolvePaymentMode, resolveModes } from "./config";

const base = {
  APP_ENV: "development",
  DATABASE_URL: "postgresql://u:p@localhost:5432/growthos_dev",
  AUTH_SECRET: "a".repeat(40),
  APP_URL: "http://localhost:3000",
} as NodeJS.ProcessEnv;

const prod = {
  ...base,
  APP_ENV: "production",
  APP_URL: "https://app.growthos.in",
  DATABASE_URL: "postgresql://u:p@db.internal:5432/growthos_prod",
  DEMO_MODE: "false",
  STORAGE_DRIVER: "s3",
  // A "fully configured" production fixture that named the driver and nothing else was how the
  // half-configured-storage hole survived: the config it asserted as healthy is the config that
  // silently writes every rendered reel to a container's local disk.
  S3_BUCKET: "growthos-prod",
  S3_ACCESS_KEY_ID: "x",
  S3_SECRET_ACCESS_KEY: "x",
  JOB_DRIVER: "bullmq",
  REDIS_URL: "redis://redis:6379",
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  ANTHROPIC_API_KEY: "x",
  OPENAI_API_KEY: "x",
  FAL_KEY: "x",
  SARVAM_API_KEY: "x",
} as NodeJS.ProcessEnv;

describe("§4 configuration validation", () => {
  it("boots a development environment with no provider keys at all", () => {
    const r = validateConfig(base);
    expect(r.ok, r.blockers.join("; ")).toBe(true);
    expect(r.modes.provider).toBe("MOCK");
    expect(r.modes.payment).toBe("MOCK");
    expect(r.modes.storage).toBe("local");
  });

  it("does not fail boot merely because fal.ai is unconfigured", () => {
    const r = validateConfig({ ...base, ANTHROPIC_API_KEY: "x" });
    expect(r.ok).toBe(true);
    expect(r.checks.find((c) => c.key === "FAL_KEY")!.present).toBe(false);
    expect(r.blockers.join()).not.toContain("FAL_KEY");
  });

  it("rejects a placeholder auth secret", () => {
    const r = validateConfig({ ...base, AUTH_SECRET: "change-me-please-32-bytes-minimum" });
    expect(r.ok).toBe(false);
    expect(r.blockers.join()).toMatch(/placeholder/);
  });

  it("never echoes a secret value in its output", () => {
    const secret = "super-secret-value-not-to-be-logged";
    const r = validateConfig({ ...base, AUTH_SECRET: secret, ANTHROPIC_API_KEY: secret });
    expect(JSON.stringify(r)).not.toContain(secret);
  });

  it("accepts a fully configured production environment", () => {
    const r = validateConfig(prod);
    expect(r.ok, r.blockers.join("; ")).toBe(true);
  });
});

/**
 * §5. Half a provider is worse than none: it passes a key-presence check, reads as configured on
 * every status board, and then does nothing at the moment it is needed.
 */
describe("§5 half-configured providers", () => {
  it("refuses to call storage configured when only the driver is named", () => {
    const r = validateConfig({
      ...prod,
      S3_BUCKET: "",
      S3_ACCESS_KEY_ID: "",
      S3_SECRET_ACCESS_KEY: "",
    });
    expect(r.ok).toBe(false);
    expect(r.blockers.join(" ")).toMatch(/falls back to local disk/);
  });

  it("catches a bucket with no credentials", () => {
    const r = validateConfig({ ...prod, S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" });
    expect(r.blockers.join(" ")).toMatch(/Object storage is half configured/);
  });

  it("catches an email key with no sender", () => {
    const r = validateConfig({ ...base, RESEND_API_KEY: "re_x" });
    // Not a boot blocker in development, but it must be said out loud.
    expect(r.warnings.join(" ")).toMatch(/Transactional email is half configured.*EMAIL_FROM/);
  });

  it("catches a Razorpay key that cannot verify its own webhook", () => {
    const r = validateConfig({ ...prod, RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "x" });
    expect(r.blockers.join(" ")).toMatch(/RAZORPAY_WEBHOOK_SECRET/);
  });

  it("does not confuse WhatsApp Cloud messaging with tracked click attribution", () => {
    const r = validateConfig({ ...base, WHATSAPP_ACCESS_TOKEN: "x" });
    const msg = r.warnings.join(" ");
    expect(msg).toMatch(/WhatsApp Cloud messaging is half configured/);
    expect(msg).toMatch(/click attribution does not use any of these/);
  });

  it("says so when S3 credentials exist but the driver is not switched on", () => {
    const r = validateConfig({
      ...base,
      S3_BUCKET: "b",
      S3_ACCESS_KEY_ID: "x",
      S3_SECRET_ACCESS_KEY: "x",
    });
    expect(r.ok).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/STORAGE_DRIVER is not s3/);
  });

  it("stays quiet when a provider is simply absent", () => {
    const r = validateConfig(base);
    expect(r.warnings.join(" ")).not.toMatch(/half configured/);
  });

  it("still never echoes a secret while complaining", () => {
    const secret = "rzp_test_do_not_log_this_value";
    const r = validateConfig({ ...prod, RAZORPAY_KEY_ID: secret, RAZORPAY_KEY_SECRET: "x" });
    expect(JSON.stringify(r)).not.toContain(secret);
  });
});

describe("§3 forbidden combinations", () => {
  it("blocks demo mode in production", () => {
    const r = validateConfig({ ...prod, DEMO_MODE: "true" });
    expect(r.ok).toBe(false);
    expect(r.blockers.join()).toMatch(/DEMO_MODE is on/);
  });

  it("blocks live payments outside production", () => {
    const r = validateConfig({ ...base, RAZORPAY_KEY_ID: "rzp_live_abc" });
    expect(r.blockers.join()).toMatch(/LIVE in development/);
  });

  it("blocks any non-mock payment mode in test", () => {
    const r = validateConfig({ ...base, APP_ENV: "test", RAZORPAY_KEY_ID: "rzp_test_abc" });
    expect(r.blockers.join()).toMatch(/PAYMENT_MODE=MOCK/);
  });

  it("blocks local storage and inline jobs in staging", () => {
    const r = validateConfig({
      ...prod,
      APP_ENV: "staging",
      STORAGE_DRIVER: "local",
      JOB_DRIVER: "inline",
    });
    expect(r.blockers.join()).toMatch(/Local disk storage/);
    expect(r.blockers.join()).toMatch(/inline/);
  });

  it("blocks mocked providers in production unless explicitly acknowledged", () => {
    const withoutKeys = { ...prod };
    delete withoutKeys.ANTHROPIC_API_KEY;
    delete withoutKeys.OPENAI_API_KEY;
    delete withoutKeys.FAL_KEY;
    delete withoutKeys.SARVAM_API_KEY;
    expect(validateConfig(withoutKeys).blockers.join()).toMatch(/AI providers are mocked/);
    const acknowledged = validateConfig({ ...withoutKeys, ALLOW_MOCK_PROVIDERS: "true" });
    expect(acknowledged.ok).toBe(true);
    expect(acknowledged.warnings.join()).toMatch(/visibly degraded|degraded/);
  });

  it("blocks real customer mode sharing a deployment with demo data", () => {
    const r = validateConfig({ ...base, REAL_CUSTOMER_MODE: "true", DEMO_MODE: "true" });
    expect(r.blockers.join()).toMatch(/REAL_CUSTOMER_MODE and DEMO_MODE/);
  });

  it("requires a webhook secret and object storage once real customers are allowed", () => {
    const r = validateConfig({ ...base, REAL_CUSTOMER_MODE: "true", DEMO_MODE: "false" });
    expect(r.blockers.join()).toMatch(/WEBHOOK_SHARED_SECRET/);
    expect(r.blockers.join()).toMatch(/STORAGE_DRIVER/);
  });

  it("refuses a production-looking database in development", () => {
    const r = validateConfig({
      ...base,
      DATABASE_URL: "postgresql://u:p@db.growthos.in:5432/growthos_production",
    });
    expect(r.blockers.join()).toMatch(/looks like a production database/);
  });

  it("assertBootConfig throws with every blocker but no secret", () => {
    expect(() => assertBootConfig({ ...prod, DEMO_MODE: "true" })).toThrow(/DEMO_MODE is on/);
    expect(() => assertBootConfig(prod)).not.toThrow();
  });
});

describe("mode resolution", () => {
  it("derives the payment mode from the key prefix, and lets PAYMENT_MODE win", () => {
    expect(resolvePaymentMode({} as NodeJS.ProcessEnv)).toBe("MOCK");
    expect(resolvePaymentMode({ RAZORPAY_KEY_ID: "rzp_test_x" } as NodeJS.ProcessEnv)).toBe(
      "SANDBOX",
    );
    expect(resolvePaymentMode({ RAZORPAY_KEY_ID: "rzp_live_x" } as NodeJS.ProcessEnv)).toBe("LIVE");
    expect(
      resolvePaymentMode({
        RAZORPAY_KEY_ID: "rzp_live_x",
        PAYMENT_MODE: "sandbox",
      } as NodeJS.ProcessEnv),
    ).toBe("SANDBOX");
  });

  it("reports MIXED when only some AI providers are real", () => {
    expect(resolveModes({ ...base, ANTHROPIC_API_KEY: "x" }).provider).toBe("MIXED");
  });
});

/**
 * §28/§29. The exact environment docs/STAGING_SETUP.md tells an operator to set. If this stops
 * validating, the document is wrong — and an operator following it would meet a boot refusal
 * instead of a running deployment.
 */
describe("the documented staging environment", () => {
  const staging = {
    APP_ENV: "staging",
    APP_URL: "https://staging.growthos.in",
    DATABASE_URL: "postgresql://u:p@staging-db.internal:5432/growthos_staging",
    AUTH_SECRET: "s".repeat(40),
    TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
    DEMO_MODE: "false",
    JOB_DRIVER: "bullmq",
    REDIS_URL: "redis://staging-redis.internal:6379",
    STORAGE_DRIVER: "s3",
    S3_BUCKET: "growthos-staging",
    S3_ACCESS_KEY_ID: "x",
    S3_SECRET_ACCESS_KEY: "x",
    S3_ENDPOINT: "https://account.r2.cloudflarestorage.com",
    WEBHOOK_SHARED_SECRET: "a-real-staging-webhook-secret",
    ALLOW_MOCK_PROVIDERS: "true",
  } as NodeJS.ProcessEnv;

  it("boots, export-first, with mocked providers explicitly acknowledged", () => {
    const r = validateConfig(staging);
    expect(r.ok, r.blockers.join("; ")).toBe(true);
    expect(r.modes.storage).toBe("s3");
    expect(r.modes.jobs).toBe("bullmq");
    expect(r.modes.publishing).toBe("EXPORT_FIRST");
    expect(r.modes.demo).toBe(false);
    // Acknowledged, not hidden: the operator is still told every run.
    expect(r.warnings.join(" ")).toMatch(/mocked AI providers/);
  });

  it("refuses each way an operator could get staging wrong", () => {
    const cases: [string, NodeJS.ProcessEnv, RegExp][] = [
      [
        "mocks not acknowledged",
        { ...staging, ALLOW_MOCK_PROVIDERS: "" },
        /AI providers are mocked/,
      ],
      [
        "storage half configured",
        { ...staging, S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" },
        /falls back to local disk/,
      ],
      ["jobs inline", { ...staging, JOB_DRIVER: "inline" }, /inline in the web process/],
      ["demo mode left on", { ...staging, DEMO_MODE: "true" }, /DEMO_MODE is on/],
      ["http instead of https", { ...staging, APP_URL: "http://staging.growthos.in" }, /https/],
    ];
    for (const [label, env, expected] of cases) {
      const r = validateConfig(env);
      expect(r.ok, label).toBe(false);
      expect(r.blockers.join(" "), label).toMatch(expected);
    }
  });
});

describe("billing in production-like environments", () => {
  it("warns that paid checkout is refused when Razorpay keys are missing", () => {
    const r = validateConfig(prod);
    expect(r.warnings.join(" ")).toMatch(/paid checkout is refused/);
  });

  it("does not warn once Razorpay is configured", () => {
    const r = validateConfig({
      ...prod,
      RAZORPAY_KEY_ID: "rzp_live_x",
      RAZORPAY_KEY_SECRET: "x",
      RAZORPAY_WEBHOOK_SECRET: "x",
    });
    expect(r.warnings.join(" ")).not.toMatch(/paid checkout is refused/);
  });
});
