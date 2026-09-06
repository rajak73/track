import { describe, expect, it } from "vitest";
import {
  DATA_SOURCE_CLASSES,
  PROVENANCE,
  confidenceBand,
  evidenceConfidence,
  isClaimSafe,
  isObservedFact,
} from "./provenance";

describe("BR-028 / RULE-05: provenance separation", () => {
  it("only real and curated data may be described as observed fact", () => {
    expect(isObservedFact("REAL")).toBe(true);
    expect(isObservedFact("CURATED")).toBe(true);
    expect(isObservedFact("USER_SUPPLIED")).toBe(false);
    expect(isObservedFact("SYNTHETIC")).toBe(false);
    expect(isObservedFact("MOCK")).toBe(false);
  });

  it("synthetic and mock data are never claim-safe", () => {
    expect(isClaimSafe("SYNTHETIC")).toBe(false);
    expect(isClaimSafe("MOCK")).toBe(false);
    expect(isClaimSafe("USER_SUPPLIED")).toBe(false);
    expect(isClaimSafe("REAL")).toBe(true);
  });

  it("every source class has a distinct visible label and description", () => {
    const labels = new Set(DATA_SOURCE_CLASSES.map((c) => PROVENANCE[c].label));
    expect(labels.size).toBe(DATA_SOURCE_CLASSES.length);
    for (const c of DATA_SOURCE_CLASSES)
      expect(PROVENANCE[c].description.length).toBeGreaterThan(20);
  });
});

describe("BR-006: trend evidence confidence", () => {
  it("rewards verified sources with measured movement", () => {
    const strong = evidenceConfidence({
      sourceClass: "REAL",
      verificationStatus: "VERIFIED",
      snapshotCount: 4,
      ageHours: 12,
    });
    const weak = evidenceConfidence({
      sourceClass: "SYNTHETIC",
      verificationStatus: "UNVERIFIED",
      snapshotCount: 1,
      ageHours: 300,
    });
    expect(strong).toBeGreaterThan(0.75);
    expect(weak).toBeLessThan(0.3);
    expect(confidenceBand(strong).label).toBe("High confidence");
    expect(confidenceBand(weak).label).toBe("Low confidence");
  });

  it("a single snapshot cannot reach high confidence", () => {
    const single = evidenceConfidence({
      sourceClass: "CURATED",
      verificationStatus: "CURATED",
      snapshotCount: 1,
      ageHours: 5,
    });
    expect(single).toBeLessThan(0.75);
  });

  it("stays within 0..1 for every input", () => {
    for (const cls of DATA_SOURCE_CLASSES) {
      const v = evidenceConfidence({
        sourceClass: cls,
        verificationStatus: "VERIFIED",
        snapshotCount: 10,
        ageHours: 0,
      });
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
