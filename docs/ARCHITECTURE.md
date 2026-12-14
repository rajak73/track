# Architecture notes

## Request → job → data flow

```
Browser ──(fetch JSON)──▶ Next.js route handler (withAuth → zod → core service)
                               │
                               ├─ synchronous work (reads, small mutations)
                               └─ enqueueJob(type, payload)  ──▶ Job row (QUEUED)
                                                                   │
                                        JOB_DRIVER=bullmq ─────────┼──▶ Redis queue ──▶ apps/worker ──▶ handler
                                        JOB_DRIVER=inline ─────────┴──▶ setImmediate in web process ──▶ handler
                                                                   │
Browser ◀─(poll /api/jobs/:id)─────────────────────────────────────┘ Job row (SUCCESS | FAILED + result/error)
```

## Content lifecycle

```
Trend ──scoreTrendsForBrand──▶ TrendBrandScore ──generateOpportunities──▶ ContentOpportunity (PROPOSED)
   ▲                                                                              │ decide (APPROVE/REJECT+reason/EDIT/SAVE)
   │ ingestTrends (providers)                                                     ▼
   │                                                        SCRIPT_GENERATION ──▶ ContentItem (NEEDS_APPROVAL) + ContentVersion v1 (PREVIEW)
   │                                                                              │ edits / localize / regenerate → new versions
   │                                                                              ▼
   │                                                        VIDEO_RENDER ──▶ ContentVersion.stage = FINAL, MediaAssets (mp4/png) (APPROVED)
   │                                                                              │ scheduleContent → Publication[QUEUED] (idempotency key)
   │                                                                              ▼
   │                                                        PUBLISHING tick ──▶ UPLOADING → PROCESSING → PUBLISHED (retry w/ backoff, FAILED)
   │                                                                              │ syncPublicationMetrics → PostMetricSnapshot
   │                                                                              ▼
   └──────────── recommendation signals ◀── ContentPerformanceRecord ◀── syncPerformanceRecord (+ leads/conversions/revenue)
```

## Attribution

- Every content item has an `attributionCode`; tracking links derive their short code from it (`/r/<code>`, `<code>w` for WhatsApp).
- `/r/<code>` records a `ClickEvent` with a 180-day httpOnly `gos_vid` visitor cookie and redirects (UTM-tagged for web, `wa.me` for WhatsApp).
- `createLead` stitches touches from: visitor click history, explicit tracking code, explicit content id. First/last touch are denormalised on the lead; touches keep the full path.
- `recordConversion` / `recordRevenue` resolve the attributed content via the active model (default LAST_TOUCH); revenue is idempotent on `(brandId, source, externalId)`.
- Webhooks: `/api/webhooks/leads/:brandId`, `/api/webhooks/revenue/:brandId` (per-brand HMAC-SHA256 `X-Webhook-Signature` over `X-Webhook-Timestamp.body`, 5-minute replay window), `/api/webhooks/razorpay` (Razorpay signature), `/api/webhooks/whatsapp` (Meta signature + verify handshake).

## Scoring configuration

All weights and thresholds live in `packages/shared/src/scoring-config.ts`:

- `DEFAULT_TREND_WEIGHTS` — velocity 0.22, freshness 0.12, engagement 0.12, niche 0.18, regional 0.08, commercial 0.12, adaptability 0.08, brand safety 0.08, saturation penalty 0.25.
- `TREND_STATUS_THRESHOLDS` — HOT ≥ 80 velocity score (~25k views/hour), RISING ≥ 55 (~1k/hour), EMERGING ≤ 48h old, SATURATED ≥ 70 saturation, DECLINING < 50 velocity after 96h.
- `DEFAULT_RECOMMENDATION_WEIGHTS`, `MIN_SAMPLE_FOR_BRAND_SIGNAL = 3`, `OPPORTUNITY_LIMITS`, `CREATIVE_ROUTER_CONFIG`.

## Credits & cost

- Provider cost (USD) is estimated per call from `packages/ai/src/pricing.ts` (token prices for Anthropic/OpenAI, flat estimates for media).
- Customer credits = `ceil(costUsd × 20)` with per-format minimums (`CONTENT_FORMAT_META.baseCredits`); 1 credit ≈ ₹5 retail → healthy gross margin, visible in Admin as revenue vs AI cost.
- Consumption uses a Postgres advisory lock per organization so concurrent jobs cannot overdraw.

## Adding a language

1. Flip `enabled: true` in `packages/shared/src/languages.ts`.
2. Add `CTA_LOCAL` / dictionary entries in the mock LLM (optional, mock only).
3. Ensure the translation/TTS provider supports the code (Sarvam does for all listed languages).
4. Fonts: add a Noto font asset for the script if rendering non-Latin text on frames.

## Adding a provider

Implement the interface in `packages/ai/src/types.ts` (LLM/Image/Video/Speech/Translation) or `packages/integrations` (TrendSourceProvider, SocialPublisher, WhatsAppProvider, BillingProvider, BrandSourceAdapter, StorageDriver), then register it in the corresponding `create*`/`get*` factory. Mocks must implement the same interface with realistic state transitions.
