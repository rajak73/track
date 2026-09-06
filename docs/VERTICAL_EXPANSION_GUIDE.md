# Adding a vertical

The test of the architecture: adding a business type should be **configuration plus fixtures**,
never a change to the trend, creative, attribution, revenue or learning engines.

`RESTAURANT`, `D2C` and `SAAS` were added this way: a pack entry, cohort priors, a proof script
and integration tests. No engine file changed — `opportunities.ts`, `creative-router.ts`,
`conversions.ts`, `attribution.ts`, `revenue.ts` and `performance.ts` are untouched by any of
them. The only places these names appear in core are documentation comments and one data map
(`competitors.ts` themes, keyed by industry with a safe fallback) — no control flow branches on
them.

## Step 1 — describe the business (required)

Add a pack to `packages/shared/src/verticals/packs.ts`:

```ts
export const PET_CARE: VerticalDefinition = {
  key: "PET_CARE",
  label: "Pet care & grooming",
  status: "ARCHITECTURE_READY",     // be honest — see Step 6
  offeringLabel: { singular: "Service", plural: "Services" },
  offeringCategories: ["GROOMING", "BOARDING", "VET", "TRAINING"],
  conversionTypes: ["APPOINTMENT", "BOOKING", "ENQUIRY"],
  conversionLabel: { singular: "Appointment", plural: "Appointments" },
  objectives: ["APPOINTMENTS", "AWARENESS", "LEADS"],
  ctas: ["BOOK_NOW", "WHATSAPP", "CALL_NOW"],
  attributionDestinations: ["WHATSAPP", "CALL", "WEBSITE"],
  assetTypes: [...],
  keyAssetTypes: ["BEFORE_AFTER", "SERVICE_IMAGE"],
  creativePatterns: [
    { key: "GROOM_TRANSFORMATION", label: "Groom transformation",
      requiredAssetTypes: ["BEFORE_AFTER"], formats: ["TEMPLATE_REEL"], why: "..." },
  ],
  trendCategories: ["PETS", "LIFESTYLE"],
  industryKeys: ["petcare", "pet", "grooming"],
  onboardingFields: [...],
  claimPolicy: [{ key: "pet_medical", pattern: "...", kind: "PET_HEALTH", why: "..." }],
  exampleOfferings: [{ name: "Full groom (small breed)", category: "GROOMING", priceMin: 900 }],
};
```

Register it in `registry.ts` and it is live everywhere: onboarding, navigation labels, the
setup editor, opportunity briefs, CTA selection, the conversion dialog and analytics.

**Every value must come from the shared vocabularies** (`CONVERSION_TYPES`, `CTA_TYPES`,
`ASSET_TYPES`, `ATTRIBUTION_DESTINATIONS`, `CONTENT_OBJECTIVES`). `registry.test.ts` fails the
build otherwise. This is what keeps cross-vertical analytics comparable.

## Step 2 — cohort priors (recommended)

Add a key to `COHORT_FORMAT_PRIORS` in `packages/analytics/src/recommendation.ts` so early
recommendations are sensible before any real data exists. These are static constants we author;
they are never derived from another customer's outcomes.

## Step 3 — a proof script (recommended)

Copy `packages/core/src/scripts/restaurant-proof.ts`. It runs the whole loop against real
services with mock providers and prints what actually happened. If it completes with attributed
rupee revenue, the vertical works.

## Step 4 — an integration test (required before beta)

Add the vertical to `packages/core/src/multi-vertical.itest.ts`. Assert the vocabulary, that
the destination is right (a D2C brand must never get a `wa.me` link), and that core does not
crash when vertical-specific brand metadata is missing.

## Step 5 — UI (usually nothing)

Screens read `verticalLabels()`; nothing branches on a vertical name. Build a bespoke editor
only if the vertical genuinely needs more than name/price/category — the salon pack has one at
`/salon`; every other vertical uses the generic offerings editor at `/setup`.

## Step 6 — declare status honestly

| Status | Means |
|---|---|
| `PILOT_READY` | Real businesses are live on it and the operating loop is proven |
| `BETA` | The full loop runs end to end; no real customer has run it yet |
| `ARCHITECTURE_READY` | Configuration and fixtures exist and tests pass; the loop has not been run for a real business |
| `COMING_SOON` | The pack is declared; treat as unproven |

Today only `SALON` is `PILOT_READY`. `RESTAURANT` is `BETA` on the strength of a proof script and
integration tests — **not** because a restaurant has used it.

## What must never be duplicated

Copying any of these into a vertical is a defect:

- Trend scoring and curation
- The creative router, generation pipeline and render path
- Tracking links, click capture, the `GOS-XXXX` reference and touch attribution
- Lead, conversion and revenue recording (`recordBrandConversion` is the only path)
- `ContentPerformanceRecord` writes and the learning loop
- Credits, billing, quotas and premium-second metering
- Claim safety (extend `claimPolicy`; never fork the checker)
- Tenancy and permissions

## Why attribution stays generic

Attribution only ever needs: a tracked link, a click, an identity hint (visitor cookie or quoted
reference), and an amount. None of those are vertical concepts. The vertical decides only *where
the link points* and *what the outcome is called*.

## Why learning stays generic

The learning loop reads `ContentPerformanceRecord` rows and ranks candidates. Vertical is one
dimension among city, language, format and hook. A new vertical starts on authored priors and
accumulates its own evidence without any engine change.
