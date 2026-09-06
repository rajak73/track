import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@growthos/db";
import { createFixture, type Fixture } from "./test-helpers";
import {
  exportOrganizationData,
  anonymizeLead,
  deleteLeadCompletely,
  revokeSocialAccount,
} from "./data-rights";
import { createLead, recordConversion, recordRevenue } from "./attribution";

let f: Fixture;

beforeAll(async () => {
  f = await createFixture();
}, 120000);

async function seedLead(name: string) {
  const { lead } = await createLead(f.brandId, {
    name,
    phone: `9876${Math.floor(Math.random() * 1_000_000)}`,
    source: "MANUAL",
  });
  const conversion = await recordConversion(f.brandId, {
    leadId: lead.id,
    type: "BOOKING",
    value: 2500,
  });
  await recordRevenue(f.brandId, {
    leadId: lead.id,
    conversionId: conversion.id,
    amount: 2500,
    paymentMethod: "UPI",
    source: "MANUAL",
  });
  return lead;
}

describe("§47 organization data export", () => {
  it("exports the business data an admin would expect", async () => {
    await seedLead("Export Test Customer");
    const dump = await exportOrganizationData(f.ownerId, f.orgId);
    expect(dump.counts.brands).toBeGreaterThan(0);
    expect(dump.counts.leads).toBeGreaterThan(0);
    expect(dump.counts.revenueEvents).toBeGreaterThan(0);
    expect(dump.organization.id).toBe(f.orgId);
  });

  it("never includes provider tokens or another tenant's data", async () => {
    const dump = await exportOrganizationData(f.ownerId, f.orgId);
    const json = JSON.stringify(dump);
    expect(json).not.toContain("accessTokenEnc");
    expect(json).not.toContain(f.otherOrgId);
    expect(json).not.toContain(f.otherBrandId);
    expect(dump.excluded.join(" ")).toMatch(/token/i);
  });

  it("refuses a viewer and refuses another tenant entirely", async () => {
    await expect(exportOrganizationData(f.viewerId, f.orgId)).rejects.toThrow(/owner or admin/i);
    await expect(exportOrganizationData(f.outsiderId, f.orgId)).rejects.toThrow();
  });

  it("records the export in the audit log", async () => {
    const before = await prisma.auditLog.count({ where: { action: "DATA_EXPORT" } });
    await exportOrganizationData(f.ownerId, f.orgId);
    expect(await prisma.auditLog.count({ where: { action: "DATA_EXPORT" } })).toBe(before + 1);
  });
});

describe("§46 erasure", () => {
  it("anonymization removes the person but keeps the money", async () => {
    const lead = await seedLead("Anjali Erasure");
    const result = await anonymizeLead(f.ownerId, f.brandId, lead.id, "Customer asked by phone");
    expect(result.mode).toBe("ANONYMIZED");
    expect(result.revenueEventsKept).toBe(1);

    const after = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(after.name).toBe("Removed on request");
    expect(after.phone).toBeNull();
    expect(after.email).toBeNull();

    // The commercial record is intact.
    expect(await prisma.revenueEvent.count({ where: { leadId: lead.id } })).toBe(1);
    expect(await prisma.conversion.count({ where: { leadId: lead.id } })).toBe(1);
  });

  it("requires a recorded reason", async () => {
    const lead = await seedLead("No Reason");
    await expect(anonymizeLead(f.ownerId, f.brandId, lead.id, "  ")).rejects.toThrow(/reason/);
  });

  it("hard deletion refuses until the revenue change is acknowledged", async () => {
    const lead = await seedLead("Hard Delete");
    await expect(
      deleteLeadCompletely(f.ownerId, f.brandId, lead.id, {
        reason: "Lawful erasure request",
        acknowledgeRevenueChange: false,
      }),
    ).rejects.toThrow(/changes historical totals/);
  });

  it("hard deletion removes the lead and everything attached", async () => {
    const lead = await seedLead("Hard Delete Two");
    const result = await deleteLeadCompletely(f.ownerId, f.brandId, lead.id, {
      reason: "Lawful erasure request",
      acknowledgeRevenueChange: true,
    });
    expect(result.mode).toBe("DELETED");
    expect(await prisma.lead.findUnique({ where: { id: lead.id } })).toBeNull();
    expect(await prisma.conversion.count({ where: { leadId: lead.id } })).toBe(0);
    expect(await prisma.revenueEvent.count({ where: { leadId: lead.id } })).toBe(0);
  });

  it("cannot erase a lead belonging to another tenant", async () => {
    const lead = await seedLead("Cross Tenant");
    await expect(anonymizeLead(f.outsiderId, f.brandId, lead.id, "attempt")).rejects.toThrow();
  });

  it("revoking an integration destroys its stored tokens", async () => {
    const revoked = await revokeSocialAccount(f.ownerId, f.brandId, f.igAccountId);
    expect(revoked.id).toBe(f.igAccountId);
    const account = await prisma.socialAccount.findUniqueOrThrow({ where: { id: f.igAccountId } });
    expect(account.accessTokenEnc).toBeNull();
    expect(account.refreshTokenEnc).toBeNull();
    expect(account.status).toBe("DISCONNECTED");
  });
});
