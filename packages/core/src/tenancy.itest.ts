import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import {
  authorizeBrand,
  authorizeOrg,
  inviteMember,
  listBrandsForUser,
  updateMemberRole,
} from "./tenancy";
import { signupWithPassword, authenticateWithPassword } from "./auth";
import { consumeCredits, getCreditBalance, grantCredits } from "./credits";
import { changePlanDirect } from "./billing";
import { listTrendsForBrand } from "./trends/service";

let f: Fixture;
beforeAll(async () => {
  f = await createFixture();
});

describe("tenant isolation & permissions", () => {
  it("members can read their brand; outsiders get NOT FOUND (no existence leak)", async () => {
    await expect(authorizeBrand(f.ownerId, f.brandId, "brand:read")).resolves.toMatchObject({
      role: "OWNER",
    });
    await expect(authorizeBrand(f.outsiderId, f.brandId, "brand:read")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(authorizeBrand(f.ownerId, f.otherBrandId, "brand:read")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
  it("roles map to central permissions", async () => {
    await expect(authorizeBrand(f.viewerId, f.brandId, "content:create")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(authorizeBrand(f.editorId, f.brandId, "content:create")).resolves.toBeTruthy();
    await expect(authorizeBrand(f.editorId, f.brandId, "brand:delete")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(authorizeOrg(f.viewerId, f.orgId, "org:billing")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
  it("brand listing is scoped per user", async () => {
    const mine = await listBrandsForUser(f.ownerId);
    expect(mine.map((b) => b.id)).toEqual([f.brandId]);
    const theirs = await listBrandsForUser(f.outsiderId);
    expect(theirs.map((b) => b.id)).toEqual([f.otherBrandId]);
  });
  it("trend listing never exposes another org's private trends", async () => {
    await prisma.trend.create({
      data: {
        organizationId: f.otherOrgId,
        sourceProvider: "USER_URL",
        sourcePlatform: "INSTAGRAM",
        sourceExternalId: "private-1",
        title: "Private trend",
        publishedAt: new Date(),
      },
    });
    const rows = await listTrendsForBrand(f.ownerId, f.brandId);
    expect(rows.find((t) => t.title === "Private trend")).toBeUndefined();
  });
  it("invites, role changes and last-owner protection", async () => {
    await expect(
      inviteMember({
        actorId: f.ownerId,
        organizationId: f.orgId,
        email: "new@test.in",
        role: "REVIEWER",
      }),
    ).rejects.toThrow(/Free plan allows/);
    await changePlanDirect(f.orgId, "BUSINESS");
    const r = await inviteMember({
      actorId: f.ownerId,
      organizationId: f.orgId,
      email: "new@test.in",
      role: "REVIEWER",
    });
    expect(r.joined).toBe(false);
    const signup = await signupWithPassword({
      name: "New",
      email: "new@test.in",
      password: "password123",
    });
    expect(signup.joinedOrganizations).toBe(1);
    const member = await prisma.organizationMember.findFirstOrThrow({
      where: { userId: signup.user.id },
    });
    expect(member.role).toBe("REVIEWER");
    const ownerMember = await prisma.organizationMember.findFirstOrThrow({
      where: { organizationId: f.orgId, userId: f.ownerId },
    });
    await expect(
      updateMemberRole({
        actorId: f.ownerId,
        organizationId: f.orgId,
        memberId: ownerMember.id,
        role: "ADMIN",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      updateMemberRole({
        actorId: f.editorId,
        organizationId: f.orgId,
        memberId: member.id,
        role: "ADMIN",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(authenticateWithPassword("new@test.in", "wrong")).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});

describe("credit ledger", () => {
  it("grants, consumes atomically, refuses overdraft and is idempotent on reference keys", async () => {
    const start = await getCreditBalance(f.orgId);
    expect(start).toBe(30); // FREE plan grant
    await grantCredits({
      organizationId: f.orgId,
      credits: 100,
      reason: "PURCHASE",
      description: "pack",
      referenceKey: "order:1",
    });
    await grantCredits({
      organizationId: f.orgId,
      credits: 100,
      reason: "PURCHASE",
      description: "pack",
      referenceKey: "order:1",
    }); // duplicate ignored
    expect(await getCreditBalance(f.orgId)).toBe(130);
    await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        consumeCredits({ organizationId: f.orgId, credits: 10, description: `c${i}` }),
      ),
    );
    expect(await getCreditBalance(f.orgId)).toBe(80);
    await expect(
      consumeCredits({ organizationId: f.orgId, credits: 500, description: "too much" }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_CREDITS" });
    expect(await getCreditBalance(f.orgId)).toBe(80);
    const entries = await prisma.creditLedgerEntry.findMany({
      where: { organizationId: f.orgId },
      orderBy: { createdAt: "asc" },
    });
    for (let i = 1; i < entries.length; i++)
      expect(entries[i]!.balanceAfter).toBe(entries[i - 1]!.balanceAfter + entries[i]!.delta);
  });
});
