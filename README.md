# GrowthOS — India Social Growth OS

> Tell a business what it should post today, generate that content, publish it, and show which content actually generated customers and revenue.

GrowthOS is a production-quality V1 of an India-first social growth platform for agencies, D2C brands, salons, restaurants, fitness studios and startups. It implements the full loop:

**Discover → Understand → Recommend → Approve → Generate → Localize → Publish → Track → Attribute → Learn**

It boots in a first-class **demo/mock mode** with zero external API keys: seeded Indian trends, four fictional brands, generated content, real FFmpeg-rendered reels, mock publishing with state transitions, leads, conversions, revenue and a performance dataset that already feeds the recommender.

---

> **Pilot status:** the product is being narrowed to a salon-first pilot per the GrowthOS BRD v1.0.
> See [docs/SALON_PILOT.md](docs/SALON_PILOT.md) for requirement traceability, the hybrid
> 30-second Reel economics, the provenance model and the honest list of external blockers.

## Contents

- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Database](#database)
- [Worker & jobs](#worker--jobs)
- [Demo mode](#demo-mode)
- [Running tests](#running-tests)
- [Build](#build)
- [External integrations (real + mock)](#external-integrations)
- [Product surface](#product-surface)
- [Security](#security)
- [Known limitations & external blockers](#known-limitations--external-blockers)

---

## Architecture

Modular monolith + worker. Every package is TypeScript source consumed directly by the Next.js app (via `transpilePackages`) and the worker (via `tsx`).

```
apps/
  web/            Next.js 15 (App Router) — UI, API route handlers, webhooks, tracking redirects
  worker/         Job runner (BullMQ on Redis, or in-process inline scheduler)
packages/
  shared/         Enums, plans, permissions (single source of truth), scoring config, zod schemas
  db/             Prisma schema + client + migrations + test DB helpers
  ai/             LLM/Image/Video/Speech/Translation provider interfaces, adapters, mocks, ModelRouter, pricing
  integrations/   Storage (local/S3), trend sources, social publishers, WhatsApp, billing, brand-source adapters, crypto
  rendering/      Creative templates, sharp frame composition, FFmpeg reel rendering
  analytics/      Pure attribution/ROI math, explainable recommendation scoring, insight derivation
  core/           Domain services: tenancy, brand brain, trend engine, opportunities, creative router,
                  generation pipeline, localization, content/versions, publishing, attribution,
                  performance dataset, billing, WhatsApp digest, analytics, admin, demo seed
  jobs/           Job service (persisted Job rows), inline + BullMQ drivers, handlers, schedules
e2e/              Playwright E2E tests + page crawler
docs/             ARCHITECTURE.md (deeper design notes)
```

Key design decisions:

| Concern | Decision |
|---|---|
| Tenancy | `User → Organization → Workspace → Brand → SocialAccount`. Every service call is authorized via `authorizeBrand(userId, brandId, permission)` / `authorizeOrg`. Cross-tenant IDs return **404** (no existence leak). Roles → permissions live in `packages/shared/src/permissions.ts`. |
| Trend scoring | Deterministic, configurable weights (`packages/shared/src/scoring-config.ts`). Velocity from snapshots, freshness half-life, engagement, niche/regional relevance, commercial intent, adaptability, brand safety, minus saturation. Status: EMERGING / RISING / HOT / SATURATED / DECLINING. Brand fit is computed separately per brand with human-readable reasons. |
| Recommendation loop | `packages/analytics/src/recommendation.ts` — explainable V1 ranking combining trend score, brand fit, historical approval, format/language/conversion performance and industry cohort priors (used and *disclosed* when a brand has < 3 samples). |
| Creative router | `packages/core/src/creative-router.ts` walks a cheapest→expensive ladder (text → image → meme → carousel → slideshow → template reel → product reel → voiceover reel → AI UGC → generative video). Existing brand assets and deterministic rendering always win; generative video needs objective + confidence + plan cap; AI UGC needs a consented identity. |
| Two-stage generation | Approve → cheap preview (script, caption, storyboard, low-res frames, ~1 credit). Approve preview → final render (1080×1920 MP4 via FFmpeg, or 1080px images) charging format credits. Nothing expensive runs before the second approval. |
| AI model router | `packages/ai/src/router.ts` — task→tier map (cheap: Haiku 4.5 / medium: Sonnet 5 / premium: Opus 5; OpenAI equivalents), schema-validated JSON with repair retry, and a `Generation` row per call (provider, model, tokens, latency, cost USD, credits, status, retries). |
| Localization | A pipeline, not translation: concept → audience → region → language → cultural adaptation → vocabulary → ₹ currency → local CTA → tone. Produces a linked `ContentVersion` with `culturalNotes`. V1 languages: English, Hindi, Hinglish; 8 more Indic languages registered behind a flag. |
| Publishing | `Publication` per (content, account, version) with a unique idempotency key. State machine QUEUED → UPLOADING → PROCESSING → PUBLISHED / RETRYING / FAILED / CANCELLED with backoff. Publishers are idempotent on the key so retries never double-publish. |
| Attribution | Tracking links (`/r/<code>`) with visitor cookies, UTMs, WhatsApp click links, lead/revenue webhooks. `Lead → AttributionTouch → Conversion → RevenueEvent`. First-touch & last-touch implemented; linear multi-touch helper ready. Revenue events are idempotent on `(brand, source, externalId)`. |
| Performance dataset | `ContentPerformanceRecord` — one denormalised row per publication with the full lineage (trend, hook, hookType, format, template, model, publish hour, platform, metrics, leads, conversions, revenue, credits, approval/rejection). This is the proprietary moat and feeds the recommender + insights. |
| Jobs | Every job is a `Job` row (type, payload, status, attempts, error, timings) regardless of driver. BullMQ+Redis in production; inline driver (in-process, with retries) for dev/tests. Visible in Admin. |
| Credits | Append-only `CreditLedgerEntry` with running balance, advisory-locked consumption, idempotent grants via `referenceKey`. Plans are never "unlimited" for generative video. |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for data-model details and flows.

## Tech stack

Next.js 15.5 (App Router, React 19) · TypeScript 5.9 · Tailwind CSS 4 + hand-rolled shadcn-style components on Radix · Prisma 6 + PostgreSQL 16 (pgvector enabled) · BullMQ 5 + Redis (optional) · Auth.js v5 (credentials + Google) · Zod 4 · sharp + FFmpeg (`ffmpeg-static`) · Recharts · Vitest 3 · Playwright.

## Quick start

Prerequisites: Node ≥ 20.9, pnpm 9, PostgreSQL ≥ 14 (with `vector` and `pgcrypto` extensions available — standard on Homebrew/Postgres.app/most managed Postgres), Redis (optional).

```bash
cp .env.example .env            # edit DATABASE_URL (and AUTH_SECRET) at minimum
pnpm install                    # also downloads ffmpeg-static
pnpm db:migrate                 # creates the DB schema (prisma migrate dev)
pnpm db:seed                    # demo agency, brands, trends, content, leads, revenue (~60–90s, renders real MP4s)
pnpm dev                        # web on http://localhost:3000 + worker
```

Log in with **Explore the demo agency** on `/login` (or `demo@growthos.in` / `demo1234`).

The demo account is a **customer** account. The operator console at `/admin` needs
`operator@growthos.in` (same password): a customer login must never reach other pilots' revenue,
our cost of goods, or what each customer pays.

`pnpm run setup` runs install → generate → migrate → seed in one go. Write `run`: plain `pnpm setup`
and `pnpm run doctor` are pnpm's own commands and never reach these scripts.

> The Prisma CLI reads `.env` from `packages/db/.env`, and Next.js from `apps/web/.env`. `pnpm run setup`
> (or `pnpm env:link` on its own) links both to the root `.env`, creating that from `.env.example` first
> if it is missing.

## Environment variables

All variables are documented in [`.env.example`](.env.example). The app boots with only `DATABASE_URL` and `AUTH_SECRET`; everything else has a mock fallback.

| Group | Variables | When unset |
|---|---|---|
| Core | `DATABASE_URL`, `TEST_DATABASE_URL`, `APP_URL`, `DEMO_MODE`, `LOG_LEVEL` | — |
| Jobs | `REDIS_URL`, `JOB_DRIVER` (`bullmq` \| `inline`) | inline in-process driver |
| Auth | `AUTH_SECRET`, `AUTH_GOOGLE_ID/SECRET`, `TOKEN_ENCRYPTION_KEY` | Google login hidden; tokens encrypted with a key derived from `AUTH_SECRET` |
| AI | `AI_PROVIDER` (`auto`\|`mock`\|`anthropic`\|`openai`), `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `SARVAM_API_KEY`, `FAL_KEY` | deterministic mock providers |
| Rendering | `FFMPEG_PATH` | `ffmpeg-static` binary |
| Storage | `STORAGE_DRIVER` (`local`\|`s3`), `STORAGE_LOCAL_DIR`, `S3_*` | local `./storage`, served via `/media/*` |
| Social | `META_APP_ID/SECRET`, `YOUTUBE_CLIENT_ID/SECRET`, `YOUTUBE_API_KEY` | mock publishers; YouTube trend provider off |
| WhatsApp | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | mock WhatsApp provider (messages stored, "simulate reply" UI) |
| Billing | `RAZORPAY_KEY_ID/SECRET`, `RAZORPAY_WEBHOOK_SECRET` | mock checkout page in development/test; in staging/production paid checkout is refused (503) and the mock checkout is disabled |
| Webhooks | `WEBHOOK_SHARED_SECRET`, `WEBHOOK_ALLOW_LEGACY_SIGNATURE` | inbound lead/revenue webhooks reject everything. Each brand signs with its own secret derived from this one (see [Inbound webhooks](#inbound-webhooks)) |
| Network | `TRUSTED_PROXY_COUNT` | `1`: the client IP used for rate limits is the last `X-Forwarded-For` entry, written by the one proxy in front of the app |
| Demo | `DEMO_EMAIL`, `DEMO_PASSWORD` | `demo@growthos.in` / `demo1234` |

## Database

- Schema: [`packages/db/prisma/schema.prisma`](packages/db/prisma/schema.prisma) (47 tables).
- `pnpm db:migrate` — create/apply migrations in development (`prisma migrate dev`).
- `pnpm db:deploy` — apply migrations in production (`prisma migrate deploy`).
- `pnpm db:reset` — drop & recreate the **local** DB (Prisma asks for confirmation).
- `pnpm db:studio` — Prisma Studio.

Integration tests use `TEST_DATABASE_URL` (created and migrated automatically by the Vitest global setup).

## Worker & jobs

```bash
pnpm dev:worker       # tsx watch apps/worker/src/main.ts
```

- With `REDIS_URL` + `JOB_DRIVER=bullmq`: BullMQ worker with repeatable schedules — publish-due (1 min), analytics sync (15 min), trend ingestion (6 h), performance dataset (1 h).
- Without Redis: the worker runs the same schedules in-process; the web app runs enqueued jobs inline (`setImmediate`) so the UI still works without a worker.
- Job types: `BRAND_EXTRACTION, TREND_INGESTION, TREND_SCORING, CONTENT_RECOMMENDATION, COMPETITOR_ANALYSIS, SCRIPT_GENERATION, IMAGE_GENERATION, VIDEO_GENERATION, VIDEO_RENDER, LOCALIZATION, PUBLISHING, ANALYTICS_SYNC, LEAD_ATTRIBUTION, REPORT_GENERATION, WHATSAPP_DIGEST, PERFORMANCE_DATASET_SYNC`.
- All jobs, attempts and errors are visible in **Admin → Jobs** (retry / cancel).

## Demo mode

`DEMO_MODE=true` (default) enables the demo login button and the seed creates:

- Agency **Bharat Growth Collective** (AGENCY plan) with owner (`demo@growthos.in`, super-admin), editor (`editor@growthos.in`), reviewer (`reviewer@growthos.in`) — all password `demo1234`.
- Four fictional brands: **Aura Botanicals** (beauty, Mumbai), **Glow & Grace Salon** (Hyderabad), **Spice Route Kitchen** (Bengaluru), **BoltCharge** (D2C electronics, Bengaluru) — each with a full Brand Brain, logo + product images, mock Instagram/YouTube accounts, competitors, identity-consent records.
- A second isolated tenant (**Sunita's Salon**, `owner@salonowner.in`) to demonstrate tenant isolation.
- 24 seeded Indian trends (fictional creators) with snapshots, scores and per-brand fit.
- 35 opportunities with approvals, reasoned rejections, saves and proposals for Blitz.
- Content with previews, final MP4/PNG renders, Hinglish localization, scheduled and published items, mock metrics.
- Tracking links, clicks, 27 leads with attribution touches, conversions, revenue events (manual/Razorpay/webhook), performance records and derived insights.
- A WhatsApp digest + inbound approval, feature flags, credit ledger and a paid order.

Re-running `pnpm db:seed` wipes and recreates only the demo organizations.

## Salon pilot operations

The pilot surfaces live under `/admin/pilot` (super-admin only):

- **Operator cockpit** — one row per pilot salon: onboarding readiness, content approved/published,
  tracked clicks, leads, paid bookings, attributed revenue, premium seconds, rupee COGS and a
  health verdict with the reason.
- **Pilot KPIs** — every BRD §14 metric computed from stored rows. Metrics whose measurement
  window has not closed show a blank with "not measurable yet", never a fabricated zero.
- **Real customer data gate** (`/admin/real-customer-mode`) — blocks real customer personal data
  for non-demo organizations until an operator completes the data-handling acknowledgements.
  This is an operational safety gate, not legal approval.

```bash
pnpm pilot:simulate   # end-to-end salon scenario: trend → Reel → export → click → booking → ₹ revenue
```

Operator documentation:

| Document | Purpose |
|---|---|
| `docs/SALON_PILOT_RUNBOOK.md` | Day-by-day runbook for the person running the pilot |
| `docs/PILOT_INTERVIEW.md` | Customer interview script for day 30–45 |
| `docs/PILOT_ACCEPTANCE_MATRIX.md` | AC-01 – AC-15 with evidence and blockers |
| `docs/REALITY_MATRIX.md` | What is real, mocked, curated or blocked |
| `docs/LIVE_PROVIDER_ACTIVATION.md` | Exact steps to turn each provider live |
| `docs/FOUNDER_ACTIONS_REQUIRED.md` | Only what a human must do |
| `docs/DATA_PROCESSING_INVENTORY.md` | What data is stored, why, and its gaps |
| `docs/LEGAL_REVIEW_CHECKLIST.md` | What still needs qualified legal review |
| `docs/OPEN_DECISIONS.md` | OD-01 – OD-10 and how to change each |

## Product documentation

| Document | What it covers |
|---|---|
| [docs/UX_AUDIT.md](docs/UX_AUDIT.md) | 21-surface audit judged as a non-technical owner: 53 P0, 166 P1, 85 P2 |
| [docs/UX_ACCEPTANCE.md](docs/UX_ACCEPTANCE.md) | Ten pilot acceptance statements, answered honestly |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Tokens, primitives, the truth-telling components, known gaps |
| [docs/FRONTEND_ARCHITECTURE.md](docs/FRONTEND_ARCHITECTURE.md) | App Router layout, boundaries, build hazards |
| [docs/REALITY_MATRIX.md](docs/REALITY_MATRIX.md) | What is real, curated, simulated or mocked today |

## Verification

Two commands, split by what they need:

```bash
pnpm verify        # doctor + format + lint + typecheck + unit + integration + build
pnpm verify:full   # everything in verify, then the production-like E2E sequence
```

`pnpm verify` needs only Postgres. `pnpm verify:full` additionally boots a production build and
runs Playwright, the realistic-pilot classifier, and a scratch-directory check
(`scripts/verify-e2e.sh`). Jobs run inline during E2E, so no separate worker process is needed.

Run `pnpm run doctor` on its own any time the environment feels wrong — it reports free disk,
Postgres and Redis reachability, Node/pnpm versions, ffmpeg, stale scratch directories, and the
real state of every provider. It exits non-zero on a blocking problem, which is why `verify`
runs it first: a full disk otherwise surfaces much later as a confusing build error.

### Running tests

```bash
pnpm test:unit          # 250+ unit tests: scoring, attribution, ROI, credits math, permissions, router, rendering, temp-dir safety, mocks
pnpm test:integration   # 210+ integration tests against Postgres: tenancy, credits, trends, opportunities, generation, provider degradation, publishing, attribution, billing, WhatsApp, jobs
pnpm test:e2e           # 32 Playwright tests: starts a production server on :3100 (see e2e/tests)
pnpm test:all           # unit then integration, as two separate processes
pnpm typecheck && pnpm lint && pnpm format:check   # typecheck covers every package and app
```

**Unit and integration run as separate processes on purpose.** A single combined `vitest run`
loads both projects' module graphs at once and is reliably OOM-killed (exit 137) on an 8 GB
machine. `pnpm test:all` therefore chains two runs so memory is released in between, and the
unit project caps itself at half the available cores (`VITEST_MAX_WORKERS` overrides this on a
roomier CI box). Integration tests always run single-fork because they share one Postgres
database.

E2E needs `pnpm build` first (it uses `next start`) and a seeded DB. Set `E2E_BASE_URL` to test
an already running server. For an authenticated console/network/mobile-overflow sweep of a
running build: `BASE=http://localhost:3000 node e2e/crawl.mjs`.

## Build

```bash
pnpm build         # prisma generate + next build (standalone output)
pnpm start         # next start on :3000
pnpm clean:cache   # drop .next/cache (regrows past 1 GB; safe to delete any time)
pnpm clean:temp    # remove stale GrowthOS scratch directories from the OS temp dir
```

### Disk

A clean build plus an E2E run wants roughly 8 GB free. The two artefacts that grow without
bound are `apps/web/.next/cache` (Next's incremental compiler cache, regularly over 1 GB) and
GrowthOS scratch directories in `$TMPDIR`. Both are regeneratable and both have a cleanup
command above; `pnpm run doctor` warns before either becomes a problem.

Tests clean up their own scratch directories on success, failure, exception and Ctrl-C. Only a
`SIGKILL` (an OOM kill, say) can leave one behind, which is what `pnpm clean:temp` sweeps.
Cleanup is guarded so it can only ever delete a directory named `growthos-<kind>-<id>` sitting
directly in the OS temp root — see `packages/shared/src/temp-dirs.ts`.

## External integrations

Every integration has a **real adapter** and a **mock adapter** behind the same interface; the registry picks the real one only when credentials exist.

| Capability | Real adapter | Mock adapter |
|---|---|---|
| LLM | Anthropic (`claude-haiku-4-5` / `claude-sonnet-5` / `claude-opus-5` by tier), OpenAI | `MockLLMProvider` — deterministic, brand-aware JSON per task, seeded by input |
| Image / video | fal.ai (Flux, MiniMax) | Branded gradient PNGs; video falls back to deterministic slideshow render |
| Speech / translation | Sarvam AI (bulbul TTS, mayura translate) | Silent WAV of realistic duration; phrase-dictionary Hinglish/Hindi |
| Trend sources | YouTube Data API (mostPopular IN), user-submitted URLs (oEmbed), competitor watchlist | Curated `ManualTrendProvider` (24 Indian trends). Licensed/Meta providers are stubs marked unavailable. |
| Publishing | Instagram Graph (container → publish → insights), YouTube Data API (resumable upload) | `MockPublisher` with UPLOADING→PROCESSING→PUBLISHED, `[fail-once]` / `[fail-always]` hooks, growth-curve metrics |
| WhatsApp | Cloud API (send text/buttons, signed webhook, inbound parsing) | Stores outbound/inbound, "Simulate reply" in Integrations |
| Billing | Razorpay orders, Checkout (UPI/cards) with payment-signature check, webhook as backstop | `/app/billing/mock-checkout` |
| Storage | S3 / Cloudflare R2 | Local disk + `/media/*` route |
| Brand sources | Website (cheerio), Instagram handle | Shopify / WooCommerce / Google Business Profile / WhatsApp catalog / PDF adapters are registered but require credentials |
| Commerce webhooks | `POST /api/webhooks/revenue/:brandId`, `/leads/:brandId` (per-brand HMAC + timestamp), `/razorpay`, `/whatsapp` | — |

### Inbound webhooks

Lead and revenue webhooks are signed per brand, so a secret handed to one salon's developer
cannot post into another brand. The brand's secret is derived from `WEBHOOK_SHARED_SECRET` and
the brand id (nothing is stored); print it with `pnpm webhook:secret <brandId>`. Each request
carries:

```
X-Webhook-Timestamp: <unix seconds>
X-Webhook-Signature: sha256=<hex HMAC-SHA256(brandSecret, "<timestamp>.<raw body>")>
```

Requests more than five minutes from the server clock are refused, so a captured request cannot
be replayed later. The old scheme (`WEBHOOK_SHARED_SECRET` over the bare body, no timestamp) is
still accepted in development and test; in staging and production it is refused unless
`WEBHOOK_ALLOW_LEGACY_SIGNATURE=true` is set while existing integrations move over. Malformed
JSON is answered with `400 INVALID_JSON`.

## Product surface

Landing · Login/Signup (email + optional Google) · Onboarding wizard · Brands · **Dashboard** (north-star metrics, insights) · **Brand Brain** editor with re-extraction · **Trend discovery** + trend detail (score breakdown, brand fit, snapshots) · **Competitor intelligence** · **Blitz** swipe approval (drag or buttons, rejection reasons, edit-and-approve) · **Content Studio** (versions, edits, regenerate parts, localize, render, tracking links, publications) · **Calendar** (month/list, reschedule) · **Analytics** (filters, timeline, tops, cost) · **Leads** · **Revenue & attribution** (webhook docs) · **Integrations** (accounts, WhatsApp, assets, provider status) · **Billing & credits** · **Team & roles** · **Settings** (incl. identity-consent registry) · **Admin** (orgs, plans, cost by provider/model/brand, ingestion runs, jobs, flags).

Responsive layout (desktop sidebar, mobile drawer), loading skeletons, empty states, error boundaries, toasts.

## Security

Server-side authorization on every route (`withAuth` + `authorizeBrand`/`authorizeOrg`, including the in-app assistant at `/api/chat`, which bills usage only to the caller's own organization), tenant-scoped queries, zod validation for every body/query, per-brand HMAC-verified webhooks with a replay window, login rate limiting inside the Credentials provider itself (so `/api/auth/callback/credentials` cannot be brute-forced directly), client IPs taken from the trusted proxy hop rather than the spoofable first `X-Forwarded-For` entry, sessions ended by a password reset, atomic and idempotent payment fulfilment, the mock checkout disabled outside development/test, MIME sniffing + size limits for uploads, path-traversal-safe storage keys, AES-256-GCM encrypted social tokens, safe redirect checks, httpOnly visitor cookie, super-admin gate for `/admin`, secrets only via env. Auth.js issues JWT sessions (Google linking allowed by email).

## Known limitations & external blockers

- **Real social publishing, WhatsApp, Razorpay, Sarvam, fal.ai and Anthropic/OpenAI calls are unverified** in this environment (no credentials). Adapters follow the official APIs and are unit-safe, but expect small fixes on first live use. Instagram/YouTube OAuth connection UI creates mock-backed accounts until credentials exist.
- Meta hashtag/trend search requires app review — `MetaTrendProvider` is a stub. Licensed trend data provider is a stub.
- Competitor posts are synthesized deterministically per handle until Graph API business-discovery credentials are configured.
- Localization quality in mock mode is template/dictionary based; with an LLM key the pipeline prompts for true cultural adaptation.
- Multi-touch attribution is implemented as a pure helper (linear) but not surfaced in UI; first/last touch are.
- Screen-recording reels use uploaded assets; no in-browser recorder.
- Rate limiting is shared through Redis when `REDIS_URL` is set and per-process otherwise; put a WAF/CDN in front for production.
- The in-process job driver runs jobs inside the web process; use Redis + the worker in production.
