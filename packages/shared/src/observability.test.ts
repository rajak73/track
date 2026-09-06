import { describe, expect, it, vi } from "vitest";
import {
  redact,
  maskValue,
  createLogger,
  correlationIdFrom,
  newCorrelationId,
} from "./observability";

describe("§43 PII and secrets never reach the logs", () => {
  it("masks personal data but keeps its shape", () => {
    expect(maskValue("9876543210")).toBe("***210");
    expect(maskValue("anjali@example.in")).toBe("an***@example.in");
  });

  it("redacts secrets outright and masks PII, at any depth", () => {
    const out = redact({
      brandId: "brand_1",
      lead: { name: "Anjali Rao", phone: "+91 98765 43210", email: "a@b.in" },
      auth: { accessToken: "ya29.secret", apiKey: "sk-123" },
      nested: [{ customerPhone: "9876543210" }],
    }) as Record<string, Record<string, string>>;

    expect(out.brandId).toBe("brand_1");
    expect(out.lead!.phone).toBe("***210");
    expect(out.lead!.name).toBe("An***");
    expect(out.lead!.email).toBe("a***@b.in");
    expect(out.auth!.accessToken).toBe("[redacted]");
    expect(out.auth!.apiKey).toBe("[redacted]");
    expect(JSON.stringify(out)).not.toContain("98765");
    expect(JSON.stringify(out)).not.toContain("ya29");
  });

  it("keeps internal ids, which identify a row rather than a person", () => {
    const out = redact({ leadId: "lead_1", jobId: "job_2", contentItemId: "c_3" });
    expect(out).toEqual({ leadId: "lead_1", jobId: "job_2", contentItemId: "c_3" });
  });

  it("logs redacted context as one JSON line", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    createLogger("web").error("publish failed", {
      correlationId: "abc123",
      brandId: "b1",
      phone: "9876543210",
    });
    const line = JSON.parse(spy.mock.calls[0]![0] as string);
    expect(line.service).toBe("web");
    expect(line.correlationId).toBe("abc123");
    expect(line.phone).toBe("***210");
    spy.mockRestore();
  });

  it("respects LOG_LEVEL", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const saved = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = "warn";
    createLogger("web").info("should not appear");
    expect(spy).not.toHaveBeenCalled();
    process.env.LOG_LEVEL = saved;
    spy.mockRestore();
  });
});

describe("§32 correlation ids", () => {
  it("accepts a sane inbound id so a trace can span services", () => {
    expect(correlationIdFrom("abc123def456")).toBe("abc123def456");
  });

  it("replaces a hostile or missing id", () => {
    expect(correlationIdFrom(null)).toMatch(/^[a-z0-9]{14}$/);
    expect(correlationIdFrom("<script>alert(1)</script>")).not.toContain("<");
    expect(correlationIdFrom("x")).toMatch(/^[a-z0-9]{14}$/);
  });

  it("generates unique ids", () => {
    const ids = new Set(Array.from({ length: 500 }, newCorrelationId));
    expect(ids.size).toBe(500);
  });
});
