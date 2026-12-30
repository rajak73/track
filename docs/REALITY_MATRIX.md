# Reality matrix

What is real, what is simulated, and what is blocked — for every external-facing capability.
The product enforces this distinction in data (`DataSourceClass` on every externally-sourced
row) and in the UI (provenance badges, simulated-data banners).

| Class | Meaning |
|---|---|
| `REAL` | Live data from an authorized API or a verified event. |
| `SANDBOX` | Real integration running against a provider's test mode. |
| `CURATED` | Human-verified entry with a checkable source, curator and reason. |
| `USER_SUPPLIED` | Entered by the business, stored with who entered it and when. |
| `MOCK` | Deterministic stand-in with the same interface and state machine. |
| `SYNTHETIC` | Generated to look plausible; never presented as observed fact. |
| `STUB` | Adapter exists and reports itself unavailable. |
| `BLOCKED_EXTERNAL` | Needs a credential or approval only a human can obtain. |

---

## Data sources

| Capability | Class today | With credentials | Where enforced |
|---|---|---|---|
| Indian trend feed | `SYNTHETIC` — 24 seeded demo trends. Plausible Indian formats with **fictional** creators and metrics; they were never observed on any platform | `REAL` via YouTube Data API (`YOUTUBE_API_KEY`) | `Trend.sourceClass`; trend cards show a provenance badge and detection time |
| Password reset email | `NOT_CONFIGURED` — no transactional email provider. Links are shown on screen in development; in production nothing is sent and the user is told so | `LIVE` with `EMAIL_FROM` **and** `RESEND_API_KEY` or `POSTMARK_API_KEY`. The sender is implemented; SMTP is deliberately unsupported rather than silently dropped | `getEmailProvider()` — one factory answers both the send and `getProviderHealth()` key `email`, so the board cannot say LIVE for a channel that cannot deliver |
| Manual trend curation | `CURATED` | unchanged | `curateTrend()` requires source URL + curator + written reason |

> The seeded trend baseline used to be labelled `CURATED`, which the provenance model defines as
> observed fact — so the owner read a trust chip saying GrowthOS had seen a real post, and could
> film a Reel against a trend that never happened. Only `curateTrend()`, which demands a checkable
> source URL, a named curator and a written reason, produces `CURATED`.
>
> Seeded demo **revenue** is likewise `SYNTHETIC`/`UNVERIFIED`. It previously carried a
> RAZORPAY/WEBHOOK source, which made `recordRevenue` infer `REAL`/`VERIFIED` — the mechanism
> built to stop an owner mistaking invented money for income was certifying the invented money.
> An E2E test now asserts that no "Real" chip appears on demo revenue.
| User-submitted trend URLs | `USER_SUPPLIED` | `REAL` metadata via oEmbed where reachable | `UserSubmittedURLProvider` |
| Competitor posts | `SYNTHETIC` — deterministic per handle | `REAL` via Graph business discovery | Competitor pages carry a simulated-data banner |
| Meta hashtag/trend search | `STUB` | `BLOCKED_EXTERNAL` (App Review) | `MetaTrendProvider.isAvailable() === false` |
| Licensed trend data | `STUB` | needs a commercial agreement | `LicensedTrendProvider.isAvailable() === false` |

## Generation

| Capability | Class today | With credentials | Where enforced |
|---|---|---|---|
| Copy, hooks, scripts, localization | `MOCK` — deterministic, brand-aware | `REAL` via Anthropic/OpenAI | `Generation.provider`; Admin shows cost by provider |
| Premium video (hook segment) | `MOCK` — deterministic render, explicitly labelled "not real generated footage" | `REAL` via fal.ai (`FAL_KEY`) | Estimate panel states provider and whether it is live |
| Images | `MOCK` — branded gradient composition | `REAL` via fal.ai | same |
| Voiceover / TTS | `MOCK` — valid silent WAV of correct duration | `REAL` via Sarvam | same |
| Deterministic rendering (sharp + FFmpeg) | `REAL` — genuinely produces 1080×1920 MP4s | unchanged | This is real in every environment |

## Publishing

| Capability | Class today | With credentials | Where enforced |
|---|---|---|---|
| Export-first (download + manual upload) | `REAL` / `USER_SUPPLIED` confirmation | unchanged | `Publication.publishMode = "EXPORT"`; owner confirms with platform + post URL |
| Instagram API publishing | `MOCK` publisher with full state machine | `BLOCKED_EXTERNAL` — Meta App Review | `Publication.providerKind`, written at publish time. The Studio card says nothing was posted, offers no "View post", and the mock URL is not an instagram.com address |
| YouTube Shorts publishing | `MOCK` | `BLOCKED_EXTERNAL` — no OAuth consent flow exists in this codebase, whatever `YOUTUBE_CLIENT_*` says. The Connections dialog says so instead of offering "Continue with OAuth" | same |
| Post metrics | `MOCK` growth curves for mock publications; `USER_SUPPLIED` for EXPORT, because nobody measured a post the owner put up by hand | `REAL` from platform insights | `PostMetricSnapshot.sourceClass` and `ContentPerformanceRecord.sourceClass`, both written at creation. Reach that is not `REAL` is excluded from every total, the timeline, per-content ROI and what the learning loop is trained on |

## Attribution and revenue

| Capability | Class today | Where enforced |
|---|---|---|
| Tracking link redirect | **`REAL`** — a real browser gets a real 302 to a real `wa.me` URL | Verified in Playwright against the running server |
| Click event persistence | **`REAL`** — committed before the redirect, with a quotable `GOS-XXXX` reference | Transaction in `resolveWhatsappClick` |
| Lead capture | `USER_SUPPLIED` (staff) or `REAL` (signed webhook) | `Lead.source`; webhook requires HMAC |
| Booking / conversion | `USER_SUPPLIED` with `recordedById` and timestamp | `Conversion.sourceClass` |
| Revenue | `USER_SUPPLIED` for manual entry; `REAL` for verified webhooks | `RevenueEvent.sourceClass` + `verificationStatus`; UI never calls manual entry verified |
| Razorpay payments | `MOCK` checkout | `SANDBOX` with test keys, `REAL` with live keys | `PaymentOrder.provider` |
| First/last touch attribution | **`REAL`** — computed from stored touches | Model named in every revenue statement |

## Learning

| Capability | Class today | Where enforced |
|---|---|---|
| Performance dataset | **`REAL`** — full lineage per publication, with the provenance of its reach recorded alongside | `ContentPerformanceRecord.sourceClass` |
| What the ranker learns from | Reach only from `REAL` snapshots; clicks, enquiries, bookings and revenue from every post, because those are ours | `observedReachOnly()` in `recommendation-service.ts`, proven in `mock-honesty.itest.ts` |
| Brand Brain facts | `USER_SUPPLIED` once confirmed; a model's guess is marked until she confirms it | `BrandBrain.aiSuggestedFields`; the editor labels each one and the banner names them |
| Ranking from brand history | **`REAL`** once ≥3 samples exist | Proven in `learning-loop.itest.ts` |
| Cohort priors when data is thin | `SYNTHETIC` — static industry constants, **not** derived from other customers | Explanation always discloses "cohort benchmarks" |
| Cross-customer benchmarks | **Not built.** OD-08 defaults to no cross-customer data use | No code path aggregates across organizations |

## Provider activation state — the one table to read first

Re-checked at the end of the external-activation phase against both `.env` and the shell
environment. **No external provider credential exists**, so no provider could be activated and
none has made a real external request. Each row says what it would become and how to prove it.
`pnpm run doctor` prints the live version.

| Provider | Today | With credentials | Proof command |
|---|---|---|---|
| Object storage | `NOT_CONFIGURED` → local disk (`DEGRADED`) | `LIVE` (S3 / R2) | `pnpm smoke:provider:storage` |
| Transactional email | `NOT_CONFIGURED` | `LIVE` (Resend or Postmark, **plus `EMAIL_FROM`**) | `pnpm smoke:provider:email` |
| LLM | `MOCK` | `LIVE` (Anthropic preferred, OpenAI fallback) | `pnpm smoke:provider:llm` |
| Premium video / images | `MOCK` | `LIVE` (fal.ai) | `pnpm smoke:provider:fal` |
| YouTube trend data | `NOT_CONFIGURED` | `LIVE` | `pnpm smoke:provider:youtube` |
| Razorpay | `MOCK` | `SANDBOX` (test keys; live refused outside production) | `pnpm smoke:provider:razorpay` |
| Sarvam (Indic TTS/translation) | `MOCK` | `LIVE` | `pnpm smoke:provider:sarvam` |
| Instagram publishing | `BLOCKED_EXTERNAL` | Needs App Review **and** an OAuth flow that does not exist yet | — |
| WhatsApp **click attribution** | **`LIVE`** | unchanged — needs no credential | covered by E2E |
| WhatsApp Cloud messaging | `MOCK` | `LIVE` | — |

A smoke target that prints `SKIPPED` has not been run. Nothing in this table may be moved to
`LIVE` on the strength of a key existing — only on a passing smoke run.

## Operations and compliance

| Capability | Class today | Notes |
|---|---|---|
| Pilot KPIs | **`REAL`** — computed from stored rows; unmeasurable windows return `null`, never 0 | |
| Operator cockpit | **`REAL`** | |
| Pilot export | **`REAL`**, non-PII by construction | |
| Real customer data gate | **`REAL`** operational control | Explicitly not legal approval |
| Environment guards | **`REAL`** | Blocks seeding/resetting production |
| Legal compliance | **`BLOCKED_EXTERNAL`** | Six drafts exist under `legal/DRAFT_*.md`, each marked "DRAFT — REQUIRES LEGAL REVIEW". The gate refuses to open until every one is marked approved by named counsel; an operator's own acknowledgement is not accepted |
| Provider health | **`REAL`** | `getProviderHealth()` reports one of `NOT_CONFIGURED / MOCK / SANDBOX / LIVE / DEGRADED / ERROR / BLOCKED_EXTERNAL` per capability, surfaced in `/admin`. Nothing is reported live without a configured credential |
| Configuration validation | **`REAL`** | One derivation, `validateConfig()`, shared by the boot guard, `pnpm run doctor` and any status surface. Refuses half-configured providers rather than letting them read as configured and do nothing |
| Liveness / readiness | **`REAL`** | Web and worker both serve `/health/live` and `/health/ready`. Readiness covers database, storage and — when Redis is the driver — the queue. Unconfigured and externally blocked providers are listed as `degraded` and never fail the probe |
| Job queue | **`REAL`** | Proven against a real worker process by `pnpm check:queue`: enqueue → consume, failure recorded with attempts, idempotent replay, operator visibility |
| Backup and restore | **`REAL`** for the database, **untested** for object storage | `pnpm check:backup` dumps, restores into a throwaway database and compares row counts plus attribution integrity. Object-storage recovery has never been exercised because no object storage exists |
| Pilot activation gate | **`REAL`** | `getPilotActivationReadiness()` — twelve items derived from stored state. Items only a human can establish are marked and never auto-pass |
| Export-first pilot rehearsal | **`REAL`** | `e2e/tests/pilot-dry-run.spec.ts` runs all ten stages against the standalone artefact — signup to attributed revenue, plus the operator's morning questions |
| Operator account recovery | **`REAL`** | `/admin` → Customer account recovery issues a single-use link, audited. Needed because email is `NOT_CONFIGURED` |
| Premium spend guard | **`REAL`** | Clamps to the per-render second cap and fails closed on a non-finite duration, which previously passed straight through the cost ceiling |


---

## Verticals

Vertical status is honest about evidence, not ambition. It is shown to customers in onboarding.

| Vertical | Status | What that is based on |
|---|---|---|
| Salon & beauty | **Pilot ready** | The full operating loop, cockpit, KPIs and runbook; the only vertical prepared for real businesses |
| Restaurant & cafe | **Beta** | A proof script and integration tests run the whole loop end to end with mock AI providers. **No restaurant has used it** |
| D2C & ecommerce | **Architecture ready** | Pack, fixtures, generic store-destination attribution and tests pass. Not run for a real business |
| SaaS & startups | **Architecture ready** | Same as D2C |
| Fitness, local services, other | **Coming soon** | Pack declared; unproven |

Cross-vertical claims that are **not** made: that restaurant or D2C is production-ready; that
learning transfers between verticals (cohort priors are authored constants, not customer data);
that any vertical other than salon has an operator runbook.

---

## The one-line summary

**Everything between a tracked click and attributed rupee revenue is real.** What is mocked is
the *generation* of media and the *platform publishing* API — and the pilot is designed so
neither blocks it: deterministic rendering produces genuine MP4s, and export-first publishing
carries identical attribution.
