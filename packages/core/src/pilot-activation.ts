import { prisma } from "@growthos/db";
import { verticalRegistry } from "@growthos/shared";
import { getBusinessProfile, profileReadiness } from "./business-profile";
import { getRealCustomerModeStatus } from "./real-customer-mode";
import { getProviderHealth } from "./provider-health";

/**
 * One deterministic answer to "can this salon be switched on for a real customer?" (§40).
 *
 * Before this existed, activation was a judgement call made from four screens, and the parts
 * that matter most are the easiest to assume: whether counsel has actually approved, whether the
 * tracked destination has ever been clicked, whether she has ever exported anything.
 *
 * Every item is derived from stored state — nothing here is a checkbox an operator can tick to
 * make a red light green. Where an item cannot be proven from data (a human has to try logging
 * in as her), it is marked `manual` and reported as unproven rather than assumed.
 */
export type ActivationSeverity = "BLOCKER" | "WARNING";

export interface ActivationItem {
  key: string;
  label: string;
  /** Whether the evidence exists. */
  done: boolean;
  severity: ActivationSeverity;
  /** True when only a human can establish this; never auto-passes. */
  manual: boolean;
  detail: string;
}

export interface ActivationReadiness {
  brandId: string;
  brandName: string;
  /** No blocker outstanding. Warnings may remain. */
  ready: boolean;
  blockers: ActivationItem[];
  warnings: ActivationItem[];
  items: ActivationItem[];
}

export async function getPilotActivationReadiness(brandId: string): Promise<ActivationReadiness> {
  const brand = await prisma.brand.findUniqueOrThrow({
    where: { id: brandId },
    include: { brain: true, organization: true },
  });
  const profile = await getBusinessProfile(brandId);
  const readiness = profileReadiness(profile);
  const vertical = verticalRegistry.get(brand.vertical);

  const [
    legal,
    offeringCount,
    assetCount,
    trackingLinks,
    clicks,
    exports,
    published,
    members,
    resetTokens,
  ] = await Promise.all([
    getRealCustomerModeStatus(),
    prisma.offering.count({ where: { brandId, active: true } }),
    prisma.mediaAsset.count({ where: { brandId, source: { in: ["UPLOAD", "SEED"] } } }),
    prisma.trackingLink.count({ where: { contentItem: { brandId } } }),
    prisma.clickEvent.count({ where: { trackingLink: { contentItem: { brandId } } } }),
    prisma.publication.count({ where: { contentItem: { brandId }, publishMode: "EXPORT" } }),
    prisma.publication.count({ where: { contentItem: { brandId }, status: "PUBLISHED" } }),
    prisma.organizationMember.count({ where: { organizationId: brand.organizationId } }),
    prisma.passwordResetToken.count({
      where: { user: { memberships: { some: { organizationId: brand.organizationId } } } },
    }),
  ]);

  const destinationField = vertical.onboardingFields.find(
    (f) => f.required && (f.type === "phone" || f.type === "url"),
  );
  const verticalFields = (brand.brain?.verticalFields ?? {}) as Record<string, string>;
  const destination = destinationField ? verticalFields[destinationField.key] : undefined;

  const providers = getProviderHealth();
  const degradedCritical = providers.filter((p) => p.key === "storage" && p.state !== "LIVE");

  const items: ActivationItem[] = [
    {
      key: "legal",
      label: "Counsel has approved every legal artefact",
      done: legal.allLegalApproved,
      severity: "BLOCKER",
      manual: false,
      detail: legal.allLegalApproved
        ? "All artefacts approved by a named counsel."
        : `${legal.legalArtifacts.filter((a) => a.state !== "APPROVED_BY_COUNSEL").length} artefact(s) lack named-counsel approval. APPROVED_BY_OPERATOR is not counsel approval and does not satisfy this.`,
    },
    {
      key: "real_customer_mode",
      label: "Real-customer mode is on for this deployment",
      done: legal.enabled,
      severity: "BLOCKER",
      manual: false,
      detail: legal.enabled
        ? "Enabled."
        : "Off. Leads, conversions, payments and both public webhooks refuse real data until it is on.",
    },
    {
      key: "not_demo",
      label: "This is not a demo organization",
      done: !brand.organization.isDemo,
      severity: "BLOCKER",
      manual: false,
      detail: brand.organization.isDemo
        ? "This brand belongs to the demo organization; a real customer must not share it."
        : "Own organization.",
    },
    {
      key: "profile",
      label: "Business profile is complete",
      done: readiness.ready,
      severity: "BLOCKER",
      manual: false,
      detail: readiness.ready
        ? "Offerings, tracked destination and key assets are all in place."
        : `Missing: ${readiness.missing.join(", ")}`,
    },
    {
      key: "offerings",
      label: `At least one ${vertical.offeringLabel.singular.toLowerCase()} with a price`,
      done: offeringCount > 0,
      severity: "BLOCKER",
      manual: false,
      detail: `${offeringCount} active.`,
    },
    {
      key: "destination",
      label: "Tracked destination is configured",
      done: profile.canAttribute && Boolean(destination?.trim()),
      severity: "BLOCKER",
      manual: false,
      detail: destination?.trim()
        ? `${destinationField?.label} is set — this is where every tracked customer lands.`
        : `${destinationField?.label ?? "A destination"} is missing; nothing can be attributed without it.`,
    },
    {
      key: "destination_tested",
      label: "A tracked link has actually been clicked",
      done: clicks > 0,
      severity: "BLOCKER",
      manual: false,
      detail:
        clicks > 0
          ? `${clicks} click(s) recorded across ${trackingLinks} link(s).`
          : "No click has ever been recorded. Open one yourself before a customer does.",
    },
    {
      key: "assets",
      label: "Enough of her own photos or video to build from",
      done: assetCount >= 3,
      severity: "WARNING",
      manual: false,
      detail: `${assetCount} asset(s). Below three, reels lean on templates and look generic.`,
    },
    {
      key: "export_path",
      label: "The export-first path has been used at least once",
      done: exports > 0 || published > 0,
      severity: "WARNING",
      manual: false,
      detail:
        exports + published > 0
          ? `${exports} export(s), ${published} marked published.`
          : "Nothing has been exported or marked published yet. Walk it once before she does.",
    },
    {
      key: "storage",
      label: "Media survives a restart",
      done: degradedCritical.length === 0,
      severity: "WARNING",
      manual: false,
      detail:
        degradedCritical.length === 0
          ? "Object storage is live."
          : "Storage is on local disk: rendered media will not survive a redeploy.",
    },
    {
      key: "login_tested",
      label: "Her login has been tested",
      // Never derived. An account existing is not evidence that anyone signed into it.
      done: false,
      severity: "BLOCKER",
      manual: true,
      detail: `${members} member account(s) exist. Log in as the owner once, from a phone — nothing in the database can prove somebody did.`,
    },
    {
      key: "password_reset_tested",
      label: "Password reset has been tested end to end",
      done: false,
      severity: "WARNING",
      manual: true,
      detail:
        resetTokens > 0
          ? `${resetTokens} reset(s) have been requested for this account, but only a human can confirm the link arrived and worked.`
          : "Never exercised for this account. Without an email provider she cannot recover it herself.",
    },
  ];

  const blockers = items.filter((i) => i.severity === "BLOCKER" && !i.done);
  const warnings = items.filter((i) => i.severity === "WARNING" && !i.done);
  return {
    brandId,
    brandName: brand.name,
    ready: blockers.length === 0,
    blockers,
    warnings,
    items,
  };
}
