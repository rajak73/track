import { D2C, FITNESS, LOCAL_SERVICE, OTHER, RESTAURANT, SAAS, SALON } from "./packs";
import type {
  AssetType,
  BusinessVertical,
  ConversionType,
  CtaType,
  VerticalDefinition,
} from "./types";

/**
 * The single authoritative vertical registry (BRD §25).
 *
 * Core services resolve labels, defaults and policies from here. There is no other place
 * where vertical vocabulary is defined, and no core service branches on a vertical name.
 */
const DEFINITIONS: Record<BusinessVertical, VerticalDefinition> = {
  SALON,
  RESTAURANT,
  FITNESS,
  D2C,
  SAAS,
  LOCAL_SERVICE,
  OTHER,
};

export const verticalRegistry = {
  /** Every registered vertical. */
  all(): VerticalDefinition[] {
    return Object.values(DEFINITIONS);
  },

  /** Resolve a vertical, falling back to OTHER so no core path can crash on an unknown key. */
  get(key: string | null | undefined): VerticalDefinition {
    if (!key) return OTHER;
    return DEFINITIONS[key.toUpperCase() as BusinessVertical] ?? OTHER;
  },

  has(key: string): boolean {
    return key.toUpperCase() in DEFINITIONS;
  },

  /** Verticals a customer may currently select in onboarding, most ready first. */
  selectable(): VerticalDefinition[] {
    const order = { PILOT_READY: 0, BETA: 1, ARCHITECTURE_READY: 2, COMING_SOON: 3 };
    return Object.values(DEFINITIONS)
      .filter((v) => v.key !== "OTHER")
      .sort((a, b) => order[a.status] - order[b.status])
      .concat(OTHER);
  },

  /** Maps a legacy `Brand.industry` value onto a vertical. Used for backfill and defaults. */
  fromIndustry(industry: string | null | undefined): VerticalDefinition {
    if (!industry) return OTHER;
    const key = industry.toLowerCase();
    return Object.values(DEFINITIONS).find((v) => v.industryKeys.includes(key)) ?? OTHER;
  },

  /** Default conversion type for a vertical. */
  defaultConversionType(key: string | null | undefined): ConversionType {
    return verticalRegistry.get(key).conversionTypes[0] ?? "ENQUIRY";
  },

  /** Default CTA for a vertical. */
  defaultCta(key: string | null | undefined): CtaType {
    return verticalRegistry.get(key).ctas[0] ?? "LEARN_MORE";
  },

  /** Human label for a conversion type within a vertical. */
  conversionLabel(key: string | null | undefined, type: string): string {
    const v = verticalRegistry.get(key);
    return v.conversionLabels[type as ConversionType] ?? titleCase(type);
  },

  /** Asset types this vertical benefits most from, used by onboarding and the creative router. */
  keyAssets(key: string | null | undefined): AssetType[] {
    return verticalRegistry.get(key).keyAssetTypes;
  },

  /** Creative patterns whose required assets the brand actually has. */
  availablePatterns(key: string | null | undefined, available: AssetType[]) {
    const v = verticalRegistry.get(key);
    return v.creativePatterns.filter(
      (p) => p.requiresAssets.length === 0 || p.requiresAssets.some((a) => available.includes(a)),
    );
  },
};

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export { DEFINITIONS as VERTICAL_DEFINITIONS };
