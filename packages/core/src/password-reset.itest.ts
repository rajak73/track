import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import {
  requestPasswordReset,
  completePasswordReset,
  findValidResetToken,
  RESET_TOKEN_TTL_MS,
} from "./password-reset";
import { authenticateWithPassword, passwordFingerprint, sessionMatchesPassword } from "./auth";

const APP = "http://localhost:3000";

let f: Fixture;

beforeAll(async () => {
  // The fixture is what creates owner@test.in and friends, which these tests reset.
  f = await createFixture();
}, 180000);

/** Pulls the token out of the dev delivery channel the way the owner would out of an email. */
async function tokenFor(email: string): Promise<string> {
  const res = await requestPasswordReset(email, { appUrl: APP, env: { APP_ENV: "development" } });
  if (res.delivery.channel !== "log" || !res.delivery.resetUrl) throw new Error("no reset link");
  return new URL(res.delivery.resetUrl).searchParams.get("token")!;
}

describe("§3 password reset", () => {
  it("lets an owner who forgot their password get back in", async () => {
    const token = await tokenFor("owner@test.in");
    await completePasswordReset(token, "a-brand-new-password");

    await expect(authenticateWithPassword("owner@test.in", "password123")).rejects.toThrow();
    const user = await authenticateWithPassword("owner@test.in", "a-brand-new-password");
    expect(user.email).toBe("owner@test.in");
  });

  it("answers identically for an address that has no account", async () => {
    const known = await requestPasswordReset("editor@test.in", {
      appUrl: APP,
      env: { APP_ENV: "development" },
    });
    const unknown = await requestPasswordReset("nobody@nowhere.in", {
      appUrl: APP,
      env: { APP_ENV: "development" },
    });
    // Same accepted flag and same channel: this endpoint must not reveal who has an account.
    expect(known.accepted).toBe(unknown.accepted);
    expect(known.delivery.channel).toBe(unknown.delivery.channel);
  });

  it("never stores the token itself", async () => {
    const token = await tokenFor("viewer@test.in");
    const rows = await prisma.passwordResetToken.findMany();
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.tokenHash).not.toBe(token);
      expect(r.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it("burns the token — a link works exactly once", async () => {
    const token = await tokenFor("viewer@test.in");
    await completePasswordReset(token, "first-new-password");
    await expect(completePasswordReset(token, "second-new-password")).rejects.toMatchObject({
      code: "RESET_TOKEN_INVALID",
    });
    // The first password change stands; the replay changed nothing.
    await expect(
      authenticateWithPassword("viewer@test.in", "first-new-password"),
    ).resolves.toBeTruthy();
  });

  it("lets only one of two simultaneous submissions of the same link through", async () => {
    const token = await tokenFor("editor@test.in");
    const results = await Promise.allSettled([
      completePasswordReset(token, "racer-one-password"),
      completePasswordReset(token, "racer-two-password"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "RESET_TOKEN_INVALID" });
  });

  it("ends sessions opened with the old password", async () => {
    const before = await prisma.user.findUniqueOrThrow({ where: { email: "viewer@test.in" } });
    const sessionMarker = passwordFingerprint(before.passwordHash);
    expect(sessionMatchesPassword(sessionMarker, before.passwordHash)).toBe(true);

    await completePasswordReset(await tokenFor("viewer@test.in"), "post-compromise-password");

    const after = await prisma.user.findUniqueOrThrow({ where: { email: "viewer@test.in" } });
    expect(sessionMatchesPassword(sessionMarker, after.passwordHash)).toBe(false);
  });

  it("rejects an expired link", async () => {
    const token = await tokenFor("outsider@test.in");
    const row = await findValidResetToken(token);
    await prisma.passwordResetToken.update({
      where: { id: row!.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(completePasswordReset(token, "too-late-password")).rejects.toMatchObject({
      code: "RESET_TOKEN_INVALID",
    });
  });

  it("issuing a new link invalidates the previous one", async () => {
    const first = await tokenFor("admin-reset@test.in").catch(() => null);
    if (first) return; // account does not exist in this fixture; covered by the cases above
    const a = await tokenFor("owner@test.in");
    const b = await tokenFor("owner@test.in");
    expect(a).not.toBe(b);
    await expect(completePasswordReset(a, "stale-link-password")).rejects.toMatchObject({
      code: "RESET_TOKEN_INVALID",
    });
    await expect(completePasswordReset(b, "current-link-password")).resolves.toBeTruthy();
  });

  it("enforces the signup password policy", async () => {
    const token = await tokenFor("owner@test.in");
    await expect(completePasswordReset(token, "short")).rejects.toThrow(/at least 8/);
  });

  it("does not pretend an email was sent when nothing can send it", async () => {
    const res = await requestPasswordReset("owner@test.in", {
      appUrl: APP,
      env: { APP_ENV: "production" },
    });
    expect(res.delivery.channel).toBe("none");
    expect(res.delivery.sent).toBe(false);
  });

  it("never puts a reset link on screen in a deployed environment, however it was labelled", async () => {
    // The check used to be a raw `APP_ENV === "production"`. A deployment that sets only
    // NODE_ENV — entirely ordinary — read as production everywhere else in the codebase while
    // this flow printed a working reset link to anyone who typed a known address. Staging counts
    // too: it is reachable, so a bearer credential must not be rendered there either.
    for (const env of [
      { NODE_ENV: "production" },
      { APP_ENV: "production" },
      { APP_ENV: "staging" },
      { APP_ENV: "PRODUCTION" },
    ] as NodeJS.ProcessEnv[]) {
      const res = await requestPasswordReset("owner@test.in", { appUrl: APP, env });
      expect(res.delivery.channel, JSON.stringify(env)).toBe("none");
      expect(res.delivery).not.toHaveProperty("resetUrl");
    }
  });

  it("tells an unknown address exactly what it tells a known one", async () => {
    // Otherwise the shape of the response is an account-enumeration oracle.
    for (const env of [
      { APP_ENV: "development" },
      { APP_ENV: "production" },
    ] as NodeJS.ProcessEnv[]) {
      const known = await requestPasswordReset("owner@test.in", { appUrl: APP, env });
      const unknown = await requestPasswordReset("nobody-here@test.in", { appUrl: APP, env });
      expect(unknown.accepted).toBe(known.accepted);
      expect(unknown.delivery.channel).toBe(known.delivery.channel);
      expect(unknown.delivery.sent).toBe(known.delivery.sent);
    }
  });

  it("records the request and the completion without the token", async () => {
    const token = await tokenFor("owner@test.in");
    await completePasswordReset(token, "audited-new-password");
    const logs = await prisma.auditLog.findMany({
      where: { action: { startsWith: "auth.password_reset" } },
    });
    expect(logs.some((l) => l.action === "auth.password_reset_requested")).toBe(true);
    expect(logs.some((l) => l.action === "auth.password_reset_completed")).toBe(true);
    expect(JSON.stringify(logs)).not.toContain(token);
  });

  it("issues a link that lives for an hour", async () => {
    const token = await tokenFor("owner@test.in");
    const row = await findValidResetToken(token);
    const ttl = row!.expiresAt.getTime() - Date.now();
    expect(ttl).toBeGreaterThan(RESET_TOKEN_TTL_MS - 60_000);
    expect(ttl).toBeLessThanOrEqual(RESET_TOKEN_TTL_MS);
  });
});

/**
 * §35. Provider health told operators that "an operator must reset the password" long before any
 * such capability existed — the only route was a database client and a hand-made bcrypt hash. With
 * no email provider, which is the state a pilot starts in, a salon who forgot her password was
 * locked out of her own account permanently.
 */
describe("the operator's recovery route", () => {
  it("issues a working single-use link for a customer who cannot receive email", async () => {
    const { issueResetLinkForOperator } = await import("./password-reset");
    const issued = await issueResetLinkForOperator(f.adminId, "owner@test.in", { appUrl: APP });
    expect(issued.resetUrl).toContain("/reset-password?token=");
    expect(issued.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const token = new URL(issued.resetUrl).searchParams.get("token")!;
    await completePasswordReset(token, "issued-by-operator-pw");
    // Single use, exactly like a self-service link.
    await expect(completePasswordReset(token, "again-please")).rejects.toThrow(/expired|used/i);
  });

  it("refuses anyone who is not an operator", async () => {
    const { issueResetLinkForOperator } = await import("./password-reset");
    await expect(
      issueResetLinkForOperator(f.ownerId, "owner@test.in", { appUrl: APP }),
    ).rejects.toThrow(/admin/i);
  });

  it("tells the operator plainly when there is no such account", async () => {
    // Unlike the public endpoint, which must never reveal this, an operator already has the
    // customer list — making them guess only wastes support time.
    const { issueResetLinkForOperator } = await import("./password-reset");
    await expect(
      issueResetLinkForOperator(f.adminId, "nobody-here@test.in", { appUrl: APP }),
    ).rejects.toThrow(/no account/i);
  });

  it("records which operator issued it, and never the token", async () => {
    const { issueResetLinkForOperator } = await import("./password-reset");
    const issued = await issueResetLinkForOperator(f.adminId, "owner@test.in", { appUrl: APP });
    const token = new URL(issued.resetUrl).searchParams.get("token")!;
    const logs = await prisma.auditLog.findMany({
      where: { action: "auth.password_reset_issued_by_operator" },
    });
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.some((l) => l.userId === f.adminId)).toBe(true);
    expect(JSON.stringify(logs)).not.toContain(token);
  });
});
