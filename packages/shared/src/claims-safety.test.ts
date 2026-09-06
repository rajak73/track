import { describe, expect, it } from "vitest";
import { findUnsafeClaims, isCopyClaimSafe } from "./provenance";
import { generateBookingReference, normalizeBookingReference } from "./pilot";

describe("BRD §19: the AI may not invent social proof", () => {
  it("flags invented customer counts, ratings, superlatives and guarantees", () => {
    const cases = [
      ["Join our 500+ happy customers today", "CUSTOMER_COUNT"],
      ["Rated 4.9 stars by our clients", "RATING"],
      ["The best salon in Hyderabad", "SUPERLATIVE"],
      ["Guaranteed results in one sitting", "GUARANTEE"],
      ["Our award-winning stylists", "AWARD"],
      ["This treatment cures hair fall", "MEDICAL"],
    ] as const;
    for (const [text, kind] of cases) {
      const found = findUnsafeClaims(text);
      expect(
        found.map((f) => f.kind),
        text,
      ).toContain(kind);
      expect(isCopyClaimSafe(text)).toBe(false);
    }
  });

  it("allows a claim the business actually supplied, marked as supplied", () => {
    const supplied = ["Rated 4.9 stars by our clients on Google"];
    const text = "Rated 4.9 stars by our clients on Google";
    const found = findUnsafeClaims(text, supplied);
    expect(found).toHaveLength(1);
    expect(found[0]!.supplied).toBe(true);
    expect(isCopyClaimSafe(text, supplied)).toBe(true);
    // The same claim without the business supplying it stays unsafe.
    expect(isCopyClaimSafe(text, [])).toBe(false);
  });

  it("passes ordinary salon copy", () => {
    for (const ok of [
      "Book your keratin slot on WhatsApp this week",
      "Monsoon frizz? Here's what we do differently",
      "₹2,500 global colour, walk in this Saturday",
    ]) {
      expect(findUnsafeClaims(ok), ok).toEqual([]);
      expect(isCopyClaimSafe(ok)).toBe(true);
    }
  });
});

describe("BRD §12: booking references are human-quotable, not database ids", () => {
  it("generates short readable references without look-alike characters", () => {
    for (let i = 0; i < 200; i++) {
      const ref = generateBookingReference();
      expect(ref).toMatch(/^GOS-[ACDEFGHJKMNPQRTUVWXY34679]{4}$/);
      // No 0/O, 1/I/L, 2/Z, 5/S, 8/B confusions.
      expect(ref.slice(4)).not.toMatch(/[0O1IL2Z5S8B]/);
    }
  });

  it("normalises however staff type it back", () => {
    const ref = "GOS-7K4M";
    for (const variant of ["GOS-7K4M", "gos-7k4m", "gos 7k4m", "7K4M", "7k4m", " GOS7K4M "]) {
      expect(normalizeBookingReference(variant), variant).toBe(ref);
    }
    expect(normalizeBookingReference("nonsense")).toBeNull();
    expect(normalizeBookingReference("GOS-70IM")).toBeNull(); // contains excluded chars
    expect(normalizeBookingReference("")).toBeNull();
  });

  it("references are unique enough for a pilot cohort", () => {
    const seen = new Set(Array.from({ length: 3000 }, () => generateBookingReference()));
    // 26^4 ≈ 457k space; collisions across 3000 draws should be negligible.
    expect(seen.size).toBeGreaterThan(2960);
  });
});

describe("BRD §29: no unsupported reality language in shipped copy", () => {
  it("blocks virality and certainty claims that GrowthOS cannot substantiate", () => {
    // These are the exact phrasings the §29 audit looks for.
    for (const bad of [
      "This is going viral in Hyderabad",
      "Guaranteed bookings from this Reel",
      "Best salon in the city, 4.9 stars",
    ]) {
      expect(isCopyClaimSafe(bad), bad).toBe(false);
    }
  });

  it("permits factual, checkable statements", () => {
    for (const ok of [
      "Tagged for Hyderabad, your city",
      "Curated from an Instagram Reel posted 2 days ago",
      "3 of your last 5 posts were template reels",
    ]) {
      expect(isCopyClaimSafe(ok), ok).toBe(true);
    }
  });
});

describe("claim rules are vertical-agnostic", () => {
  it("flags ranking claims outside the salon vocabulary", () => {
    for (const text of [
      "Best biryani in Bengaluru",
      "The #1 growth platform",
      "Top-rated gym near you",
      "Finest cotton shirts in India",
    ]) {
      expect(findUnsafeClaims(text).some((f) => f.kind === "SUPERLATIVE")).toBe(true);
    }
  });

  it("leaves ordinary copy alone", () => {
    for (const text of [
      "Book your slot for this weekend",
      "New menu drops on Friday",
      "Walk in any day before 7pm",
    ]) {
      expect(findUnsafeClaims(text)).toHaveLength(0);
    }
  });
});
