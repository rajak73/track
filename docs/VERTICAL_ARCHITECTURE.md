# Vertical architecture

GrowthOS is a general India-first organic revenue engine. **Salon is the first vertical pack,
not the architecture.**

```
                        GROWTHOS CORE  (vertical-agnostic)

   Brand Brain · Business Profile · Offerings · Trend Intelligence
   Opportunity Engine · Creative Router · Generation · Publishing
   Attribution · Leads · Conversions · Revenue · Learning
   Billing · Credits · Analytics · Tenancy

                                  │  reads vocabulary + defaults
                                  ▼
                          VERTICAL REGISTRY
                    packages/shared/src/verticals/

   SALON · RESTAURANT · FITNESS · D2C · SAAS · LOCAL_SERVICE · OTHER
```

## The rule

> Core services **read** the registry. They never **branch** on a vertical name.

There is no `if (vertical === "SALON")` anywhere in core. A vertical supplies vocabulary,
defaults and policy data; the engines are identical for every business type.

## What lives in core

| Concern | Core entity | Notes |
|---|---|---|
| What a brand sells | `Offering` | One table for services, menu items, products and plans |
| What a brand is | `Brand.vertical` + `BusinessProfile` | Resolved through the registry |
| Where a CTA points | `TrackingLink` + `BusinessProfile.destinations` | WhatsApp, store, reservation, lead form |
| An outcome | `Conversion` with a generic `type` | BOOKING, ORDER, PURCHASE, SIGNUP, … |
| Money | `RevenueEvent` | Amount, currency, method, source, verification status |
| Evidence | `ContentPerformanceRecord` | Carries the vertical dimension |
| Learning | `scoreCandidate` + cohort priors | Priors keyed by vertical |

## What lives in a vertical pack

`packages/shared/src/verticals/packs.ts` — pure configuration, no logic:

- `offeringLabel` — "Services" / "Menu" / "Products" / "Plans"
- `offeringCategories` — the category vocabulary for its editor
- `conversionTypes` + `conversionLabels` — which outcomes exist and what they are called
- `objectives` — a subset of the platform-wide `CONTENT_OBJECTIVES`
- `ctas` and `attributionDestinations` — how customers are asked to act, and where they land
- `assetTypes` and `keyAssetTypes` — what media matters here
- `creativePatterns` — named formats this audience responds to, with the assets each needs
- `onboardingFields` — the extra questions this vertical needs answered
- `claimPolicy` — regulatory restrictions **added** to the platform-wide rules
- `industryKeys` — legacy `Brand.industry` values that map to this vertical
- `status` — `PILOT_READY` / `BETA` / `ARCHITECTURE_READY` / `COMING_SOON`

## How the same loop serves different businesses

| Step | Salon | Restaurant | D2C | SaaS |
|---|---|---|---|---|
| Offering | Global hair colour ₹2,500 | Dum biryani ₹349 | GaN charger ₹2,499 | Growth plan ₹4,999 |
| Pattern | Before/after transformation | Food close-up | UGC product demo | Hook + screen recording |
| CTA | `WHATSAPP` | `ORDER_NOW` | `BUY_NOW` | `START_TRIAL` |
| Destination | wa.me link | wa.me / ordering link | Store URL | Signup URL |
| Conversion | `BOOKING` | `ORDER` | `PURCHASE` | `SIGNUP` |
| Revenue | ₹2,500 UPI | ₹850 UPI | ₹1,299 card | ₹2,999 card |

**The code path is identical.** Only registry lookups differ. This is proven in
`packages/core/src/multi-vertical.itest.ts`, which drives restaurant, D2C and SaaS through the
same services and asserts each ends in attributed rupee revenue.

## Attribution is vertical-independent

```
Publication → TrackingLink → ClickEvent → Lead → Conversion → RevenueEvent
```

No step needs to know the vertical:

- The redirect resolves its destination from `BusinessProfile.destinations`
- The click is persisted **before** the redirect, always
- The booking reference (`GOS-XXXX`) is generic; only the prefilled verb differs
- `recordBrandConversion` validates the type against the vertical's list, then behaves identically
- `recordSalonBooking` is a thin wrapper that adds no logic

## The long-term dataset

`ContentPerformanceRecord` carries every BRD §14 dimension:

```
vertical × city × region × language × audience × trend × hook × hookType
        × contentFormat × templateKey × ctaType × offeringName × offeringCategory
        → approval → publish → views → clicks → leads → conversionType → revenue
```

This is what makes cross-vertical learning possible later without a schema change.

## Data rights boundary

Cohort priors are **static industry constants written by us**, never derived from customer data.
Nothing aggregates one customer's outcomes into another's recommendations. Changing that needs a
legal decision (OD-08), not a code change.
