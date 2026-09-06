# Open decisions (BRD §19)

Reversible decisions are tracked here rather than blocking development. Each records what
the code assumes today and how to change it.

| ID | Decision | Current position in code | How to change it |
|---|---|---|---|
| **OD-01** | Pilot geography | `PILOT_DEFAULT_CITY` env var, default `Hyderabad`. Cohorts store their own `city`; brands store their own. Nothing is hardcoded to one city. | Set `PILOT_DEFAULT_CITY`, or just create a cohort with any city. |
| **OD-02** | Trend data strategy | Multi-source by construction: `ManualTrendProvider` (curated), `YouTubeTrendProvider` (API), `UserSubmittedURLProvider`, `CompetitorWatchlistProvider`, plus `LicensedTrendProvider` / `MetaTrendProvider` stubs marked unavailable. Curated entries require a source URL, curator and reason. | Add a provider implementing `TrendSourceProvider` and register it in `createTrendProviders`. |
| **OD-03** | Salon conversion truth | All four supported: manual booked (`recordSalonBooking` without payment), manual paid (with `paymentCollected`), WhatsApp click context (persisted booking reference), payment connector (Razorpay webhook). | Nothing to change; connectors slot into `RevenueEvent.source`. |
| **OD-04** | Publishing launch path | Export-first is a first-class path (`publishMode: "EXPORT"`), independent of Meta approval. API publishing exists behind credentials. | If Meta approval lands, connect an account and the API path activates; export stays available. |
| **OD-05** | Premium generation unit | Seconds. `PlanDefinition.premiumSecondsPerMonth`, `ContentVersion.premiumSeconds`, `MAX_PREMIUM_SECONDS_PER_RENDER`. | Adjust plan values in `packages/shared/src/plans.ts`; no code path assumes a fixed number. |
| **OD-06** | Free plan | Minimal: 1 brand, 30 credits, **0 premium seconds**, export only. Deliberately not invested in before pilot data. | Change `PLANS.FREE`. |
| **OD-07** | Pilot price | `PILOT_PRICE_OPTIONS = [1499, 1999]`, `PILOT_DEFAULT_PRICE_INR` env var. Each cohort and each membership stores its own price. | Pick a price per cohort in the UI, or set the env var. |
| **OD-08** | Data rights | **Default is no cross-customer use.** Nothing aggregates one customer's outcomes into another's recommendations. The real-customer gate has an explicit "data usage rights determined" acknowledgement. | Requires a legal decision first — see `LEGAL_REVIEW_CHECKLIST.md`. |
| **OD-09** | Synthetic-media disclosure | Configurable per brand (`BrandBrain.aiDisclosureEnabled`), applied to captions and export packages, with provenance stored on the content item. | Toggle per brand in Brand Brain. |
| **OD-10** | Agency launch | Not added. Agency plan exists in pricing but no agency-specific workflow was built for the pilot. | Deferred to Phase 4. |

## Notes on what was deliberately *not* built

Per BRD §18, later roadmap phases are not implemented. The architecture does not block them:

- Multi-touch attribution: `linearAttribution()` exists as a pure helper; the schema stores
  every touch, so a model change is a query change.
- WhatsApp approvals: the adapter and inbound parser exist; only the Cloud API credential is missing.
- Booking/payment connectors: `RevenueEvent.source` and the webhook path already distinguish
  `MANUAL` / `RAZORPAY` / `WEBHOOK`.
- Learned ranking: `ContentPerformanceRecord` carries the full lineage a model would need.
