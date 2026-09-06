import { describe, expect, it } from "vitest";
import {
  averagePrice,
  normalizeWhatsappNumber,
  priceLabel,
  SALON_SERVICE_TEMPLATES,
  salonProfileSchema,
  waMeLink,
} from "./salon";

describe("salon vertical pack (BR-003)", () => {
  it("normalises Indian WhatsApp numbers and builds wa.me links", () => {
    expect(normalizeWhatsappNumber("98765 43210")).toBe("919876543210");
    expect(normalizeWhatsappNumber("+91 98765-43210")).toBe("919876543210");
    expect(normalizeWhatsappNumber("12345")).toBeNull();
    expect(normalizeWhatsappNumber("")).toBeNull();
    expect(waMeLink("9876543210")).toBe("https://wa.me/919876543210");
    expect(waMeLink("9876543210", "Hi! I saw your Reel")).toBe(
      "https://wa.me/919876543210?text=Hi!%20I%20saw%20your%20Reel",
    );
    expect(waMeLink("nope")).toBeNull();
  });

  it("formats service prices as ranges or single values", () => {
    expect(
      priceLabel({ name: "x", category: "HAIR", priceMin: 600, priceMax: 1500, popular: false }),
    ).toBe("₹600 – ₹1,500");
    expect(priceLabel({ name: "x", category: "HAIR", priceMin: 600, popular: false })).toBe("₹600");
    expect(
      averagePrice({ name: "x", category: "HAIR", priceMin: 600, priceMax: 1500, popular: false }),
    ).toBe(1050);
  });

  it("validates a salon profile and defaults the asset inventory", () => {
    const parsed = salonProfileSchema.parse({
      services: SALON_SERVICE_TEMPLATES.slice(0, 3),
      bookingWhatsapp: "9876543210",
    });
    expect(parsed.services).toHaveLength(3);
    expect(parsed.assetInventory.beforeAfter).toBe(0);
    expect(parsed.claims).toEqual([]);
    expect(() =>
      salonProfileSchema.parse({ services: [{ name: "x", category: "HAIR", priceMin: -5 }] }),
    ).toThrow();
  });

  it("ships an editable starter menu with popular services marked", () => {
    expect(SALON_SERVICE_TEMPLATES.length).toBeGreaterThanOrEqual(8);
    expect(SALON_SERVICE_TEMPLATES.filter((s) => s.popular).length).toBeGreaterThanOrEqual(4);
  });
});
