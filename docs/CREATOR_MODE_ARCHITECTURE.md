# Creator Mode architecture

How GrowthOS serves two audiences without becoming two applications.

## The decision

GrowthOS has one content engine and two **product modes**. A business succeeds when content
produces enquiries, bookings and rupees. A creator succeeds when it produces reach, engagement and
audience. Everything between those two ends — trends, ideas, storyboard, generation, media,
export — is the same machinery.

`Brand.mode: ProductMode` (`BUSINESS` | `CREATOR`), defaulting to `BUSINESS` so every row that
existed before this change keeps the behaviour it had.

## Why mode is not another vertical

The obvious-looking option was an eighth entry in the vertical registry: `CREATOR` alongside
`SALON`, `RESTAURANT`, `D2C`. It is wrong, and the reason is visible in `VerticalDefinition`
itself. A vertical supplies:

| Field | What it answers |
|---|---|
| `offeringLabel` | what this business calls the thing it sells |
| `offeringCategories` | how that catalogue is organised |
| `conversionTypes` | what counts as a conversion |
| `ctas` | which call to action to use |
| `attributionDestinations` | where a tracked CTA lands |

Every one of those is a question about **selling**. A creator has no answer to any of them, so
`CREATOR` as a vertical would be a row whose every meaningful column is null, and every consumer
of the registry would need a special case for the one entry that does not behave like the others.

Mode is orthogonal to vertical. A business has a vertical; a creator does not (it stays `OTHER`,
the registry's own answer for "no pack describes you").

## What is shared, and what is not

**SHARED — used unchanged in both modes**

- Trend ingestion, scoring and `TrendBrandScore`
- `BrandBrain` — voice, tone, languages, audiences, banned words, safety rules
- `ContentOpportunity` and the ranking that produces it
- `ContentItem`, `ContentVersion`, `MediaAsset`, `Generation`
- `CreativeRouter`, the reel blueprint, premium-second planning
- Rendering, localisation, export, `Publication`
- `ContentPerformanceRecord` and the whole performance pipeline
- Provenance (`DataSourceClass`), claim safety, the legal gate
- Credits, premium-second budget, jobs, audit, RBAC

**BUSINESS_ONLY**

- `Offering`, `Lead`, `Conversion`, `RevenueEvent`, `AttributionTouch`
- Revenue attribution, ROI, the customers and revenue surfaces
- Vertical packs, WhatsApp booking references, conversion vocabulary

**CREATOR_ONLY**

- `CreatorProfile` (1:1 with Brand, sits beside `BrandBrain` rather than replacing it)
- `ContentPillar`
- Creator niches, goals, posting rhythm
- `followersGained` / `subscribersGained` on the performance record
- Manual metric entry
- Creator navigation, Home, Performance and Profile surfaces

## Schema additions

Deliberately small. Notably absent is a second Content, Version, Generation, Media or Publication
table — those semantics are already shared, and duplicating them is exactly how a product becomes
two applications wearing one name.

```prisma
enum ProductMode { BUSINESS CREATOR }

model Brand          { mode ProductMode @default(BUSINESS) ... }
model OnboardingDraft{ mode ProductMode @default(BUSINESS) ... }
model CreatorProfile { brandId @unique, niche, platforms, goals, rhythm, style ... }
model ContentPillar  { brandId, key, name, description, priority, active }

model ContentOpportunity      { contentPillarId String?  destination String? }
model ContentPerformanceRecord{ followersGained Int  subscribersGained Int  contentPillar String? }
model PostMetricSnapshot      { subscribersGained Int }

enum PlanKey { ... CREATOR_FREE CREATOR CREATOR_PRO }
```

`ContentPillar` is the creator counterpart to `Offering` — it tells the recommender what this
account is *about* — but nothing in it is sold, priced or booked, and Creator UI never calls it a
service.

## Where the modes actually diverge in code

Four places. Everything else reads mode as data.

1. **`packages/core/src/opportunity-mode.ts`** — resolves the model prompt, the pillar assignment
   and the phrasing of the recommendation reason into plain data, once, before generation runs.
   `opportunities.ts` itself has no mode branch.
2. **`apps/web/src/app/app/b/[brandId]/page.tsx`** — Home renders `CreatorHome` or the business
   dashboard. Not the business dashboard with tiles hidden: a creator has no revenue, leads or
   bookings, so three quarters of it would be blank.
3. **`apps/web/src/app/app/b/[brandId]/analytics/page.tsx`** — Performance renders audience
   metrics or business metrics, for the same reason.
4. **`shell.tsx` `navFor(mode)`** — a nav table per mode, not conditionals inside JSX.

Plus one label map (`storyboard.tsx`) and one step list (`onboarding.ts`). That is the whole
surface area of the second mode.

## Onboarding

`ONBOARDING_STEPS` gained `mode`, `niche`, `platforms`, `goals` and `pillars`. Two ordered lists
decide which a given user sees:

```
BUSINESS: mode → vertical → basics → location → offerings → audience → conversion → style → assets → review
CREATOR:  mode → niche → basics → platforms → audience → goals → pillars → style → assets → review
```

Five steps shared, five different — an honest ratio. Both have to say who they are talking to, how
it should sound and what footage they have; only one of them has a price list.

The step after the current one is read off the draft the **server** just saved, never off local
state. Choosing a mode rewrites the whole step list, and computing the target beforehand meant
tapping "I create content" then Continue quickly enough sent the creator into the business flow.

## Permissions

Two additions to the existing matrix, not a second RBAC model:

- `pillar:manage` — the creator counterpart to `offering:manage`
- `performance:record` — the creator counterpart to `revenue:manage`

Both granted to `EDITOR`; reads are already covered by `brand:read` and `analytics:read`.

## Entitlements

Two meters, deliberately not one. `finishedContentPerMonth` counts finished pieces;
`premiumSecondsPerMonth` counts generated video inside them. `CREATOR` allows twenty finished
Reels and fifteen premium seconds, because one premium second costs roughly eleven times what a
whole reel from the creator's own footage does.

Both new meters are `null` on every Business plan, and the guards return early on `null` — so a
Business organization takes exactly the code path it took before Creator Mode existed.

## What was deliberately not built

Agency Mode (§42), a hybrid mode, a brand-deal marketplace (§41), Meta OAuth (§40), niche-specific
backend architecture (§6), and creator monetisation. The architecture does not preclude them; none
of them is Creator MVP.

See also: [CREATOR_PRODUCT_SPEC.md](CREATOR_PRODUCT_SPEC.md),
[CREATOR_SUBSCRIPTION_MODEL.md](CREATOR_SUBSCRIPTION_MODEL.md),
[CREATOR_METRICS.md](CREATOR_METRICS.md), [CREATOR_PILOT_RUNBOOK.md](CREATOR_PILOT_RUNBOOK.md).
