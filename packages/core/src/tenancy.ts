import { prisma, type OrgRole, type Prisma } from "@growthos/db";
import {
  can,
  ForbiddenError,
  NotFoundError,
  slugify,
  type Permission,
  PLANS,
} from "@growthos/shared";

export interface OrgContext {
  organizationId: string;
  role: OrgRole;
  isSuperAdmin: boolean;
}

export interface BrandContext extends OrgContext {
  brandId: string;
  brand: Prisma.BrandGetPayload<{ include: { brain: true } }>;
}

async function isSuperAdmin(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { isSuperAdmin: true } });
  return Boolean(u?.isSuperAdmin);
}

/** Resolve the caller's role in an organization; super admins get OWNER-equivalent access. */
export async function getOrgContext(
  userId: string,
  organizationId: string,
): Promise<OrgContext | null> {
  const m = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
  if (m) return { organizationId, role: m.role, isSuperAdmin: false };
  if (await isSuperAdmin(userId)) return { organizationId, role: "OWNER", isSuperAdmin: true };
  return null;
}

export async function authorizeOrg(
  userId: string,
  organizationId: string,
  permission: Permission,
): Promise<OrgContext> {
  const ctx = await getOrgContext(userId, organizationId);
  if (!ctx) throw new NotFoundError("Organization not found");
  if (!can(ctx.role, permission)) throw new ForbiddenError(`Missing permission ${permission}`);
  return ctx;
}

/** Central brand-level authorization. Never trust a client-supplied brandId without this. */
export async function authorizeBrand(
  userId: string,
  brandId: string,
  permission: Permission,
): Promise<BrandContext> {
  const brand = await prisma.brand.findUnique({ where: { id: brandId }, include: { brain: true } });
  if (!brand) throw new NotFoundError("Brand not found");
  const ctx = await getOrgContext(userId, brand.organizationId);
  if (!ctx) throw new NotFoundError("Brand not found"); // don't leak existence across tenants
  if (!can(ctx.role, permission)) throw new ForbiddenError(`Missing permission ${permission}`);
  return { ...ctx, brandId, brand };
}

export async function listUserOrganizations(userId: string) {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId },
    include: {
      organization: {
        include: { subscription: true, _count: { select: { brands: true, members: true } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  return memberships.map((m) => ({ role: m.role, ...m.organization }));
}

export async function listBrandsForUser(userId: string, organizationId?: string) {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId, ...(organizationId ? { organizationId } : {}) },
    select: { organizationId: true },
  });
  const orgIds = memberships.map((m) => m.organizationId);
  if (!orgIds.length && (await isSuperAdmin(userId)))
    return prisma.brand.findMany({
      where: organizationId ? { organizationId } : {},
      include: {
        brain: { select: { completeness: true } },
        workspace: true,
        _count: { select: { contentItems: true, leads: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  return prisma.brand.findMany({
    where: { organizationId: { in: orgIds } },
    include: {
      brain: { select: { completeness: true } },
      workspace: true,
      _count: { select: { contentItems: true, leads: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

async function uniqueOrgSlug(base: string): Promise<string> {
  let slug = slugify(base) || "org";
  let i = 1;
  while (await prisma.organization.findUnique({ where: { slug } }))
    slug = `${slugify(base)}-${++i}`;
  return slug;
}

export async function createOrganization(input: {
  userId: string;
  name: string;
  type?: "AGENCY" | "BRAND";
  timezone?: string;
  isDemo?: boolean;
}) {
  const slug = await uniqueOrgSlug(input.name);
  const plan = PLANS.FREE;
  return prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: input.name,
        slug,
        type: input.type ?? "BRAND",
        timezone: input.timezone ?? "Asia/Kolkata",
        isDemo: input.isDemo ?? false,
      },
    });
    await tx.organizationMember.create({
      data: { organizationId: org.id, userId: input.userId, role: "OWNER" },
    });
    const ws = await tx.workspace.create({
      data: {
        organizationId: org.id,
        name: input.type === "AGENCY" ? "Clients" : "Main",
        slug: "main",
        timezone: input.timezone ?? "Asia/Kolkata",
      },
    });
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    await tx.subscription.create({
      data: {
        organizationId: org.id,
        plan: "FREE",
        status: "ACTIVE",
        provider: "MOCK",
        currentPeriodEnd: periodEnd,
        creditsPerPeriod: plan.creditsPerMonth,
        premiumSecondsPerPeriod: plan.premiumSecondsPerMonth,
      },
    });
    await tx.creditLedgerEntry.create({
      data: {
        organizationId: org.id,
        delta: plan.creditsPerMonth,
        balanceAfter: plan.creditsPerMonth,
        reason: "PLAN_GRANT",
        description: `${plan.name} plan monthly credits`,
        referenceKey: `grant:${org.id}:initial`,
      },
    });
    return { org, workspace: ws };
  });
}

export async function addMember(input: { organizationId: string; userId: string; role: OrgRole }) {
  return prisma.organizationMember.upsert({
    where: {
      organizationId_userId: { organizationId: input.organizationId, userId: input.userId },
    },
    update: { role: input.role },
    create: input,
  });
}

export async function updateMemberRole(input: {
  actorId: string;
  organizationId: string;
  memberId: string;
  role: OrgRole;
}) {
  await authorizeOrg(input.actorId, input.organizationId, "members:manage");
  const member = await prisma.organizationMember.findUnique({ where: { id: input.memberId } });
  if (!member || member.organizationId !== input.organizationId)
    throw new NotFoundError("Member not found");
  if (member.role === "OWNER" && input.role !== "OWNER") {
    const owners = await prisma.organizationMember.count({
      where: { organizationId: input.organizationId, role: "OWNER" },
    });
    if (owners <= 1) throw new ForbiddenError("Organization must keep at least one owner");
  }
  return prisma.organizationMember.update({
    where: { id: input.memberId },
    data: { role: input.role },
  });
}

export async function removeMember(input: {
  actorId: string;
  organizationId: string;
  memberId: string;
}) {
  await authorizeOrg(input.actorId, input.organizationId, "members:manage");
  const member = await prisma.organizationMember.findUnique({ where: { id: input.memberId } });
  if (!member || member.organizationId !== input.organizationId)
    throw new NotFoundError("Member not found");
  if (member.role === "OWNER")
    throw new ForbiddenError("Transfer ownership before removing an owner");
  await prisma.organizationMember.delete({ where: { id: input.memberId } });
}

export async function inviteMember(input: {
  actorId: string;
  organizationId: string;
  email: string;
  role: OrgRole;
}) {
  await authorizeOrg(input.actorId, input.organizationId, "members:manage");
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: input.organizationId },
    include: { subscription: true, _count: { select: { members: true } } },
  });
  const plan = PLANS[org.subscription?.plan ?? "FREE"];
  if (org._count.members >= plan.maxMembers)
    throw new ForbiddenError(
      `${plan.name} plan allows ${plan.maxMembers} member(s). Upgrade to invite more.`,
    );
  const existing = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
  if (existing) {
    await addMember({
      organizationId: input.organizationId,
      userId: existing.id,
      role: input.role,
    });
    return { joined: true as const, invitation: null };
  }
  const token = crypto.randomUUID();
  const invitation = await prisma.invitation.create({
    data: {
      organizationId: input.organizationId,
      email: input.email.toLowerCase(),
      role: input.role,
      token,
      expiresAt: new Date(Date.now() + 7 * 864e5),
    },
  });
  return { joined: false as const, invitation };
}

/** Called after signup/login to attach pending invitations for the email. */
export async function acceptPendingInvitations(userId: string, email: string) {
  const invites = await prisma.invitation.findMany({
    where: { email: email.toLowerCase(), acceptedAt: null, expiresAt: { gt: new Date() } },
  });
  for (const inv of invites) {
    await addMember({ organizationId: inv.organizationId, userId, role: inv.role });
    await prisma.invitation.update({ where: { id: inv.id }, data: { acceptedAt: new Date() } });
  }
  return invites.length;
}
