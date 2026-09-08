import { describe, expect, it } from "vitest";
import { getProviderHealth, getOwnerFacingProviders } from "./provider-health";

/**
 * §45. Provider health is rendered on an operator console, on a customer-facing page, and inside
 * the readiness probe — three surfaces, one of them public. A status board that leaks the value
 * it is reporting on would be the worst possible place to do it.
 */
describe("provider health never reports a value, only a state", () => {
  const secrets = {
    ANTHROPIC_API_KEY: "sk-ant-do-not-print-this-anywhere",
    FAL_KEY: "fal-secret-value-abcdef",
    SARVAM_API_KEY: "sarvam-secret-value-abcdef",
    YOUTUBE_API_KEY: "AIza-youtube-secret-value",
    RAZORPAY_KEY_ID: "rzp_test_secretvalue",
    RAZORPAY_KEY_SECRET: "rzp-secret-value",
    S3_BUCKET: "bucket-name-is-not-secret",
    S3_ACCESS_KEY_ID: "AKIA-secret-access-key-id",
    S3_SECRET_ACCESS_KEY: "s3-secret-value",
    EMAIL_FROM: "hello@growthos.in",
    RESEND_API_KEY: "re_secret_value_here",
    META_APP_ID: "meta-app-id-value",
    META_APP_SECRET: "meta-app-secret-value",
    WHATSAPP_ACCESS_TOKEN: "whatsapp-token-value",
    STORAGE_DRIVER: "s3",
  } as NodeJS.ProcessEnv;

  const SENSITIVE = [
    "ANTHROPIC_API_KEY",
    "FAL_KEY",
    "SARVAM_API_KEY",
    "YOUTUBE_API_KEY",
    "RAZORPAY_KEY_SECRET",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
    "RESEND_API_KEY",
    "META_APP_SECRET",
    "WHATSAPP_ACCESS_TOKEN",
  ] as const;

  it("the operator view contains no credential value", () => {
    const serialized = JSON.stringify(getProviderHealth(secrets));
    for (const key of SENSITIVE) expect(serialized, key).not.toContain(secrets[key]!);
  });

  it("the customer view contains no credential value and no variable names", () => {
    const owner = getOwnerFacingProviders(secrets);
    const serialized = JSON.stringify(owner);
    for (const key of SENSITIVE) {
      expect(serialized, key).not.toContain(secrets[key]!);
      // She should not be reading our environment variable names either.
      expect(serialized, key).not.toContain(key);
    }
  });

  it("gives every capability an owner-facing sentence, not the operator's", () => {
    const owner = getOwnerFacingProviders(secrets);
    expect(owner.length).toBeGreaterThan(5);
    for (const p of owner) {
      expect(p.what.length, p.key).toBeGreaterThan(10);
      expect(p.meaning.length, p.key).toBeGreaterThan(5);
    }
  });

  it("keeps click attribution and Cloud messaging as separate capabilities", () => {
    // Conflating them would let "WhatsApp is not connected" contradict a tracked link that works.
    const owner = getOwnerFacingProviders({});
    const clicks = owner.find((p) => p.key === "whatsapp_click");
    const cloud = owner.find((p) => p.key === "whatsapp_cloud");
    expect(clicks?.status).toBe("CONNECTED");
    expect(cloud?.status).not.toBe("CONNECTED");
  });

  it("reports storage as needing attention when it is silently on local disk", () => {
    const half = { ...secrets, S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" };
    const storage = getOwnerFacingProviders(half).find((p) => p.key === "storage");
    expect(storage?.status).toBe("NEEDS_ATTENTION");
  });
});
