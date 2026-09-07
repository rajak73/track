import { describe, it, expect } from "vitest";
import { verticalRegistry } from "@growthos/shared";
import {
  conversionFieldsFor,
  missingForReadiness,
  normalizeUrlValue,
  stepsFor,
  validateField,
  whatsappPreview,
} from "./onboarding";

const salon = verticalRegistry.get("SALON");
const restaurant = verticalRegistry.get("RESTAURANT");
const d2c = verticalRegistry.get("D2C");

/**
 * §2/§36/§37. The onboarding engine must know about steps, not about salons. Every assertion here
 * is really the same one: what a vertical is asked comes from its definition, so a new vertical is
 * a data change and never a rewrite of the wizard.
 */
describe("onboarding asks what the vertical says to ask", () => {
  it("asks a salon for its booking number, and a D2C brand for its store", () => {
    const salonKeys = conversionFieldsFor(salon).map((f) => f.key);
    const d2cKeys = conversionFieldsFor(d2c).map((f) => f.key);

    expect(salonKeys).toContain("bookingWhatsapp");
    expect(d2cKeys).toContain("storeUrl");
    // The proof that nothing is hardcoded: a D2C brand is never asked for a WhatsApp booking
    // number, and a salon is never asked for a store URL.
    expect(d2cKeys).not.toContain("bookingWhatsapp");
    expect(salonKeys).not.toContain("storeUrl");
  });

  it("asks a restaurant about its cuisine and ordering links, not about hair", () => {
    const keys = conversionFieldsFor(restaurant).map((f) => f.key);
    expect(keys).toContain("cuisine");
    expect(keys.some((k) => k === "orderUrl" || k === "reservationUrl")).toBe(true);
    expect(keys).not.toContain("bookingWhatsapp");
  });

  it("only shows the locality step to businesses whose customers walk in", () => {
    // A salon is a place you go; a D2C brand is not.
    expect(stepsFor(salon)).toContain("location");
    expect(stepsFor(d2c)).not.toContain("location");
  });

  it("never asks the same thing twice — the offerings step owns offerings", () => {
    for (const v of [salon, restaurant, d2c]) {
      expect(conversionFieldsFor(v).map((f) => f.key)).not.toContain("offerings");
    }
  });
});

describe("readiness is one calculation, driven by the vertical", () => {
  it("holds a salon back until it can actually attribute a booking", () => {
    const missing = missingForReadiness(salon, { name: "Aura Salon" }, 0);
    expect(missing).toContain("Booking WhatsApp number");
    expect(missing.some((m) => /service/i.test(m))).toBe(true);
    expect(missing).toContain("Area / locality");
  });

  it("clears a salon that has supplied all of it", () => {
    const missing = missingForReadiness(
      salon,
      { name: "Aura Salon", bookingWhatsapp: "9876543210", location: "Bandra West" },
      3,
    );
    expect(missing).toEqual([]);
  });

  it("does not demand a WhatsApp number from a D2C brand", () => {
    const missing = missingForReadiness(
      d2c,
      { name: "BoltCharge", storeUrl: "https://bolt.in", targetCustomer: "Commuters" },
      2,
    );
    expect(missing).toEqual([]);
  });

  it("still holds a D2C brand back without its store", () => {
    const missing = missingForReadiness(d2c, { name: "BoltCharge", targetCustomer: "x" }, 2);
    expect(missing).toContain("Store URL");
  });
});

describe("field validation speaks to the owner, not to a schema", () => {
  const phone = salon.onboardingFields.find((f) => f.key === "bookingWhatsapp")!;
  const store = d2c.onboardingFields.find((f) => f.key === "storeUrl")!;

  it("explains what a phone number should look like", () => {
    expect(validateField(phone, "12")).toMatch(/10 digits/);
    expect(validateField(phone, "9876543210")).toBeNull();
  });

  it("accepts a website typed the way people say it out loud", () => {
    // "auralounge.in" is how an owner writes her domain; it used to fail the whole flow.
    expect(validateField(store, "bolt.in")).toBeNull();
    expect(normalizeUrlValue("bolt.in")).toBe("https://bolt.in");
    expect(normalizeUrlValue("https://bolt.in")).toBe("https://bolt.in");
  });

  it("rejects something that is not a web address at all", () => {
    expect(validateField(store, "not a website")).toMatch(/web address/i);
  });

  it("names the missing field rather than reporting a type error", () => {
    expect(validateField(phone, "")).toBe("Booking WhatsApp number is needed before we can go on.");
  });

  it("lets the owner see exactly where her customers will land", () => {
    const preview = whatsappPreview("98765 43210");
    expect(preview?.normalized).toBe("919876543210");
    expect(preview?.link).toBe("https://wa.me/919876543210");
    expect(whatsappPreview("12")).toBeNull();
  });
});
