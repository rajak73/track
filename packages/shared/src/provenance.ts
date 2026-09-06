/**
 * Data provenance model (BRD §12.1). Every externally-sourced or user-entered fact
 * carries a source class so the UI can never present synthetic or mock data as
 * observed real-world data (BR-004, BR-028, RULE-05).
 */
export const DATA_SOURCE_CLASSES = [
  "REAL",
  "CURATED",
  "USER_SUPPLIED",
  "SYNTHETIC",
  "MOCK",
] as const;
export type DataSourceClass = (typeof DATA_SOURCE_CLASSES)[number];

export const VERIFICATION_STATUSES = ["UNVERIFIED", "CURATED", "VERIFIED"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export interface ProvenanceDescriptor {
  label: string;
  /** One-line explanation shown in tooltips and detail panes. */
  description: string;
  /** Tailwind tone token used consistently across every surface. */
  tone: "real" | "curated" | "user" | "synthetic" | "mock";
  /** True when the value may be described to a customer as observed fact. */
  observedFact: boolean;
}

export const PROVENANCE: Record<DataSourceClass, ProvenanceDescriptor> = {
  REAL: {
    label: "Real",
    description: "Fetched from an authorized platform API, live webhook or verified payment event.",
    tone: "real",
    observedFact: true,
  },
  CURATED: {
    label: "Curated",
    description: "Human-verified entry or licensed dataset. Reviewed before it reached your feed.",
    tone: "curated",
    observedFact: true,
  },
  USER_SUPPLIED: {
    label: "You supplied",
    description: "Entered by your team. GrowthOS has not independently verified it.",
    tone: "user",
    observedFact: false,
  },
  SYNTHETIC: {
    label: "Simulated",
    description:
      "Generated for illustration. Not observed on any platform — never treat as a real metric.",
    tone: "synthetic",
    observedFact: false,
  },
  MOCK: {
    label: "Demo data",
    description: "Produced by a development/mock provider while credentials are not configured.",
    tone: "mock",
    observedFact: false,
  },
};

export function isObservedFact(cls: DataSourceClass): boolean {
  return PROVENANCE[cls].observedFact;
}

/** Source classes that may never be aggregated into a customer-facing performance claim. */
export function isClaimSafe(cls: DataSourceClass): boolean {
  return cls === "REAL" || cls === "CURATED";
}

/**
 * Evidence confidence for a trend (BR-006). Combines source class, verification status and
 * how much observed movement we actually have. Returned on a 0..1 scale.
 */
export function evidenceConfidence(input: {
  sourceClass: DataSourceClass;
  verificationStatus: VerificationStatus;
  snapshotCount: number;
  ageHours: number;
}): number {
  const base: Record<DataSourceClass, number> = {
    REAL: 0.75,
    CURATED: 0.6,
    USER_SUPPLIED: 0.4,
    SYNTHETIC: 0.2,
    MOCK: 0.2,
  };
  let score = base[input.sourceClass];
  if (input.verificationStatus === "VERIFIED") score += 0.15;
  else if (input.verificationStatus === "CURATED") score += 0.05;
  // Two or more snapshots means velocity is measured rather than assumed.
  if (input.snapshotCount >= 2) score += 0.1;
  if (input.snapshotCount >= 4) score += 0.05;
  // Very stale evidence is less trustworthy for a "what should I post today" decision.
  if (input.ageHours > 240) score -= 0.1;
  return Math.max(0.05, Math.min(1, Number(score.toFixed(2))));
}

export const CONFIDENCE_BANDS = [
  { min: 0.75, label: "High confidence", description: "Verified source with measured movement." },
  {
    min: 0.5,
    label: "Moderate confidence",
    description: "Curated source or limited observation history.",
  },
  {
    min: 0,
    label: "Low confidence",
    description: "Unverified or simulated evidence — treat as a hypothesis.",
  },
] as const;

export function confidenceBand(confidence: number) {
  return (
    CONFIDENCE_BANDS.find((b) => confidence >= b.min) ??
    CONFIDENCE_BANDS[CONFIDENCE_BANDS.length - 1]!
  );
}

/**
 * Marketing-claim safety (BRD §19, RULE-07).
 *
 * The AI must never invent social proof. Ratings, customer counts, superlatives and
 * outcome guarantees are only allowed when the business supplied them, and even then
 * they are labelled as supplied rather than verified.
 */
export const UNSAFE_CLAIM_PATTERNS: { pattern: RegExp; kind: string; why: string }[] = [
  {
    pattern: /\b\d[\d,]*\+?\s*(?:happy\s+)?(?:customers|clients|bookings|reviews)\b/i,
    kind: "CUSTOMER_COUNT",
    why: "Customer counts must come from the business, not the model.",
  },
  {
    pattern: /\b[0-5](?:\.\d)?\s*(?:star|stars|\/\s*5)\b/i,
    kind: "RATING",
    why: "Ratings must be supplied and verifiable.",
  },
  // Vertical-agnostic ranking claim: "#1 studio", "top-rated", "best biryani in Bengaluru".
  // The noun is deliberately not enumerated, so a new vertical inherits the rule for free.
  {
    pattern: /(?:\b(?:number\s*1|no\.?\s*1|top[- ]rated)|#\s*1)\b/i,
    kind: "SUPERLATIVE",
    why: "Ranking superlatives are advertising claims that need evidence.",
  },
  {
    pattern: /\b(?:best|finest|greatest|most\s+popular)\s+(?:\w+\s+){0,3}?(?:in|of)\s+\w+/i,
    kind: "SUPERLATIVE",
    why: "Ranking superlatives are advertising claims that need evidence.",
  },
  {
    pattern: /\b(?:guaranteed|guarantee|100%\s*results?|permanent\s+results?)\b/i,
    kind: "GUARANTEE",
    why: "Outcome guarantees are not permitted without substantiation.",
  },
  {
    pattern: /\b(?:award[- ]winning|certified\s+best|india's\s+(?:best|top))\b/i,
    kind: "AWARD",
    why: "Award claims need evidence.",
  },
  {
    pattern: /\b(?:cures?|treats?|permanently\s+removes?)\b/i,
    kind: "MEDICAL",
    why: "Medical or treatment claims are out of scope for organic marketing copy.",
  },
  // BR-006: GrowthOS measures velocity and freshness, never virality, so it may not assert it.
  {
    pattern: /\b(?:going\s+viral|viral|blowing\s+up|breaking\s+the\s+internet)\b/i,
    kind: "VIRALITY",
    why: "GrowthOS measures velocity and freshness, not virality — this cannot be substantiated.",
  },
];

export interface ClaimFinding {
  kind: string;
  matched: string;
  why: string;
  /** True when the business supplied this exact claim, which downgrades it to a label. */
  supplied: boolean;
}

/**
 * Extra claim rules contributed by a vertical pack (BRD §24). Platform-wide rules above
 * always apply; a vertical may only ADD restrictions, never remove them.
 */
export interface ClaimRuleExtension {
  key: string;
  pattern: string;
  flags: string;
  kind: string;
  why: string;
}

/**
 * Scans generated copy for unsafe claims. Anything the business supplied verbatim is
 * allowed but must render with a USER_SUPPLIED label; anything else must be removed.
 *
 * `extensions` carries vertical-specific rules (food health claims, treatment guarantees,
 * security certifications) so regulatory logic never lives in one vertical's code.
 */
export function findUnsafeClaims(
  text: string,
  suppliedClaims: string[] = [],
  extensions: ClaimRuleExtension[] = [],
): ClaimFinding[] {
  const supplied = suppliedClaims.map((c) => c.toLowerCase());
  const findings: ClaimFinding[] = [];
  const rules = [
    ...UNSAFE_CLAIM_PATTERNS,
    ...extensions.map((e) => ({
      pattern: new RegExp(e.pattern, e.flags),
      kind: e.kind,
      why: e.why,
    })),
  ];
  for (const { pattern, kind, why } of rules) {
    const m = text.match(pattern);
    if (!m) continue;
    const matched = m[0];
    findings.push({
      kind,
      matched,
      why,
      supplied: supplied.some((c) => c.includes(matched.toLowerCase())),
    });
  }
  return findings;
}

/** True when copy contains no unsupported claims. */
export function isCopyClaimSafe(
  text: string,
  suppliedClaims: string[] = [],
  extensions: ClaimRuleExtension[] = [],
): boolean {
  return findUnsafeClaims(text, suppliedClaims, extensions).every((f) => f.supplied);
}
