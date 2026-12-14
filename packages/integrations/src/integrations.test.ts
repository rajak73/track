import { afterEach, describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  hmacSha256Hex,
  verifyWebhookSignature,
} from "./security/crypto";
import { MockPublisher } from "./publishers/mock";
import {
  ManualTrendProvider,
  UserSubmittedURLProvider,
  CompetitorWatchlistProvider,
} from "./trends/providers";
import { parseWebsiteHtml } from "./brand-sources";
import { parseCloudApiInbound, MockWhatsAppProvider } from "./whatsapp";
import { sniffMime, LocalStorageDriver } from "./storage";
import { createManagedTempDir } from "@growthos/shared/temp-dirs";
import { emailSendingAvailable, getEmailProvider } from "./email";

describe("crypto", () => {
  it("round-trips secrets and verifies HMAC signatures", () => {
    process.env.AUTH_SECRET = "test";
    const enc = encryptSecret("token-123");
    expect(decryptSecret(enc)).toBe("token-123");
    const sig = hmacSha256Hex("s", "body");
    expect(verifyWebhookSignature("s", "body", `sha256=${sig}`)).toBe(true);
    expect(verifyWebhookSignature("s", "body2", `sha256=${sig}`)).toBe(false);
  });
});

describe("MockPublisher", () => {
  it("is idempotent and retries transient failures", async () => {
    const p = new MockPublisher("INSTAGRAM");
    const stages: string[] = [];
    const input = {
      idempotencyKey: "k1",
      platform: "INSTAGRAM" as const,
      accountExternalId: "a",
      accessToken: null,
      caption: "hello [fail-once]",
      hashtags: [],
      mediaUrl: null,
      mediaType: "IMAGE" as const,
      scheduledFor: new Date(),
    };
    await expect(
      p.publish(input, (s) => {
        stages.push(s);
      }),
    ).rejects.toMatchObject({ retryable: true });
    const r1 = await p.publish(input, (s) => {
      stages.push(s);
    });
    const r2 = await p.publish(input);
    expect(r1.externalPostId).toBe(r2.externalPostId);
    expect(stages).toEqual(["UPLOADING", "UPLOADING", "PROCESSING"]);
    const m = await p.fetchMetrics(r1.externalPostId, null, new Date(Date.now() - 48 * 36e5));
    expect(m.views).toBeGreaterThan(100);
  });
});

describe("trend providers", () => {
  it("manual provider returns seeded trends filtered by industry", async () => {
    const all = await new ManualTrendProvider().fetchTrends({});
    const salon = await new ManualTrendProvider().fetchTrends({ industries: ["salon"] });
    expect(all.length).toBeGreaterThan(15);
    expect(salon.length).toBeLessThan(all.length);
    expect(salon.every((t) => t.industries?.includes("salon"))).toBe(true);
  });
  it("user URL provider parses instagram URLs offline", async () => {
    const [t] = await new UserSubmittedURLProvider().fetchTrends({
      context: {
        url: "https://www.instagram.com/reel/Cxyz123/",
        organizationId: "org1",
        note: "Cool reel",
      },
    });
    expect(t?.externalId).toBe("org1:Cxyz123");
    expect(t?.platform).toBe("INSTAGRAM");
    expect(t?.title).toBe("Cool reel");
  });
  it("competitor provider filters low-view posts", async () => {
    const posts = [
      {
        competitorName: "A",
        competitorHandle: "@a",
        competitorFollowers: 10,
        platform: "INSTAGRAM" as const,
        externalId: "1",
        url: null,
        format: "TEMPLATE_REEL",
        hookType: null,
        theme: null,
        caption: "Big reel #x",
        language: "en",
        publishedAt: new Date(),
        views: 9000,
        likes: 100,
        comments: 1,
        shares: 2,
        industry: "salon",
        region: "South",
      },
      {
        competitorName: "A",
        competitorHandle: "@a",
        competitorFollowers: 10,
        platform: "INSTAGRAM" as const,
        externalId: "2",
        url: null,
        format: "IMAGE",
        hookType: null,
        theme: null,
        caption: "small",
        language: "en",
        publishedAt: new Date(),
        views: 100,
        likes: 1,
        comments: 0,
        shares: 0,
        industry: "salon",
        region: "South",
      },
    ];
    const r = await new CompetitorWatchlistProvider().fetchTrends({
      context: { posts, organizationId: "o" },
    });
    expect(r).toHaveLength(1);
    expect(r[0]?.hashtags).toEqual(["#x"]);
  });
});

describe("website parsing", () => {
  it("extracts meta, links, colors and products", () => {
    const html = `<html><head><title>Aura Skin</title><meta name="description" content="Clean beauty"><style>.a{color:#ff6600}</style></head><body><a href="https://instagram.com/aura">IG</a><a href="https://wa.me/919999">wa</a><div class="product"><h3>Glow Serum</h3><span>₹899</span></div><p>Hello world</p></body></html>`;
    const r = parseWebsiteHtml(html, "https://aura.in");
    expect(r.title).toBe("Aura Skin");
    expect(r.links.instagram).toContain("instagram");
    expect(r.links.whatsapp).toContain("wa.me");
    expect(r.colors).toContain("#ff6600");
    expect(r.products[0]).toMatchObject({ name: "Glow Serum", price: "₹899" });
  });
});

describe("whatsapp", () => {
  it("parses cloud API inbound payloads and mock shape", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { display_phone_number: "1" },
                messages: [
                  {
                    id: "m1",
                    from: "9199",
                    timestamp: "1700000000",
                    type: "interactive",
                    interactive: { button_reply: { id: "approve:opp1", title: "Approve" } },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const [m] = parseCloudApiInbound(payload);
    expect(m?.buttonId).toBe("approve:opp1");
    const mock = new MockWhatsAppProvider();
    expect(mock.parseInbound({ from: "9", text: "1" })[0]?.text).toBe("1");
  });
});

describe("storage", () => {
  it("sniffs mime types and blocks traversal", async () => {
    expect(sniffMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(
      "image/png",
    );
    const driver = new LocalStorageDriver(
      createManagedTempDir("test", `storage-${process.pid}`),
      "http://localhost:3000",
    );
    await expect(driver.put("../escape.txt", Buffer.from("x"), "text/plain")).rejects.toThrow();
    const obj = await driver.put("brand/a.txt", Buffer.from("hi"), "text/plain");
    expect(obj.url).toBe("http://localhost:3000/media/brand/a.txt");
    expect((await driver.get("brand/a.txt"))?.toString()).toBe("hi");
  });
});

describe("token encryption key handling", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("refuses a derived key in staging and production", () => {
    delete process.env.TOKEN_ENCRYPTION_KEY;
    process.env.APP_ENV = "staging";
    process.env.AUTH_SECRET = "a".repeat(40);
    expect(() => encryptSecret("token")).toThrow(/TOKEN_ENCRYPTION_KEY is required/);
  });

  it("round-trips with an explicit key", () => {
    process.env.APP_ENV = "production";
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("base64");
    const payload = encryptSecret("ya29.some-oauth-token");
    expect(payload).not.toContain("ya29");
    expect(decryptSecret(payload)).toBe("ya29.some-oauth-token");
  });

  it("still works in development without an explicit key", () => {
    delete process.env.TOKEN_ENCRYPTION_KEY;
    process.env.APP_ENV = "development";
    process.env.AUTH_SECRET = "a".repeat(40);
    expect(decryptSecret(encryptSecret("dev-token"))).toBe("dev-token");
  });
});

/**
 * §20. "We have emailed you a link" is the one message an owner cannot do without: without it,
 * forgetting a password means losing the account. The old check looked only for an API key, so a
 * deployment with a key and no sender address reported a working channel and sent nothing.
 */
describe("email delivery is claimed only when it can happen", () => {
  it("is unavailable with nothing configured", () => {
    expect(emailSendingAvailable({})).toBe(false);
    expect(getEmailProvider({}).name).toBe("none");
  });

  it("is unavailable with an API key but no sender address", () => {
    expect(emailSendingAvailable({ RESEND_API_KEY: "re_test" })).toBe(false);
  });

  it("is unavailable with a sender address but no provider", () => {
    expect(emailSendingAvailable({ EMAIL_FROM: "hello@growthos.in" })).toBe(false);
  });

  it("picks a provider once both halves are present", () => {
    const resend = { RESEND_API_KEY: "re_test", EMAIL_FROM: "hello@growthos.in" };
    expect(emailSendingAvailable(resend)).toBe(true);
    expect(getEmailProvider(resend).name).toBe("resend");

    const postmark = { POSTMARK_API_KEY: "pm_test", EMAIL_FROM: "hello@growthos.in" };
    expect(getEmailProvider(postmark).name).toBe("postmark");
  });

  it("does not claim SMTP support it does not have", () => {
    // Supporting SMTP would need a dependency we have not added. Reporting it as configured and
    // then dropping the message is exactly the failure this guards against.
    expect(
      emailSendingAvailable({ SMTP_URL: "smtp://user:pass@host:587", EMAIL_FROM: "a@b.in" }),
    ).toBe(false);
  });
});

describe("billing provider selection", () => {
  it("uses the mock checkout only outside production-like environments", async () => {
    const { getBillingProvider, mockBillingAllowed } = await import("./billing");
    expect(getBillingProvider({ APP_ENV: "development" }).name).toBe("MOCK");
    expect(getBillingProvider({ APP_ENV: "test" }).name).toBe("MOCK");
    expect(mockBillingAllowed({ APP_ENV: "development" })).toBe(true);

    for (const env of [
      { APP_ENV: "production" },
      { APP_ENV: "staging" },
      { NODE_ENV: "production" },
    ]) {
      const provider = getBillingProvider(env as NodeJS.ProcessEnv);
      expect(provider.name).toBe("UNCONFIGURED");
      expect(provider.verifyWebhookSignature("{}", "sig")).toBe(false);
      await expect(provider.createOrder({ amountInr: 499, receipt: "r" })).rejects.toMatchObject({
        status: 503,
        code: "BILLING_NOT_CONFIGURED",
      });
      expect(mockBillingAllowed(env as NodeJS.ProcessEnv)).toBe(false);
    }
  });

  it("uses Razorpay whenever its keys are present", async () => {
    const { getBillingProvider } = await import("./billing");
    const env = { APP_ENV: "production", RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "s" };
    expect(getBillingProvider(env).name).toBe("RAZORPAY");
  });
});

describe("per-brand webhook signatures", () => {
  const master = "master-webhook-secret-for-tests";
  const body = '{"name":"Priya","phone":"9876543210"}';
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const ts = Math.floor(now / 1000);

  it("accepts a fresh request signed with the brand's own secret", async () => {
    const { brandWebhookSecret, signBrandWebhook, verifyBrandWebhook } =
      await import("./security/crypto");
    const signature = signBrandWebhook(brandWebhookSecret(master, "brand_a"), ts, body);
    expect(
      verifyBrandWebhook({
        masterSecret: master,
        brandId: "brand_a",
        rawBody: body,
        signature,
        timestamp: String(ts),
        allowLegacy: false,
        nowMs: now,
      }),
    ).toEqual({ ok: true, scheme: "brand" });
  });

  it("refuses a signature made for another brand", async () => {
    const { brandWebhookSecret, signBrandWebhook, verifyBrandWebhook } =
      await import("./security/crypto");
    const signature = signBrandWebhook(brandWebhookSecret(master, "brand_a"), ts, body);
    expect(
      verifyBrandWebhook({
        masterSecret: master,
        brandId: "brand_b",
        rawBody: body,
        signature,
        timestamp: String(ts),
        allowLegacy: true,
        nowMs: now,
      }),
    ).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("refuses a replay outside the window and a tampered timestamp", async () => {
    const {
      brandWebhookSecret,
      signBrandWebhook,
      verifyBrandWebhook,
      WEBHOOK_REPLAY_WINDOW_SECONDS,
    } = await import("./security/crypto");
    const secret = brandWebhookSecret(master, "brand_a");
    const old = ts - WEBHOOK_REPLAY_WINDOW_SECONDS - 1;
    const base = {
      masterSecret: master,
      brandId: "brand_a",
      rawBody: body,
      allowLegacy: true,
      nowMs: now,
    };
    expect(
      verifyBrandWebhook({
        ...base,
        signature: signBrandWebhook(secret, old, body),
        timestamp: String(old),
      }),
    ).toEqual({ ok: false, reason: "stale_timestamp" });
    // Re-stamping an old capture with a fresh timestamp breaks the signature.
    expect(
      verifyBrandWebhook({
        ...base,
        signature: signBrandWebhook(secret, old, body),
        timestamp: String(ts),
      }),
    ).toEqual({ ok: false, reason: "bad_signature" });
    expect(
      verifyBrandWebhook({ ...base, signature: "sha256=x", timestamp: "not-a-number" }),
    ).toEqual({ ok: false, reason: "stale_timestamp" });
  });

  it("accepts the legacy global signature only where allowed", async () => {
    const { verifyBrandWebhook, legacyWebhookSignaturesAllowed } =
      await import("./security/crypto");
    const legacy = `sha256=${hmacSha256Hex(master, body)}`;
    const base = {
      masterSecret: master,
      brandId: "brand_a",
      rawBody: body,
      signature: legacy,
      timestamp: null,
    };
    expect(verifyBrandWebhook({ ...base, allowLegacy: true })).toEqual({
      ok: true,
      scheme: "legacy",
    });
    expect(verifyBrandWebhook({ ...base, allowLegacy: false })).toEqual({
      ok: false,
      reason: "legacy_refused",
    });

    expect(legacyWebhookSignaturesAllowed({ APP_ENV: "development" })).toBe(true);
    expect(legacyWebhookSignaturesAllowed({ APP_ENV: "production" })).toBe(false);
    expect(legacyWebhookSignaturesAllowed({ APP_ENV: "staging" })).toBe(false);
    expect(
      legacyWebhookSignaturesAllowed({
        APP_ENV: "production",
        WEBHOOK_ALLOW_LEGACY_SIGNATURE: "true",
      }),
    ).toBe(true);
    expect(
      legacyWebhookSignaturesAllowed({
        APP_ENV: "development",
        WEBHOOK_ALLOW_LEGACY_SIGNATURE: "false",
      }),
    ).toBe(false);
  });

  it("refuses a missing signature", async () => {
    const { verifyBrandWebhook } = await import("./security/crypto");
    expect(
      verifyBrandWebhook({
        masterSecret: master,
        brandId: "brand_a",
        rawBody: body,
        signature: null,
        timestamp: String(ts),
        allowLegacy: true,
      }),
    ).toEqual({ ok: false, reason: "missing_signature" });
  });
});
