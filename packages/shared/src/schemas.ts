import { z } from "zod";
import {
  CONTENT_FORMATS,
  CONTENT_OBJECTIVES,
  ORG_ROLES,
  PLATFORMS,
  REJECTION_REASONS,
  TRACKING_LINK_KINDS,
} from "./enums";
import { INDUSTRIES } from "./constants";

export const idSchema = z.string().min(1).max(64);
export const emailSchema = z.email();

export const signupSchema = z.object({
  name: z.string().min(2).max(80),
  email: emailSchema,
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export const createOrganizationSchema = z.object({
  name: z.string().min(2).max(80),
  type: z.enum(["AGENCY", "BRAND"]).default("BRAND"),
  timezone: z.string().default("Asia/Kolkata"),
});

const industryKeys = INDUSTRIES.map((i) => i.key) as [string, ...string[]];

export const createBrandSchema = z.object({
  workspaceId: idSchema.optional(),
  name: z.string().min(2).max(80),
  industry: z.enum(industryKeys),
  website: z.url().optional().or(z.literal("")),
  instagramHandle: z.string().max(60).optional(),
  description: z.string().max(2000).optional(),
  city: z.string().max(80).optional(),
  primaryLanguage: z.string().default("en"),
});

export const brandBrainSchema = z.object({
  brandName: z.string().min(1).max(120),
  brandDescription: z.string().max(4000).default(""),
  industry: z.string().max(60).default("other"),
  subIndustry: z.string().max(80).default(""),
  products: z
    .array(
      z.object({
        name: z.string(),
        description: z.string().default(""),
        price: z.string().default(""),
      }),
    )
    .default([]),
  targetAudiences: z.array(z.string()).default([]),
  personas: z
    .array(z.object({ name: z.string(), description: z.string().default("") }))
    .default([]),
  location: z.string().max(120).default(""),
  serviceRegions: z.array(z.string()).default([]),
  priceRange: z.string().max(80).default(""),
  usps: z.array(z.string()).default([]),
  painPoints: z.array(z.string()).default([]),
  brandVoice: z.string().max(400).default(""),
  brandTone: z.array(z.string()).default([]),
  vocabulary: z.array(z.string()).default([]),
  bannedWords: z.array(z.string()).default([]),
  ctas: z.array(z.string()).default([]),
  languages: z.array(z.string()).default(["en"]),
  competitors: z.array(z.string()).default([]),
  visualStyle: z.string().max(600).default(""),
  contentObjectives: z.array(z.enum(CONTENT_OBJECTIVES)).default([]),
  conversionObjectives: z.array(z.string()).default([]),
  socialLinks: z.record(z.string(), z.string()).default({}),
  website: z.string().default(""),
  whatsappLink: z.string().default(""),
  brandSafetyRules: z.array(z.string()).default([]),
  colors: z.array(z.string()).default([]),
  fonts: z.array(z.string()).default([]),
});
export type BrandBrainInput = z.infer<typeof brandBrainSchema>;

export const decideOpportunitySchema = z.object({
  decision: z.enum(["APPROVE", "REJECT", "EDIT", "SAVE"]),
  rejectionReason: z.enum(REJECTION_REASONS).optional(),
  note: z.string().max(1000).optional(),
  edits: z
    .object({
      hook: z.string().max(400).optional(),
      concept: z.string().max(2000).optional(),
      format: z.enum(CONTENT_FORMATS).optional(),
      language: z.string().optional(),
      cta: z.string().max(200).optional(),
    })
    .optional(),
});

export const updateVersionSchema = z.object({
  hook: z.string().max(400).optional(),
  caption: z.string().max(4000).optional(),
  cta: z.string().max(200).optional(),
  hashtags: z.array(z.string().max(60)).max(30).optional(),
  script: z
    .array(
      z.object({
        index: z.number().int().min(0),
        durationSec: z.number().min(0.5).max(60),
        onScreenText: z.string().max(400),
        voiceover: z.string().max(800).default(""),
        visual: z.string().max(400).default(""),
      }),
    )
    .optional(),
  templateKey: z.string().max(60).optional(),
  note: z.string().max(400).optional(),
});

export const scheduleSchema = z.object({
  scheduledAt: z.iso.datetime(),
  timezone: z.string().default("Asia/Kolkata"),
  socialAccountIds: z.array(idSchema).min(1),
});

export const createLeadSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().max(30).optional(),
  email: emailSchema.optional(),
  source: z.string().max(60).default("MANUAL"),
  contentItemId: idSchema.optional(),
  trackingCode: z.string().max(32).optional(),
  visitorId: z.string().max(64).optional(),
  notes: z.string().max(2000).optional(),
});

export const leadStatusSchema = z.object({
  status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"]),
});

export const createConversionSchema = z.object({
  leadId: idSchema,
  type: z.string().max(60).default("PURCHASE"),
  value: z.number().min(0).optional(),
  occurredAt: z.iso.datetime().optional(),
});

export const createRevenueSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3).default("INR"),
  leadId: idSchema.optional(),
  conversionId: idSchema.optional(),
  contentItemId: idSchema.optional(),
  source: z.string().max(40).default("MANUAL"),
  occurredAt: z.iso.datetime().optional(),
  externalId: z.string().max(120).optional(),
  description: z.string().max(400).optional(),
});

export const createCompetitorSchema = z.object({
  name: z.string().min(1).max(120),
  platform: z.enum(PLATFORMS).default("INSTAGRAM"),
  handle: z.string().min(1).max(80),
  url: z.url().optional().or(z.literal("")),
});

export const submitTrendUrlSchema = z.object({
  url: z.url(),
  note: z.string().max(400).optional(),
});

export const inviteMemberSchema = z.object({
  email: emailSchema,
  role: z.enum(ORG_ROLES).default("EDITOR"),
});

export const createTrackingLinkSchema = z.object({
  kind: z.enum(TRACKING_LINK_KINDS),
  destinationUrl: z.string().max(1000),
  contentItemId: idSchema.optional(),
  label: z.string().max(120).optional(),
});

export const localizeSchema = z.object({
  language: z.string().min(2).max(12),
  region: z.string().max(60).optional(),
  audience: z.string().max(200).optional(),
});

export const revenueWebhookSchema = z.object({
  event: z.enum(["order.paid", "payment.captured", "lead.converted"]),
  amount: z.number().positive(),
  currency: z.string().default("INR"),
  externalId: z.string().min(1),
  trackingCode: z.string().optional(),
  leadEmail: z.string().optional(),
  leadPhone: z.string().optional(),
  occurredAt: z.iso.datetime().optional(),
});

export const leadWebhookSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().optional(),
  trackingCode: z.string().optional(),
  visitorId: z.string().optional(),
  source: z.string().default("WEBHOOK"),
  message: z.string().optional(),
});

export type ContentFormatValue = (typeof CONTENT_FORMATS)[number];

/** Generic offerings editor payload — a salon service, menu item, product or plan. */
export const offeringsSchema = z.object({
  offerings: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        description: z.string().max(500).optional(),
        category: z.string().max(60).optional(),
        priceMin: z.number().min(0).max(10_000_000).nullable().optional(),
        priceMax: z.number().min(0).max(10_000_000).nullable().optional(),
        durationMin: z.number().int().min(0).max(10_000).nullable().optional(),
        popular: z.boolean().optional(),
      }),
    )
    .max(100),
});
