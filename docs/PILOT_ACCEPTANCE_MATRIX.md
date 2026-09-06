# Pilot acceptance matrix (BRD §17)

Status vocabulary:

| Status | Meaning |
|---|---|
| `VERIFIED_REAL` | Works against a live external system, verified here. |
| `VERIFIED_SANDBOX` | Works against a sandbox/test credential, verified here. |
| `VERIFIED_CURATED` | Works on human-curated data with provenance recorded. |
| `VERIFIED_USER_SUPPLIED` | Works on data the business enters, with audit metadata. |
| `VERIFIED_MOCK` | Works end to end, but the external side is a mock provider. |
| `PARTIAL` | Implemented but not fully verifiable in this environment. |
| `BLOCKED_EXTERNAL` | Requires a credential, approval or legal decision only a human can obtain. |
| `FAILED` | Does not work. |

---

| AC | Requirement | Status | Evidence | Test | External blocker | Owner |
|---|---|---|---|---|---|---|
| **AC-01** | A real salon can create/approve a Brand Brain and configure WhatsApp booking | `VERIFIED_USER_SUPPLIED` | Salon setup page writes `BrandBrain.services/bookingWhatsapp`; number validated and normalised to `wa.me`. Readiness checklist derives from stored state. | `salon-pilot.itest.ts` "stores a service menu", "rejects an invalid WhatsApp number"; `salon-pilot.spec.ts` E2E | — | Product |
| **AC-02** | At least one trend source produces real or explicitly curated/verified India-relevant trends with provenance | `VERIFIED_CURATED` | 24 curated Indian trends carry `sourceClass=CURATED`, `verificationStatus`, `fetchedAt`, `confidence`. `curateTrend()` requires a source URL, curator identity and a written reason. YouTube provider implemented but unkeyed. | `pilot-activation.itest.ts` "stores curator, reason and confidence"; `salon-pilot.itest.ts` "labels seeded trends as curated" | `YOUTUBE_API_KEY` for the live source | Ops |
| **AC-03** | Salon receives an explainable opportunity based on legitimate evidence | `VERIFIED_CURATED` | Opportunities carry `scoreBreakdown` (trend score, brand fit with reasons, routing rationale, reel plan) and an explanation that discloses cohort-prior use. | `salon-pilot.itest.ts` "generates explainable opportunities"; `learning-loop.itest.ts` | — | Product |
| **AC-04** | Salon approves preview and receives a usable 9:16 Reel with proper Hindi/Hinglish rendering | `VERIFIED_MOCK` | Two-stage generation renders 1080×1920 MP4 via sharp + FFmpeg. Devanagari and Hinglish render through the Noto fallback stack in `compose.ts`. Premium segments are deterministic without `FAL_KEY`. | `pipeline.itest.ts` "final render produces an MP4"; `rendering.test.ts` layout coverage | `FAL_KEY` for real premium pixels | Eng |
| **AC-05** | Creative can be published through a live authorized integration **OR** exported with the correct attribution path | `VERIFIED_MOCK` (API) / `VERIFIED_USER_SUPPLIED` (export) | Export package returns MP4, caption-with-link, tracking URL, cover, posting-time hint and instructions; `markManuallyPublished` records platform, URL and time and continues the loop. API path uses mock publishers. | `pilot-activation.itest.ts` export-first suite; E2E `salon-pilot.spec.ts` | Meta App Review for live IG publishing | Founder |
| **AC-06** | A real viewer/browser can click the tracked link and reach the correct WhatsApp/landing destination | `VERIFIED_REAL` | `/r/<code>` returns HTTP 302 to `wa.me/<number>?text=…Ref: GOS-XXXX`. Verified through a real browser request in Playwright. | `salon-pilot.spec.ts` "tracking link redirects to wa.me"; `pilot-activation.itest.ts` | — | Eng |
| **AC-07** | GrowthOS stores attribution **before** redirect | `VERIFIED_REAL` | `resolveWhatsappClick` commits `ClickEvent` + counter in a transaction, then issues the redirect. Test asserts the row exists and the reference is persisted. | `salon-pilot.itest.ts` "records the click and builds a wa.me link"; `pilot-activation.itest.ts` | — | Eng |
| **AC-08** | Viewer can become lead and booking/conversion | `VERIFIED_USER_SUPPLIED` | Visitor cookie stitches clicks to a lead; `recordSalonBooking` resolves a quoted `GOS-XXXX` reference to the originating click and creates Lead → Conversion. | `pilot-activation.itest.ts` "completes click → lead → booking → payment" | — | Product |
| **AC-09** | INR revenue can be recorded using live integration, sandbox integration, or auditable manual entry | `VERIFIED_USER_SUPPLIED` | Manual entry records amount, method (UPI/Card/Cash/Razorpay/Other), reference, `recordedById`, `sourceClass=USER_SUPPLIED`, `verificationStatus=UNVERIFIED`. Razorpay webhook implemented with signature verification and idempotency. | `pilot-activation.itest.ts` payment assertions; `pipeline.itest.ts` revenue idempotency | Razorpay sandbox keys for `VERIFIED_SANDBOX` | Founder |
| **AC-10** | Dashboard displays correct clicks, leads, conversions, revenue, ROI | `VERIFIED_USER_SUPPLIED` | Brand dashboard and analytics compute from `ContentPerformanceRecord` + live counts; pilot cockpit shows the same per salon. Revenue wording always names the attribution model. | `pipeline.itest.ts` dashboard assertions; `pilot-activation.itest.ts` cockpit test | — | Product |
| **AC-11** | Authorized operator can inspect complete lineage | `VERIFIED_MOCK` | `ContentPerformanceRecord` stores trend → hook → format → template → model → platform → publish hour → metrics → leads → conversions → revenue. Admin shows jobs, generations, ingestion runs; `AuditLog` records manual publish and gate changes. | `pipeline.itest.ts` performance dataset test | — | Eng |
| **AC-12** | Subsequent recommendation changes based on stored history **or** explicitly explains why data is insufficient | `VERIFIED_MOCK` | Proven deterministically: score rises and the explanation switches from cohort priors to brand results after 5 approvals + bookings + revenue; thin samples keep the disclosure. | `learning-loop.itest.ts` (3 tests) | — | Product |
| **AC-13** | No mock/synthetic metric is shown as live evidence | `VERIFIED_REAL` | Every trend, competitor post, metric snapshot, lead, conversion and revenue row carries a `DataSourceClass`, rendered as a badge. Simulated banners appear on non-observed data. Pilot cockpit warns when all AI providers are mocks. | `provenance.test.ts`; `salon-pilot.spec.ts` "trends show provenance"; reality audit §29 | — | Product |
| **AC-14** | Premium AI consumption and cost are visible and stay inside configured limits | `VERIFIED_MOCK` | Premium seconds metered per plan/period, enforced at render (`assertPremiumSeconds`) and re-checked at execution. Pre-flight estimate shows provider, model, seconds, USD/INR cost and every blocker. `MAX_PREMIUM_SECONDS_PER_RENDER` and `MAX_PREMIUM_COST_PER_RENDER` cap a single render. | `reel-architecture.test.ts`; `fal-video.test.ts`; `pilot-activation.itest.ts` premium suite | `FAL_KEY` to verify against real spend | Eng |
| **AC-15** | Security, tenant isolation, idempotency and retry behavior pass verification | `VERIFIED_REAL` | Cross-tenant access returns 404; roles enforced centrally; publishing idempotent on key; revenue idempotent on `(brand, source, externalId)`; webhooks HMAC-verified; retries use backoff without duplicating. | `tenancy.itest.ts`; `pipeline.itest.ts` retry/idempotency; `auth-and-isolation.spec.ts` | — | Eng |

## Summary

- **Verified without external dependencies:** AC-01, AC-03, AC-06, AC-07, AC-08, AC-09 (manual), AC-10, AC-12, AC-13, AC-15
- **Verified with mock externals, real logic:** AC-04, AC-05 (API side), AC-11, AC-14
- **Blocked on a human-obtained credential/approval:** live Instagram publishing (Meta review),
  real premium pixels (`FAL_KEY`), payment-gateway revenue (`RAZORPAY_*`), live trend API (`YOUTUBE_API_KEY`)

**No acceptance criterion is `FAILED`.** The export-first pilot path does not depend on any
blocked item.
