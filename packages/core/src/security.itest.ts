import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { isSafeRedirect, randomCode } from "@growthos/shared";
import {
  sniffMime,
  ALLOWED_UPLOAD_MIME,
  verifyWebhookSignature,
  hmacSha256Hex,
} from "@growthos/integrations";
import { createFixture, type Fixture } from "./test-helpers";
import { buildDestinationUrl, createTrackingLinkInternal, recordClick } from "./attribution";
import { authorizeBrand } from "./tenancy";
import { getBusinessProfile } from "./business-profile";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 120000);

describe("§40 tenant isolation", () => {
  it("refuses another tenant's brand without revealing that it exists", async () => {
    await expect(authorizeBrand(f.outsiderId, f.brandId, "brand:read")).rejects.toThrow(
      /not found/i,
    );
  });

  it("refuses a write permission the role does not carry", async () => {
    await expect(authorizeBrand(f.viewerId, f.brandId, "brand:update")).rejects.toThrow(
      /permission/i,
    );
  });

  it("does not let a tracking link be created against another tenant's content", async () => {
    const foreign = await prisma.contentItem.create({
      data: {
        brandId: f.otherBrandId,
        title: "Other tenant content",
        format: "IMAGE",
        language: "en",
        attributionCode: randomCode(8),
        status: "APPROVED",
      },
    });
    await expect(
      createTrackingLinkInternal(f.brandId, {
        kind: "WEBSITE",
        destinationUrl: "https://example.in",
        contentItemId: foreign.id,
      }),
    ).rejects.toThrow(/not found/i);
  });
});

describe("§41 tracking link and redirect safety", () => {
  it("refuses non-http schemes", () => {
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "file:///etc/passwd",
      "ftp://example.in/x",
    ]) {
      expect(() => buildDestinationUrl("WEBSITE", bad), bad).toThrow(/http or https/);
    }
  });

  it("refuses credentials in the URL, the classic phishing shape", () => {
    expect(() => buildDestinationUrl("WEBSITE", "https://paytm.in@evil.example/pay")).toThrow(
      /credentials/,
    );
  });

  it("accepts ordinary destinations and keeps them intact", () => {
    expect(buildDestinationUrl("WEBSITE", "shop.example.in/collections/new").toString()).toBe(
      "https://shop.example.in/collections/new",
    );
    expect(buildDestinationUrl("WHATSAPP", "919876543210").toString()).toBe(
      "https://wa.me/919876543210",
    );
  });

  it("refuses a WhatsApp destination that is not a phone number", () => {
    expect(() => buildDestinationUrl("WHATSAPP", "12345")).toThrow(/phone number/);
  });

  it("only allows same-origin relative redirects after login", () => {
    expect(isSafeRedirect("/app/b/123")).toBe(true);
    expect(isSafeRedirect("//evil.example")).toBe(false);
    expect(isSafeRedirect("https://evil.example")).toBe(false);
    expect(isSafeRedirect("/\\evil.example")).toBe(false);
  });

  it("puts no personal data in a tracking code, and enough entropy to resist guessing", async () => {
    const codes = new Set(Array.from({ length: 2000 }, () => randomCode(8)));
    expect(codes.size).toBeGreaterThan(1990);
    for (const c of [...codes].slice(0, 50)) expect(c).toMatch(/^[a-z0-9]{8}$/);
  });

  it("records the click before redirecting, even for an unknown visitor", async () => {
    const content = await prisma.contentItem.create({
      data: {
        brandId: f.brandId,
        title: "Security test",
        format: "IMAGE",
        language: "en",
        attributionCode: randomCode(8),
        status: "APPROVED",
      },
    });
    const link = await createTrackingLinkInternal(f.brandId, {
      kind: "WEBSITE",
      destinationUrl: "https://example.in/offer",
      contentItemId: content.id,
    });
    const before = await prisma.clickEvent.count();
    await recordClick(link.code, { ip: "1.2.3.4", userAgent: "test" });
    expect(await prisma.clickEvent.count()).toBe(before + 1);
  });
});

describe("§40 upload validation", () => {
  it("rejects a file whose real bytes do not match its claimed type", () => {
    const html = Buffer.from("<html><script>alert(1)</script></html>");
    expect(sniffMime(html)).toBeNull();
  });

  it("accepts only the allow-listed types", () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const sniffed = sniffMime(png);
    expect(sniffed).toBe("image/png");
    expect(ALLOWED_UPLOAD_MIME[sniffed!]).toBeTruthy();
    expect(ALLOWED_UPLOAD_MIME["text/html"]).toBeUndefined();
    expect(ALLOWED_UPLOAD_MIME["image/svg+xml"], "SVG can carry script").toBeUndefined();
  });
});

describe("§40 webhook authenticity", () => {
  const secret = "webhook-secret-value";
  const body = JSON.stringify({ name: "Anjali", phone: "9876543210" });

  it("accepts only a correct signature", () => {
    const good = hmacSha256Hex(secret, body);
    expect(verifyWebhookSignature(secret, body, good)).toBe(true);
    expect(verifyWebhookSignature(secret, body, good.replace(/.$/, "0"))).toBe(false);
    expect(verifyWebhookSignature(secret, body, null)).toBe(false);
    expect(verifyWebhookSignature(secret, `${body} `, good)).toBe(false);
    expect(verifyWebhookSignature("other-secret", body, good)).toBe(false);
  });
});

describe("§42 media authorization inputs", () => {
  it("business profile reads are tenant scoped", async () => {
    const profile = await getBusinessProfile(f.brandId);
    expect(profile.brandId).toBe(f.brandId);
  });
});
