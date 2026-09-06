# Vertical abstraction audit

Every place where GrowthOS assumed its customer was a salon, what it became, and what was
deliberately left alone. Written after auditing `packages/{shared,core,ai,analytics,db}` and
`apps/web` for `salon`, `booking`, `service`, `stylist`.

Status legend: **Fixed** · **Retained** (deliberately salon-scoped, not in core) ·
**Accepted** (data or fixture, not an architectural assumption).

## Fixed

### 1. Brand classification
- **File:** `packages/db/prisma/schema.prisma`, everything reading `Brand.industry`
- **Current assumption:** a free-text `industry` string was the only signal about the business
- **Why salon-specific:** the pilot only ever set `"salon"`, so downstream defaults were tuned for it and nothing else had a definition
- **Desired generic concept:** an explicit `Brand.vertical` resolved to a `VerticalDefinition`
- **Refactor:** added `Brand.vertical`, backfilled from `industry` by CASE in migration `20260906090000_vertical_core`, and made `createBrand` set it via `verticalRegistry.fromIndustry`
- **Status:** Fixed. `industry` is retained as legacy input and mapped by `industryKeys`.

### 2. The service menu
- **File:** `packages/shared/src/salon.ts`, `BrandBrain.services` (JSON)
- **Current assumption:** what a business sells is a salon service list living in brand-brain JSON
- **Why salon-specific:** `SalonService` typed by name/price/duration/category with salon categories
- **Desired generic concept:** an `Offering` — a service, menu item, product or plan
- **Refactor:** new `Offering` table + `packages/core/src/offerings.ts`; migration promotes existing `brain.services` JSON into rows (9 created); `updateSalonProfile` now writes through `setOfferings` so the salon editor and the generic table cannot diverge
- **Status:** Fixed.

### 3. Conversion columns
- **File:** `Conversion.serviceName`, `Conversion.bookingDate`
- **Current assumption:** a conversion is a booking for a service on a date
- **Why salon-specific:** a D2C purchase has no date; a SaaS signup has no service
- **Desired generic concept:** `offeringName`, `offeringId`, `scheduledFor` (null for immediate outcomes)
- **Refactor:** hand-written `ALTER TABLE … RENAME COLUMN` instead of Prisma's proposed DROP/ADD, so the pilot's existing bookings kept their service name and date
- **Status:** Fixed, data-preserving (verified: 5/17 conversions carry an offering, 0 rows lost).

### 4. The only way to record an outcome
- **File:** `packages/core/src/whatsapp-attribution.ts`
- **Current assumption:** `recordSalonBooking` held the reference lookup, lead matching, revenue and performance-sync logic
- **Why salon-specific:** a restaurant could not record an order without reusing a function named, typed and documented as a salon booking
- **Desired generic concept:** `recordBrandConversion(userId, brandId, input)` validating the conversion type against the vertical
- **Refactor:** logic moved to `packages/core/src/conversions.ts`; `recordSalonBooking` is now a delegating wrapper that adds no behaviour and exists only for the pilot's callers
- **Status:** Fixed.

### 5. WhatsApp as the universal destination
- **File:** tracking link creation, CTA generation, export captions
- **Current assumption:** every tracked CTA ends in a `wa.me` link
- **Why salon-specific:** correct for Indian salons; wrong for D2C (store) and SaaS (signup)
- **Desired generic concept:** `BusinessProfile.destinations`, ordered by the vertical's `attributionDestinations`
- **Refactor:** `resolveDestinations()` + `destinationUrl()` in `business-profile.ts`; the prefill verb comes from the vertical, so a restaurant says "place an order"
- **Status:** Fixed. `multi-vertical.itest.ts` asserts D2C and SaaS links never contain `wa.me`.

### 6. Objectives
- **File:** `packages/shared/src/enums.ts`
- **Current assumption:** `CONTENT_OBJECTIVES` was the salon list (BOOKINGS, WALK_INS, …)
- **Why salon-specific:** a restaurant objective (`ORDERS`) failed zod validation
- **Desired generic concept:** a platform-wide objective union from which each vertical selects
- **Refactor:** widened the union; `registry.test.ts` asserts every pack objective is a platform objective
- **Status:** Fixed.

### 7. The learning dataset had no vertical
- **File:** `ContentPerformanceRecord`
- **Current assumption:** city × language × format × hook was enough, because every brand was a salon
- **Why salon-specific:** priors learned from salons would silently be applied to restaurants
- **Desired generic concept:** vertical as a first-class dimension, plus CTA, offering, offering category and conversion type
- **Refactor:** added the columns, backfilled `vertical` from the owning brand, added `@@index([vertical, city, language])`
- **Status:** Fixed.

### 8. Creative patterns assumed before/after
- **File:** `packages/core/src/creative-router.ts`, opportunity briefs
- **Current assumption:** the best format is a transformation reel, because salons have before/after photos
- **Why salon-specific:** a SaaS brand has screen recordings; a restaurant has food shots
- **Desired generic concept:** `creativePatterns` per vertical, each declaring the asset types it needs, filtered by what the brand actually has (`availablePatterns`)
- **Refactor:** router takes `vertical` and `availableAssetTypes` and returns the chosen `pattern`
- **Status:** Fixed.

### 9. Media assets were untyped
- **File:** `MediaAsset`
- **Current assumption:** an asset is a photo; the salon knows what it is
- **Desired generic concept:** `assetType` from a shared vocabulary, with `CONSENT_SENSITIVE_ASSET_TYPES` driving the rights rules
- **Refactor:** added the column and inferred it for existing rows (207/207 typed)
- **Status:** Fixed.

### 10. Claim safety was salon-shaped
- **File:** `packages/shared/src/provenance.ts`
- **Current assumption:** the SUPERLATIVE rule matched `best|#1 + (salon|studio|parlour|spa|clinic)`; the MEDICAL rule's rationale said "salon marketing copy"
- **Why salon-specific:** "Best biryani in Bengaluru" and "#1 growth platform" passed unflagged — a real safety hole for any new vertical
- **Desired generic concept:** noun-agnostic platform rules, plus `ClaimRuleExtension[]` supplied by the vertical pack
- **Refactor:** replaced with two generic patterns (a ranking token, and superlative + noun phrase + "in/of"); vertical-specific regulation now lives in each pack's `claimPolicy`
- **Status:** Fixed, with tests covering restaurant, D2C, fitness and SaaS phrasing.

### 11. Cohort priors keyed by industry
- **File:** `packages/analytics/src/recommendation.ts`
- **Refactor:** `COHORT_FORMAT_PRIORS` keyed by vertical with legacy lowercase industry keys kept as aliases, so a new vertical gets defaults without touching the ranking engine
- **Status:** Fixed. These remain static constants we author — never derived from another customer's data.

### 12. The Leads screen read the salon profile
- **File:** `apps/web/src/app/app/b/[brandId]/leads/page.tsx` and its dialog
- **Current assumption:** the generic Leads page called `getSalonProfile` and passed `SalonService[]` into a "Mark booked" dialog
- **Why salon-specific:** a restaurant would see an empty picker and the word "booking" throughout
- **Desired generic concept:** `getBusinessProfile` + `verticalLabels`
- **Refactor:** renamed to `ConversionFlow`, props are generic offerings and vertical labels; every string ("Mark booked" / "Mark ordered", "Service" / "Menu item") is now resolved from the registry. Test ids unchanged so the salon pilot E2E is unaffected
- **Status:** Fixed.

### 13. The conversion endpoint spoke only salon
- **File:** `apps/web/src/app/api/brands/[brandId]/bookings/route.ts`
- **Refactor:** now calls `recordBrandConversion` and accepts `offeringName`/`scheduledFor`/`conversionType`, with `serviceName`/`bookingDate`/`bookingReference` retained as aliases so existing clients and the pilot E2E keep working
- **Status:** Fixed.

### 14. Setup was always the salon editor
- **File:** `apps/web/src/components/app/shell.tsx` → `/salon`
- **Refactor:** navigation now points at `/setup`, which renders the generic offerings editor; salon brands are redirected to their pack's own richer editor at `/salon`, and non-salon brands hitting `/salon` are redirected back to `/setup`
- **Status:** Fixed. New generic API: `GET/PUT /api/brands/:id/offerings`.

### 15. Pricing copy
- **File:** `packages/shared/src/plans.ts` — the Growth plan's audience read "Salon / serious local SMB"
- **Status:** Fixed → "Serious local business (salon, cafe, studio)".

## Retained deliberately (vertical-scoped, outside core)

| File | What it is | Why it stays |
|---|---|---|
| `packages/shared/src/salon.ts` | `SalonService`, salon categories, `priceLabel` | The salon pack's own types. No core module imports it any more — verified by grep. |
| `packages/core/src/salon-profile.ts` | The salon setup editor's service | Pack-level UI service. It now writes through `setOfferings`, so core reads the generic table. |
| `packages/core/src/whatsapp-attribution.ts` → `recordSalonBooking` | Salon-vocabulary wrapper | Keeps the pilot's callers and tests stable while adding zero logic. |
| `packages/core/src/pilot-kpi.ts`, `pilot-ops.ts` | The salon pilot cockpit and its §14 KPIs | This is the salon pilot programme, not a platform engine. Generalising it now would invent metrics for verticals that have no operator. |
| `apps/web/.../salon/*`, `/api/.../salon-profile` | The salon pack's UI | Explicitly required to stay working unchanged. |
| `packages/core/src/opportunities.ts` | Reads the legacy `brain.assetInventory` JSON | Backward compatibility for pilot brands, so no existing brand loses signal. It imports no salon type and is guarded for absence. |

## Accepted (data, not architecture)

| File | Why it is not leakage |
|---|---|
| `packages/core/src/trends/scoring.ts` | Industry adjacency map covering all verticals; pure data with a safe fallback |
| `packages/core/src/trends/service.ts` | Trend classification prompt lists industries so the model returns a known value; includes restaurant, fitness, d2c, saas |
| `packages/core/src/competitors.ts` | Theme map per industry with a `d2c` fallback; extending it is a data edit |
| `packages/shared/src/constants.ts` | Legacy `INDUSTRIES` list, mapped onto verticals by the registry |
| `packages/ai/src/providers/mock-llm.ts`, `packages/core/src/seed/demo.ts` | Mock output and demo fixtures for the salon pilot |
| `packages/core/src/asset-rights.ts` | A doc comment naming salon before/after; the rule itself keys off `CONSENT_SENSITIVE_ASSET_TYPES` |

## The remaining check

`packages/core/src/multi-vertical.itest.ts` is the regression guard: it drives RESTAURANT, D2C
and SaaS brands through profile → offerings → tracked link → click → conversion → revenue →
performance record, asserts the vocabulary differs and the code path does not, and asserts core
never crashes when salon metadata is absent.
