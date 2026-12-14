import { describe, expect, it } from "vitest";
import { clientIpFromHeaders, trustedProxyCount, UNKNOWN_CLIENT_IP } from "./client-ip";

const h = (values: Record<string, string>) => ({
  get: (name: string) => values[name.toLowerCase()] ?? null,
});

describe("clientIpFromHeaders", () => {
  it("ignores a client-supplied X-Forwarded-For prefix behind one proxy", () => {
    // The client sent "1.1.1.1"; our proxy appended the real peer address.
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "1.1.1.1, 203.0.113.9" }), {})).toBe(
      "203.0.113.9",
    );
  });

  it("cannot be steered by rotating spoofed entries", () => {
    const a = clientIpFromHeaders(h({ "x-forwarded-for": "9.9.9.1, 203.0.113.9" }), {});
    const b = clientIpFromHeaders(h({ "x-forwarded-for": "9.9.9.2, 203.0.113.9" }), {});
    expect(a).toBe(b);
  });

  it("counts trusted proxies from the right", () => {
    const headers = h({ "x-forwarded-for": "6.6.6.6, 198.51.100.7, 10.0.0.2" });
    expect(clientIpFromHeaders(headers, { TRUSTED_PROXY_COUNT: "2" })).toBe("198.51.100.7");
  });

  it("uses the leftmost entry when the chain is shorter than the proxy count", () => {
    expect(
      clientIpFromHeaders(h({ "x-forwarded-for": "198.51.100.7" }), { TRUSTED_PROXY_COUNT: "3" }),
    ).toBe("198.51.100.7");
  });

  it("falls back to X-Real-IP, then to a fixed bucket", () => {
    expect(clientIpFromHeaders(h({ "x-real-ip": "203.0.113.5" }), {})).toBe("203.0.113.5");
    expect(clientIpFromHeaders(h({}), {})).toBe(UNKNOWN_CLIENT_IP);
  });

  it("treats a malformed TRUSTED_PROXY_COUNT as the default", () => {
    expect(trustedProxyCount({ TRUSTED_PROXY_COUNT: "abc" })).toBe(1);
    expect(trustedProxyCount({ TRUSTED_PROXY_COUNT: "0" })).toBe(1);
    expect(trustedProxyCount({ TRUSTED_PROXY_COUNT: "2" })).toBe(2);
  });
});
