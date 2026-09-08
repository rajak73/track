import { prisma, type Platform } from "@growthos/db";
import { encryptSecret } from "@growthos/integrations";
import { ForbiddenError, PLANS } from "@growthos/shared";
import { authorizeBrand } from "./tenancy";

/** Connects an account. Without OAuth credentials this creates a MOCK-backed account that fully exercises publishing. */
export async function connectSocialAccount(
  userId: string,
  brandId: string,
  input: {
    platform: Platform;
    handle: string;
    providerKind?: "MOCK" | "META" | "GOOGLE";
    accessToken?: string;
    externalId?: string;
    followers?: number;
  },
) {
  const ctx = await authorizeBrand(userId, brandId, "integration:manage");
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: ctx.organizationId },
    include: { subscription: true },
  });
  const plan = PLANS[org.subscription?.plan ?? "FREE"];
  const count = await prisma.socialAccount.count({
    where: { brand: { organizationId: ctx.organizationId } },
  });
  if (count >= plan.maxSocialAccounts)
    throw new ForbiddenError(`${plan.name} plan allows ${plan.maxSocialAccounts} social accounts.`);
  const handle = input.handle.replace(/^@/, "");
  return prisma.socialAccount.upsert({
    where: { brandId_platform_handle: { brandId, platform: input.platform, handle } },
    update: {
      status: "CONNECTED",
      providerKind: input.providerKind ?? "MOCK",
      accessTokenEnc: input.accessToken ? encryptSecret(input.accessToken) : undefined,
      externalId: input.externalId,
      followers: input.followers,
    },
    create: {
      brandId,
      platform: input.platform,
      handle,
      displayName: handle,
      providerKind: input.providerKind ?? "MOCK",
      accessTokenEnc: input.accessToken ? encryptSecret(input.accessToken) : null,
      externalId: input.externalId ?? `mock_${input.platform.toLowerCase()}_${handle}`,
      // Zero, not an invented 1,200. A demo connection has never spoken to a platform, so it
      // knows nothing about her audience — and a follower count is exactly the kind of number
      // that gets screenshotted and believed.
      followers: input.followers ?? 0,
    },
  });
}

export async function disconnectSocialAccount(userId: string, brandId: string, accountId: string) {
  await authorizeBrand(userId, brandId, "integration:manage");
  await prisma.socialAccount.updateMany({
    where: { id: accountId, brandId },
    data: { status: "DISCONNECTED", accessTokenEnc: null },
  });
}

export async function listSocialAccounts(userId: string, brandId: string) {
  await authorizeBrand(userId, brandId, "brand:read");
  return prisma.socialAccount.findMany({
    where: { brandId },
    orderBy: { connectedAt: "asc" },
    select: {
      id: true,
      platform: true,
      handle: true,
      displayName: true,
      followers: true,
      status: true,
      providerKind: true,
      connectedAt: true,
      lastSyncAt: true,
      externalId: true,
    },
  });
}
