# Creator subscription model

## Two meters, never one

GrowthOS meters two resources that are not interchangeable:

- **Finished content** — pieces the subscriber walked away with
- **Premium AI video seconds** — generated footage inside them

A finished Reel cut from the creator's own footage costs a few rupees. One second of generated
video costs roughly **eleven times** that. A single quota governing both would either bankrupt us
or insult the customer, so a plan may allow twenty finished Reels and only fifteen premium seconds
— and that gap is the design, not an oversight.

## Tiers

Entitlements are real and enforced. **Prices are a working hypothesis awaiting founder sign-off**
(`PRICING_IS_PROVISIONAL = true`) and are not published on the public site.

| | Creator Free | Creator | Creator Pro |
|---|---|---|---|
| Price (provisional) | ₹0 | ₹599 | ₹1,499 |
| Finished content / month | 4 | 20 | 50 |
| Premium AI seconds / month | **0** | 15 | 45 |
| Ideas / month | 12 | 60 | 150 |
| History | 30 days | 180 days | full |
| Languages | 1 | 2 | all |
| Creator profiles | 1 | 1 | 3 |

Free gets **zero** premium seconds, not "a little". A free tier that hands out generated video is a
free tier that gets farmed, and premium seconds are the one resource with real per-unit cost.

Free is not crippled elsewhere: twelve ideas, four finished Reels from the creator's own footage
and templates, and a month of history. Paid differentiation comes from volume, history, languages
and premium allowance — never from breaking basic usability.

## No unlimited premium AI

No plan in either mode offers economically unlimited premium video. Enforced by test:

```ts
for (const plan of Object.values(PLANS)) {
  expect(Number.isFinite(plan.premiumSecondsPerMonth)).toBe(true);
}
```

## Business billing is unchanged

Every Business plan has `finishedContentPerMonth: null` and `ideasPerMonth: null`, and both guards
return early on `null`. A Business organization takes exactly the code path it took before Creator
Mode existed — Business is still metered by credits and premium seconds, as it always was.

## Where the numbers live

One table: `packages/shared/src/plans.ts`. Nothing outside it reads a rupee figure — surfaces read
entitlements — so the founder can change any price without touching a component.
