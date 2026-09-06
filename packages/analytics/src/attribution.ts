import type { AttributionModel } from "@growthos/shared";

export interface TouchLike {
  contentItemId: string | null;
  occurredAt: Date;
  weight?: number;
}

/** Pure attribution: which content gets credit for a lead/conversion under a model. */
export function attributeContent(touches: TouchLike[], model: AttributionModel): string | null {
  const valid = touches
    .filter((t) => t.contentItemId)
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  if (valid.length === 0) return null;
  return model === "FIRST_TOUCH" ? valid[0]!.contentItemId : valid[valid.length - 1]!.contentItemId;
}

/** Future multi-touch: linear split. Returns weight per content id summing to 1. */
export function linearAttribution(touches: TouchLike[]): Record<string, number> {
  const valid = touches.filter((t) => t.contentItemId);
  const out: Record<string, number> = {};
  if (!valid.length) return out;
  const share = 1 / valid.length;
  for (const t of valid) out[t.contentItemId!] = (out[t.contentItemId!] ?? 0) + share;
  return out;
}

export interface RoiInput {
  revenue: number;
  generationCostInr: number;
  leads: number;
  conversions: number;
  published: number;
  approved: number;
  created: number;
}

export interface RoiOutput {
  roi: number | null; // (revenue - cost) / cost
  revenuePerPublished: number;
  leadsPerPublished: number;
  leadConversionRate: number;
  approvalRate: number;
  approvedToPublishedRate: number;
  costPerLead: number | null;
}

export function computeRoi(i: RoiInput): RoiOutput {
  const div = (a: number, b: number) => (b === 0 ? 0 : a / b);
  return {
    roi: i.generationCostInr > 0 ? (i.revenue - i.generationCostInr) / i.generationCostInr : null,
    revenuePerPublished: div(i.revenue, i.published),
    leadsPerPublished: div(i.leads, i.published),
    leadConversionRate: div(i.conversions, i.leads),
    approvalRate: div(i.approved, i.created),
    approvedToPublishedRate: div(i.published, i.approved),
    costPerLead: i.leads > 0 ? i.generationCostInr / i.leads : null,
  };
}
