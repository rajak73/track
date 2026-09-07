import { mediaUrl } from "./media-url";
import { prisma } from "@growthos/db";
import { NotFoundError, ValidationError } from "@growthos/shared";
import { authorizeBrand } from "./tenancy";

/**
 * Before/after asset rights (BRD §18).
 *
 * Salon before/after media routinely contains identifiable customers. Such media must not
 * silently become reusable marketing content — the business has to confirm it explicitly.
 */
export interface AssetRightsInput {
  containsIdentifiablePerson?: boolean;
  customerConsentConfirmed?: boolean;
  commercialUseConfirmed?: boolean;
  aiEditAllowed?: boolean;
  consentNote?: string;
}

export async function setAssetRights(
  userId: string,
  brandId: string,
  assetId: string,
  input: AssetRightsInput,
) {
  await authorizeBrand(userId, brandId, "brand:update");
  const asset = await prisma.mediaAsset.findFirst({ where: { id: assetId, brandId } });
  if (!asset) throw new NotFoundError("Asset not found");
  const containsPerson = input.containsIdentifiablePerson ?? asset.containsIdentifiablePerson;
  const consent = input.customerConsentConfirmed ?? asset.customerConsentConfirmed;
  if (containsPerson && input.commercialUseConfirmed && !consent) {
    throw new ValidationError(
      "Confirm customer consent before allowing commercial use of media showing an identifiable person.",
    );
  }
  const consentChanged =
    input.customerConsentConfirmed !== undefined &&
    input.customerConsentConfirmed !== asset.customerConsentConfirmed;
  return prisma.mediaAsset.update({
    where: { id: assetId },
    data: {
      ...input,
      ...(consentChanged
        ? { consentRecordedAt: input.customerConsentConfirmed ? new Date() : null }
        : {}),
      uploadedById: asset.uploadedById ?? userId,
    },
  });
}

/**
 * Assets the creative router may use as marketing media. Media with an identifiable
 * person is excluded unless the business confirmed consent AND commercial use.
 */
export async function usableAssets(brandId: string) {
  return prisma.mediaAsset.findMany({
    where: {
      brandId,
      source: { in: ["UPLOAD", "SEED"] },
      OR: [
        { containsIdentifiablePerson: false },
        {
          containsIdentifiablePerson: true,
          customerConsentConfirmed: true,
          commercialUseConfirmed: true,
        },
      ],
    },
  });
}

export interface AssetRightsSummary {
  total: number;
  usable: number;
  blockedForConsent: number;
  identifiable: number;
  aiEditAllowed: number;
  /** Assets that need a decision before the next Reel can use them. */
  needsReview: { id: string; label: string | null; url: string; reason: string }[];
}

export async function getAssetRightsSummary(
  userId: string,
  brandId: string,
): Promise<AssetRightsSummary> {
  await authorizeBrand(userId, brandId, "brand:read");
  const assets = await prisma.mediaAsset.findMany({
    where: { brandId, source: { in: ["UPLOAD", "SEED"] } },
  });
  const blocked = assets.filter(
    (a) =>
      a.containsIdentifiablePerson && !(a.customerConsentConfirmed && a.commercialUseConfirmed),
  );
  return {
    total: assets.length,
    usable: assets.length - blocked.length,
    blockedForConsent: blocked.length,
    identifiable: assets.filter((a) => a.containsIdentifiablePerson).length,
    aiEditAllowed: assets.filter((a) => a.aiEditAllowed).length,
    needsReview: blocked.map((a) => ({
      id: a.id,
      label: a.label,
      url: mediaUrl(a),
      reason: !a.customerConsentConfirmed
        ? "Customer consent not confirmed"
        : "Commercial use not confirmed",
    })),
  };
}
