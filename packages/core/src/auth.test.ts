import { describe, expect, it } from "vitest";
import { passwordFingerprint, sessionMatchesPassword } from "./auth";

describe("session password marker", () => {
  it("is stable for one hash and changes when the hash changes", () => {
    expect(passwordFingerprint("$2a$10$abc")).toBe(passwordFingerprint("$2a$10$abc"));
    expect(passwordFingerprint("$2a$10$abc")).not.toBe(passwordFingerprint("$2a$10$xyz"));
  });

  it("does not reveal the hash it was made from", () => {
    expect(passwordFingerprint("$2a$10$abc")).not.toContain("abc");
    expect(passwordFingerprint("$2a$10$abc")).toMatch(/^[a-f0-9]{24}$/);
  });

  it("rejects a session after a password change, and one with no marker", () => {
    const marker = passwordFingerprint("old-hash");
    expect(sessionMatchesPassword(marker, "old-hash")).toBe(true);
    expect(sessionMatchesPassword(marker, "new-hash")).toBe(false);
    expect(sessionMatchesPassword(undefined, "old-hash")).toBe(false);
  });

  it("keeps password-less (Google only) accounts signed in", () => {
    expect(sessionMatchesPassword(passwordFingerprint(null), null)).toBe(true);
  });
});
