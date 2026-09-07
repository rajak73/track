import { prisma } from "@growthos/db";
import { AppError, ForbiddenError } from "@growthos/shared";
import { requireSuperAdmin } from "./admin";

/**
 * Real customer data gate (BRD §15).
 *
 * This is an OPERATIONAL SAFETY GATE, not legal approval. It exists so real salon and
 * customer personal data cannot start flowing into GrowthOS before a human has confirmed
 * the surrounding obligations are handled. Only a person can make that judgement.
 */

export const REAL_CUSTOMER_ACK_ITEMS = [
  {
    key: "privacyNotice",
    label: "A privacy notice exists and is reachable by customers",
    detail: "Salons and their customers must be able to read what GrowthOS does with their data.",
  },
  {
    key: "retentionPolicy",
    label: "A data retention period has been chosen",
    detail: "How long leads, media and analytics are kept, and what happens at the end.",
  },
  {
    key: "customerContract",
    label: "Salon contract / consent language reviewed",
    detail: "The pilot agreement covers processing lead and customer data.",
  },
  {
    key: "dataUsageRights",
    label: "Data usage rights determined",
    detail:
      "Whether pilot outcomes may be used for benchmarks or model improvement (OD-08 defaults to NO).",
  },
  {
    key: "supportContact",
    label: "A support contact is configured",
    detail: "Someone a salon or a data principal can actually reach.",
  },
] as const;

export type RealCustomerAckKey = (typeof REAL_CUSTOMER_ACK_ITEMS)[number]["key"];

export const REAL_CUSTOMER_FLAG = "real_customer_mode";

/**
 * Approval state of a legal artefact (BRD §37).
 *
 * An operator can move a document as far as APPROVED_BY_OPERATOR — meaning "I have read this
 * and believe it is ready for counsel". Only counsel may mark it APPROVED_BY_COUNSEL, and the
 * gate refuses to open until every required artefact reaches that state.
 */
export const LEGAL_APPROVAL_STATES = [
  "DRAFT",
  "UNDER_REVIEW",
  "APPROVED_BY_OPERATOR",
  "APPROVED_BY_COUNSEL",
] as const;
export type LegalApprovalState = (typeof LEGAL_APPROVAL_STATES)[number];

export const LEGAL_APPROVAL_LABELS: Record<LegalApprovalState, string> = {
  DRAFT: "Draft",
  UNDER_REVIEW: "With counsel",
  APPROVED_BY_OPERATOR: "Operator reviewed",
  APPROVED_BY_COUNSEL: "Approved by counsel",
};

/** Legal artefacts that must reach APPROVED_BY_COUNSEL before real customer data flows. */
export const LEGAL_ARTIFACTS = [
  { key: "privacyNotice", label: "Privacy notice", draft: "legal/DRAFT_PRIVACY_NOTICE.md" },
  { key: "cookieNotice", label: "Cookie / tracking notice", draft: "legal/DRAFT_COOKIE_NOTICE.md" },
  {
    key: "retentionPolicy",
    label: "Data retention policy",
    draft: "legal/DRAFT_DATA_RETENTION_POLICY.md",
  },
  {
    key: "requestProcess",
    label: "Data principal request process",
    draft: "legal/DRAFT_DATA_PRINCIPAL_REQUEST_PROCESS.md",
  },
  { key: "pilotAgreement", label: "Pilot agreement", draft: "legal/DRAFT_PILOT_AGREEMENT.md" },
  {
    key: "processingTerms",
    label: "Data processing terms",
    draft: "legal/DRAFT_DATA_PROCESSING_TERMS.md",
  },
] as const;

export type LegalArtifactKey = (typeof LEGAL_ARTIFACTS)[number]["key"];
export const LEGAL_FLAG = "legal_artifact_status";

export interface LegalArtifactStatus {
  key: string;
  label: string;
  draft: string;
  state: LegalApprovalState;
  updatedBy: string | null;
  updatedAt: Date | null;
  /** True only when counsel has signed off. Operator review is not sufficient. */
  approved: boolean;
}

export interface RealCustomerModeStatus {
  enabled: boolean;
  legalArtifacts: LegalArtifactStatus[];
  allLegalApproved: boolean;
  /** Environment default; the flag can only be turned on when this permits it. */
  envAllows: boolean;
  acknowledgements: {
    key: string;
    label: string;
    detail: string;
    acknowledged: boolean;
    acknowledgedBy?: string | null;
    acknowledgedAt?: Date | null;
  }[];
  allAcknowledged: boolean;
  note: string;
}

export function envAllowsRealCustomers(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.REAL_CUSTOMER_MODE ?? "false").toLowerCase() === "true";
}

export async function getLegalArtifactStatus(): Promise<LegalArtifactStatus[]> {
  const flag = await prisma.featureFlag.findUnique({ where: { key: LEGAL_FLAG } });
  const cfg = (flag?.config ?? {}) as Record<string, { state?: string; by?: string; at?: string }>;
  return LEGAL_ARTIFACTS.map((a) => {
    const entry = cfg[a.key];
    const state = (entry?.state as LegalApprovalState) ?? "DRAFT";
    return {
      key: a.key,
      label: a.label,
      draft: a.draft,
      state,
      updatedBy: entry?.by ?? null,
      updatedAt: entry?.at ? new Date(entry.at) : null,
      approved: state === "APPROVED_BY_COUNSEL",
    };
  });
}

/**
 * Advances a legal artefact's state. An operator may not set APPROVED_BY_COUNSEL — that
 * requires explicit counsel confirmation, which is a human decision recorded separately.
 */
export async function setLegalArtifactState(
  userId: string,
  key: LegalArtifactKey,
  state: LegalApprovalState,
  opts: { counselName?: string } = {},
) {
  await requireSuperAdmin(userId);
  if (state === "APPROVED_BY_COUNSEL" && !opts.counselName?.trim()) {
    throw new ForbiddenError(
      "Marking an artefact approved by counsel requires naming the reviewing counsel. An operator cannot self-approve legal review.",
    );
  }
  const flag = await prisma.featureFlag.findUnique({ where: { key: LEGAL_FLAG } });
  const cfg = { ...((flag?.config ?? {}) as Record<string, unknown>) };
  cfg[key] = { state, by: opts.counselName?.trim() || userId, at: new Date().toISOString() };
  await prisma.auditLog.create({
    data: {
      userId,
      action: "legal_artifact.state_changed",
      entity: "FeatureFlag",
      entityId: LEGAL_FLAG,
      metadata: { key, state, counsel: opts.counselName ?? null },
    },
  });
  return prisma.featureFlag.upsert({
    where: { key: LEGAL_FLAG },
    update: { config: cfg as object },
    create: {
      key: LEGAL_FLAG,
      enabled: false,
      description: "Legal artefact approval states (BRD §37)",
      config: cfg as object,
    },
  });
}

export async function getRealCustomerModeStatus(): Promise<RealCustomerModeStatus> {
  const flag = await prisma.featureFlag.findUnique({ where: { key: REAL_CUSTOMER_FLAG } });
  const legalArtifacts = await getLegalArtifactStatus();
  const allLegalApproved = legalArtifacts.every((a) => a.approved);
  const config = (flag?.config ?? {}) as Record<string, { by?: string; at?: string }>;
  const acknowledgements = REAL_CUSTOMER_ACK_ITEMS.map((i) => ({
    key: i.key,
    label: i.label,
    detail: i.detail,
    acknowledged: Boolean(config[i.key]),
    acknowledgedBy: config[i.key]?.by ?? null,
    acknowledgedAt: config[i.key]?.at ? new Date(config[i.key]!.at!) : null,
  }));
  const allAcknowledged = acknowledgements.every((a) => a.acknowledged);
  const envAllows = envAllowsRealCustomers();
  return {
    enabled: Boolean(flag?.enabled) && envAllows,
    envAllows,
    legalArtifacts,
    allLegalApproved,
    acknowledgements,
    allAcknowledged,
    note: "This gate is an operational safety check, not legal approval. A qualified review of DPDP obligations is still required — see docs/LEGAL_REVIEW_CHECKLIST.md.",
  };
}

export async function acknowledgeRealCustomerItem(userId: string, key: RealCustomerAckKey) {
  await requireSuperAdmin(userId);
  const flag = await prisma.featureFlag.findUnique({ where: { key: REAL_CUSTOMER_FLAG } });
  const config = { ...((flag?.config ?? {}) as Record<string, unknown>) };
  config[key] = { by: userId, at: new Date().toISOString() };
  return prisma.featureFlag.upsert({
    where: { key: REAL_CUSTOMER_FLAG },
    update: { config: config as object },
    create: {
      key: REAL_CUSTOMER_FLAG,
      enabled: false,
      description: "Real customer data gate (BRD §15)",
      config: config as object,
    },
  });
}

export async function setRealCustomerMode(userId: string, enabled: boolean) {
  await requireSuperAdmin(userId);
  const status = await getRealCustomerModeStatus();
  if (enabled) {
    if (!status.envAllows) {
      throw new ForbiddenError(
        "REAL_CUSTOMER_MODE is false in the environment. Set it to true on the deployment before enabling this.",
      );
    }
    if (!status.allAcknowledged) {
      const missing = status.acknowledgements.filter((a) => !a.acknowledged).map((a) => a.label);
      throw new ForbiddenError(`Acknowledge every item first. Outstanding: ${missing.join("; ")}`);
    }
    // Operator acknowledgement is NOT legal approval (BRD §37). Every artefact must be signed
    // off by counsel before real customer personal data may flow.
    if (!status.allLegalApproved) {
      const pending = status.legalArtifacts
        .filter((a) => !a.approved)
        .map((a) => `${a.label} (${a.state})`);
      throw new ForbiddenError(
        `Every legal artefact must be approved by counsel first. Pending: ${pending.join("; ")}`,
      );
    }
  }
  await prisma.auditLog.create({
    data: {
      userId,
      action: enabled ? "real_customer_mode.enabled" : "real_customer_mode.disabled",
      entity: "FeatureFlag",
      entityId: REAL_CUSTOMER_FLAG,
      metadata: {},
    },
  });
  return prisma.featureFlag.upsert({
    where: { key: REAL_CUSTOMER_FLAG },
    update: { enabled },
    create: { key: REAL_CUSTOMER_FLAG, enabled, description: "Real customer data gate (BRD §15)" },
  });
}

/**
 * Guards actions that would put real customer personal data into the system.
 * Demo and seeded organizations are exempt.
 */
export async function assertRealCustomerAllowed(
  organizationId: string,
  action: string,
): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { isDemo: true },
  });
  if (org?.isDemo) return;
  const status = await getRealCustomerModeStatus();
  if (status.enabled) return;
  throw new AppError(
    `Real customer onboarding is not enabled yet, so ${action} is blocked for this business. ` +
      `The demo workspace is unaffected. An operator must complete the privacy and pilot ` +
      `approvals in Admin before real customer details can be stored.`,
    {
      status: 403,
      code: "REAL_CUSTOMER_MODE_OFF",
      details: {
        missing: status.acknowledgements.filter((a) => !a.acknowledged).map((a) => a.key),
        envAllows: status.envAllows,
      },
    },
  );
}

/** Mock providers must never silently serve a real customer workspace (BRD §36). */
export async function assertProviderRealityConsistent(
  organizationId: string,
  providerMode: "mock" | "partial" | "live",
): Promise<void> {
  const status = await getRealCustomerModeStatus();
  if (!status.enabled) return;
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { isDemo: true },
  });
  if (org?.isDemo) return;
  if (providerMode === "mock") {
    throw new AppError(
      "Real customer mode is on but every AI provider is a mock. Configure real provider credentials or turn real customer mode off.",
      { status: 409, code: "MOCK_PROVIDER_IN_REAL_MODE" },
    );
  }
}
