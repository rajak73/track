# Production activation baseline

The verified state at the start of the production-activation phase, captured **before** any
provider or infrastructure change. This is the rollback reference.

**Git baseline:** `73f7666` — *Baseline verified GrowthOS V1 + vertical architecture*
(379 files, first commit of the repository, clean working tree).
**Date:** 6 September 2026.

## Verification at baseline

| Gate | Result |
|---|---|
| Prettier | clean |
| ESLint `--max-warnings=0` | clean |
| `tsc --noEmit` (core, web, e2e) | clean |
| Unit + integration | **186 passed / 23 files** |
| Playwright E2E | **31 passed** — salon pilot 7, pilot activation 6, multi-vertical 6, critical path 8, auth/isolation 3, plus setup |
| Production build | compiles; standalone output |
| Worker | boots on the BullMQ driver, drains repeat jobs, no errors |
| Browser console errors | none across salon, restaurant and D2C pages |
| Restaurant proof script | completes end to end, self-cleaning |

## Provider modes at baseline

No real provider credentials exist in this environment. Verified with `od -c` after two earlier
false positives — the populated-looking `.env` lines were comment text.

| Capability | State | Serving | Unblocked by |
|---|---|---|---|
| LLM | `MOCK` | mock | `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` |
| Video (premium) | `MOCK` | mock | `FAL_KEY` |
| Image | `MOCK` | mock | `FAL_KEY` |
| Speech | `MOCK` | mock | `SARVAM_API_KEY` |
| Translation | `MOCK` | mock | `SARVAM_API_KEY` |
| YouTube trends | `NOT_CONFIGURED` | none | `YOUTUBE_API_KEY` |
| Instagram publishing | `BLOCKED_EXTERNAL` | export-first | Meta App Review (human) |
| YouTube publishing | `NOT_CONFIGURED` | export-first | `YOUTUBE_CLIENT_ID/SECRET` |
| WhatsApp tracked click | **`LIVE`** | growthos | nothing — needs no credential |
| WhatsApp Cloud API | `MOCK` | mock | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` |
| Billing | `MOCK` | mock | Razorpay test keys |
| Storage | `DEGRADED` | local-disk | `STORAGE_DRIVER=s3` + S3/R2 credentials |

Summary: 1 live · 0 sandbox · 7 mock · 1 blocked externally · 1 degraded · 2 not configured.
All AI capabilities mocked, so AI COGS is ₹0 by construction; render cost is real.

## Database state expectations

- PostgreSQL 16 with `pgvector` and `pgcrypto`; 47 models; 6 migrations, all applied.
- Dev database `growthos_dev` holds the demo seed (11 brands across salon, restaurant, D2C)
  plus E2E residue. Test database `growthos_test` is migrated fresh by the Vitest global setup.
- The latest migration `20260906090000_vertical_core` is data-preserving: it renames
  `Conversion.serviceName → offeringName` and `bookingDate → scheduledFor` rather than dropping,
  and backfills brand verticals, performance-record verticals, offerings and asset types.
- No production database exists yet.

## Vertical status at baseline

| Vertical | Status | Evidence |
|---|---|---|
| Salon & beauty | **PILOT_READY** | Full loop, cockpit, KPIs, runbook, E2E |
| Restaurant & cafe | BETA | Proof script + 6 browser tests; no real restaurant has used it |
| D2C & ecommerce | ARCHITECTURE_READY | Integration fixtures; generic store attribution verified |
| SaaS & startups | ARCHITECTURE_READY | Integration fixtures |
| Fitness, local service, other | COMING_SOON | Pack declared only |

## Salon pilot status

Export-first pilot is operationally ready: onboarding checklist, curated trends, opportunity
approval, deterministic 1080×1920 render, export package, manual publish marking, tracked
WhatsApp redirect with a quotable `GOS-XXXX` reference, mark booked → mark paid, rupee ROI,
pilot cockpit and §14 KPIs. It does **not** depend on any paid provider.

## Legal gate status

`REAL_CUSTOMER_MODE` is **off**. Six drafts exist under `legal/`, each marked
"DRAFT — REQUIRES LEGAL REVIEW". The gate refuses to open until every artefact is recorded as
approved by *named counsel*; an operator's own acknowledgement is explicitly rejected.
**Zero artefacts are counsel-approved.** No real customer personal data may be entered.

## Known blockers at baseline

**Engineering (this phase):**
1. Local-disk storage only — not viable for staging (`DEGRADED`).
2. No `APP_ENV` model; `NODE_ENV` alone gates behaviour.
3. Config validation is scattered; no single startup check.
4. `TOKEN_ENCRYPTION_KEY` silently falls back to a value derived from `AUTH_SECRET`, and from
   the literal `"dev-insecure"` when that is also absent.
5. Rate limiting is process-local.
6. No health endpoints split into live/ready; no correlation IDs; no CI.
7. No backup/restore procedure.
8. Queue can fall back to inline execution without a loud signal.

**Human / external:**
- No provider credentials at all.
- Meta App Review not started (Instagram publishing stays `BLOCKED_EXTERNAL`).
- Legal artefacts unreviewed.
- No staging host provisioned.
