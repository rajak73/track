# BRD implementation matrix

Coverage of BR-001 – BR-040 (BRD §8) and the business rules (§8.1). Acceptance criteria
AC-01 – AC-15 are tracked separately in `PILOT_ACCEPTANCE_MATRIX.md`.

Status: ✅ implemented and tested · 🟡 implemented, external dependency for full realism ·
⬜ deliberately deferred (BRD §18 later phase)

## P0 requirements

| ID | Requirement | Status | Implementation | Test |
|---|---|---|---|---|
| BR-001 | Tenant isolation and central role permissions | ✅ | `authorizeBrand`/`authorizeOrg`; cross-tenant reads return 404; permissions in one file | `tenancy.itest.ts`, `auth-and-isolation.spec.ts` |
| BR-002 | Structured, editable Brand Brain | ✅ | `BrandBrain` with all BRD fields; user edits win over extraction | `pipeline.itest.ts` |
| BR-003 | Salon inputs (city, services, prices, WhatsApp, offers, before/after) | ✅ | `SalonProfile` on the Brain; dedicated Salon setup page | `salon-pilot.itest.ts` |
| BR-004 | Provenance on every external metric | ✅ | `DataSourceClass` + `verificationStatus` + `fetchedAt` + `confidence` | `provenance.test.ts` |
| BR-005 | Trend feed scored for niche, location, language, freshness, commercial fit | ✅ | Deterministic weights in `scoring-config.ts`; per-brand fit | `scoring.test.ts` |
| BR-006 | Trend evidence shown; no unsupported "viral" labels | ✅ | Score breakdown UI; `VIRALITY` blocked in claim scanner | `claims-safety.test.ts`, `salon-pilot.spec.ts` |
| BR-007 | Opportunities with rationale, format, hook, CTA, cost estimate | ✅ | `generateOpportunities` with routing + reel plan + credits | `salon-pilot.itest.ts` |
| BR-008 | Approve / reject / edit / save with retained feedback | ✅ | Blitz swipe UI; `rejectionReason` persisted | `critical-path.spec.ts` |
| BR-009 | Cheap preview before premium generation | ✅ | Two-stage: preview (~1 credit) → final render | `pipeline.itest.ts` |
| BR-010 | Creative router prefers assets/templates over generative video | ✅ | Cheapest-acceptable ladder; consent-gated AI UGC | `creative-router.test.ts` |
| BR-011 | Hybrid 30s Reel with limited premium footage | ✅ | Reel plan targets 3–7s premium of 30s | `reel-architecture.test.ts` |
| BR-012 | English/Hindi/Hinglish culturally adapted, not translated | 🟡 | Localization pipeline with cultural notes; dictionary-based without an LLM key | `pipeline.itest.ts` |
| BR-013 | Studio editing of hook, script, caption, CTA, language, template, version | ✅ | Full version history, never destructive | `critical-path.spec.ts` |
| BR-014 | Instagram/YouTube publishing where available; export fallback | 🟡 | Export-first is first-class; API path mocked pending Meta review | `pilot-activation.spec.ts` |
| BR-015 | Retries never duplicate posts | ✅ | Unique idempotency key per (content, account, version) | `pipeline.itest.ts` |
| BR-016 | Unique tracking identifier per published item | ✅ | `attributionCode` + `TrackingLink.code` | `salon-pilot.itest.ts` |
| BR-017 | Attribution persisted **before** WhatsApp redirect | ✅ | Transaction commits click, then redirects | `salon-pilot.itest.ts` |
| BR-018 | Leads with attribution touches | ✅ | `AttributionTouch` chain; visitor stitching | `pipeline.itest.ts` |
| BR-019 | Booking/conversion via integration and controlled manual entry | ✅ | Mark booked with reference lookup, audit metadata | `pilot-activation.itest.ts` |
| BR-020 | Revenue with amount, currency, time, external ref, attribution | ✅ | `RevenueEvent` incl. payment method and reference | `pilot-activation.itest.ts` |
| BR-021 | First-touch and last-touch computed separately | ✅ | Both stored and displayed | `analytics.test.ts` |
| BR-022 | ROI naming the attribution model | ✅ | `computeRoi`; UI always names the model | `analytics.test.ts` |
| BR-023 | Full lineage traceable by an operator | ✅ | `ContentPerformanceRecord` + audit log + admin views | `pipeline.itest.ts` |
| BR-024 | Learning from approval and commercial performance | ✅ | Score demonstrably rises with history | `learning-loop.itest.ts` |
| BR-025 | Disclosed cohort priors when data is sparse | ✅ | `MIN_SAMPLE_FOR_BRAND_SIGNAL`; explanation discloses | `learning-loop.itest.ts` |
| BR-026 | Provider/model/latency/cost per generation | ✅ | `Generation` incl. external id and durations | `pilot-activation.itest.ts` |
| BR-027 | Append-only credit ledger and plan limits | ✅ | Advisory-locked ledger; premium seconds metered | `tenancy.itest.ts` |
| BR-028 | Demo/synthetic data clearly labelled | ✅ | Provenance badges; simulated banners; mock-mode warning | `salon-pilot.spec.ts` |

## P1 requirements

| ID | Requirement | Status | Implementation |
|---|---|---|---|
| BR-029 | Competitor watch without implying private metrics | ✅ | Synthetic posts labelled; no private-metric claims |
| BR-030 | Calendar with states and timezone handling | ✅ | Month/list views, reschedule, `Asia/Kolkata` default |
| BR-031 | WhatsApp-initiated approve/edit/reject | 🟡 | Adapter + inbound parser built; needs Cloud API credentials |
| BR-032 | Agency multi-brand workspaces | ✅ | Org → workspace → brand with isolation |
| BR-033 | Razorpay/Shopify/WooCommerce/custom webhook adapters | 🟡 | Razorpay + generic signed webhooks live; commerce adapters registered |
| BR-034 | Integration health and reauth visibility | ✅ | Integrations page shows provider status per capability |
| BR-035 | Dashboards filterable by date/brand/platform/language/format | ✅ | Analytics filters |
| BR-036 | Admin margin view by provider/model/brand/content | ✅ | Admin cost tables + per-salon COGS in the cockpit |
| BR-037 | Owner/Admin/Editor/Reviewer/Viewer roles | ✅ | Central permission map |

## P2 requirements

| ID | Requirement | Status | Notes |
|---|---|---|---|
| BR-038 | Regional language expansion | ⬜ | 8 further Indic languages registered behind an enabled flag |
| BR-039 | Multi-touch attribution | ⬜ | `linearAttribution()` helper exists; schema stores every touch |
| BR-040 | Future learned ranking, honest in V1 | ⬜ | Dataset carries the lineage a model would need |

## Business rules (§8.1)

| Rule | Status | Enforcement |
|---|---|---|
| RULE-01 | ✅ | Reel plan budgets 3–7s premium of a 30s Reel |
| RULE-02 | ✅ | Premium generation only after final-render approval |
| RULE-03 | ✅ | Every plan has a finite `premiumSecondsPerMonth`, including 0 on Free |
| RULE-04 | ✅ | Rejection costs ~1 credit (preview only) |
| RULE-05 | ✅ | Synthetic competitor metrics labelled and banner-warned |
| RULE-06 | ✅ | Attribution model named; causal language blocked |
| RULE-07 | ✅ | `findUnsafeClaims` blocks invented proof; supplied claims labelled |
| RULE-08 | ✅ | AI disclosure configurable; identity consent required for AI UGC |
| RULE-09 | ✅ | Publishing and revenue both idempotent |
| RULE-10 | ✅ | User edits take precedence over extraction |

## Sections 14–20 (added this phase)

| Section | Status | Implementation |
|---|---|---|
| §14 Success metrics | ✅ | `computePilotKpis` covers every funnel stage, hypothesis, economics and retention metric; unmeasurable windows return `null` |
| §15 Pilot plan | ✅ | Cohorts, memberships, founding price, manual-onboarding tracking, 4-week runbook |
| §16 Risks | ✅ | Each mitigation implemented: curation-first trends, hybrid router, named attribution, export fallback, one-tap booking, consent gating |
| §17 Acceptance criteria | ✅ | `PILOT_ACCEPTANCE_MATRIX.md` — no criterion FAILED |
| §18 Roadmap | ✅ | Phase 1 only; nothing blocks Phases 2–6 |
| §19 Open decisions | ✅ | `OPEN_DECISIONS.md`, all ten configurable |
| §20 References | n/a | Business document |

## Vertical architecture phase

The BRD is a salon-pilot document; this phase proved the engines under it are general. It
changed no BR-001–BR-040 status — the salon pilot behaves exactly as before, verified by the
unchanged `salon-pilot` and `pilot-activation` E2E suites.

| Concern | Status | Implementation |
|---|---|---|
| Vertical definition system | ✅ | `packages/shared/src/verticals/{types,packs,registry}.ts`; no core service branches on a vertical name |
| Generic offering model | ✅ | `Offering` table + `packages/core/src/offerings.ts`; salon services promoted by migration, nothing lost |
| Generic conversion path | ✅ | `recordBrandConversion`; `recordSalonBooking` is a wrapper adding no logic |
| Generic attribution destinations | ✅ | `BusinessProfile.destinations`; D2C/SaaS never routed through WhatsApp |
| Vertical-aware UI | ✅ | `verticalLabels()`; generic `/setup` editor; the salon pack keeps its own editor at `/salon` |
| Extensible claim safety | ✅ | Platform rules made noun-agnostic; per-vertical `claimPolicy` extensions |
| Vertical in the dataset | ✅ | `ContentPerformanceRecord.vertical` + CTA, offering, offering category, conversion type |
| Restaurant proof | ✅ | `pnpm proof:restaurant` runs the whole loop to attributed ₹850; `multi-vertical.spec.ts` in E2E |
| D2C / SaaS fixtures | ✅ | `multi-vertical.itest.ts` — architecture only, not production-ready |
| Provider health states | ✅ | `getProviderHealth()` surfaced at `/admin`; seven states, never "live" without a credential |
| Legal draft pack | ✅ | Six `legal/DRAFT_*.md`; the real-customer gate requires named-counsel approval |
| Data-preserving migration | ✅ | `20260906090000_vertical_core` renames rather than drops; verified by row counts |
