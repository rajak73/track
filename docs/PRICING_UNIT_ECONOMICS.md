# Pricing unit economics

What a plan can afford to promise, and why the answer depends far more on premium AI seconds than
on the number of reels.

Run it yourself: `pnpm cost:model`. Every figure below comes from that script, which reads the same
pricing catalogue the runtime uses.

> **Modelled, not measured.** No provider credential exists, so no paid generation has been
> performed. Anthropic token rates are published; fal.ai and Sarvam rates are our own estimates and
> are labelled `estimate` in the catalogue. The moment a key exists, run
> `pnpm smoke:provider:fal` and `pnpm smoke:provider:llm`, then re-run `pnpm cost:model` and replace
> the estimates with billed fact. **Do not quote these numbers to anyone as invoiced cost.**

---

## The one number that decides everything

| Unit | Cost |
|---|---:|
| Fixed, per salon per month | ₹7 |
| **One finished reel built from her own footage** | **₹4** |
| **One second of premium AI video** | **₹8.4** |

A five-second premium hook costs ₹42 — **eleven times the whole rest of the reel.**

This is the entire pricing problem in one line. A reel is cheap. Generated footage is not. Any plan
that sells "reels" without saying how much premium video is included is selling an unbounded cost.

## Media/AI gross margin by price and volume

Before any support labour. Negative means the plan does not cover its own providers.

### Her own footage only — no premium AI

| Price | 4 | 8 | 10 | 15 | 20 | 30 | 50 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| ₹999 | 98% | 96% | 95% | 93% | 92% | 88% | 80% |
| ₹1,499 | 99% | 97% | 97% | 96% | 94% | 92% | 87% |
| ₹1,999 | 99% | 98% | 98% | 97% | 96% | 94% | 90% |
| ₹2,499 | 99% | 98% | 98% | 97% | 97% | 95% | 92% |
| ₹4,999 | 100% | 99% | 99% | 99% | 98% | 98% | 96% |
| ₹5,999 | 100% | 99% | 99% | 99% | 99% | 98% | 97% |

**Every price survives every volume.** Fifty reels a month on ₹999 is 80% margin.

### 3 seconds of premium AI per reel

| Price | 4 | 8 | 10 | 15 | 20 | 30 | 50 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| ₹999 | 88% | 76% | 70% | 56% | 41% | 12% | **−46%** |
| ₹1,499 | 92% | 84% | 80% | 70% | 61% | 41% | 3% |
| ₹1,999 | 94% | 88% | 85% | 78% | 71% | 56% | 27% |
| ₹2,499 | 95% | 90% | 88% | 82% | 76% | 65% | 42% |
| ₹4,999 | 98% | 95% | 94% | 91% | 88% | 82% | 71% |
| ₹5,999 | 98% | 96% | 95% | 93% | 90% | 85% | 76% |

### 5 seconds of premium AI per reel

| Price | 4 | 8 | 10 | 15 | 20 | 30 | 50 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| ₹999 | 81% | 63% | 53% | 30% | 8% | **−38%** | **−130%** |
| ₹1,499 | 87% | 75% | 69% | 54% | 38% | 8% | **−54%** |
| ₹1,999 | 90% | 81% | 77% | 65% | 54% | 31% | **−15%** |
| ₹2,499 | 92% | 85% | 81% | 72% | 63% | 45% | 8% |
| ₹4,999 | 96% | 93% | 91% | 86% | 82% | 72% | 54% |
| ₹5,999 | 97% | 94% | 92% | 88% | 85% | 77% | 62% |

Read down the ₹1,499 column: it goes from 87% at four reels to −54% at fifty. **Nothing about the
reel count changed the writing or the rendering — the premium seconds did all of that.**

## The answer to "is ₹1,499 sustainable for 50 reels?"

**It depends entirely on the premium allowance, and that is the point.**

| Premium policy at 50 reels/month | ₹1,499 margin |
|---|---:|
| Her own footage only | **87%** |
| ~29 premium seconds/month total | **70%** |
| 3s per reel (150s) | 3% |
| 5s per reel (250s) | −54% |

So the honest answer is: **₹1,499 supports 50 finished reels comfortably, and about 29 seconds of
premium AI per month.** That is roughly six reels with a five-second hook; the other forty-four are
built from her own photos, which is what the creative router prefers anyway.

The unsustainable promise was never "50 reels". It was "50 reels each with generated footage".

## What each price can carry, at 70% media/AI gross margin

| Price | Finished reels (own footage) | Premium AI seconds/month |
|---:|---:|---:|
| ₹999 | 45 | 13 |
| ₹1,499 | 68 | 21 |
| ₹1,999 | 91 | 28 |
| ₹2,499 | 114 | 35 |
| ₹4,999 | 230 | 71 |
| ₹5,999 | 277 | 85 |

These are the extremes of a trade-off, not a bundle: the script splits the budget 60/40 between the
two levers. Spend the whole budget on one and you get roughly 75 reels *or* 53 premium seconds at
₹1,499. **Sell a bundle inside this envelope, not at its edge** — support labour is not in these
numbers.

## Recommended plan shape — a founder decision, not a code change

Two allowances, priced separately, because they are two goods with an eleven-fold cost difference:

```
FINISHED CONTENT ALLOWANCE      e.g. 10 reels/month
PREMIUM AI VIDEO SECONDS        e.g. 40 seconds/month
```

Forty premium seconds is eight reels with a five-second hook, or thirteen with three seconds, or
one long cinematic piece. She chooses; the cost is bounded either way.

Why this shape:

- **It matches how the cost actually behaves.** One number cannot describe two goods that differ by
  11×.
- **The product already enforces it.** The premium-second allowance is metered per period, the
  ceiling per render is capped at 15 seconds by config validation, and purchased packs are a
  durable balance that survives a plan change.
- **The router already prefers her own footage**, so most reels consume no premium seconds at all.
  A plan that only counted reels would charge her for a lever she was not pulling.
- **Running out is a good failure.** She hits the premium allowance and is offered a top-up, rather
  than us discovering the overspend on an invoice.

### What still needs deciding

These are business decisions with no right answer in code. They are listed in
[FOUNDER_ACTIONS_REQUIRED.md](FOUNDER_ACTIONS_REQUIRED.md).

| Decision | Note |
|---|---|
| Finished-reel allowance per plan | The cheap lever. Be generous |
| Premium-second allowance per plan | The expensive lever. This is the real price |
| Price of an extra reel | Marginal cost ₹4 |
| Price of extra premium seconds | Marginal cost ₹8.4/s |
| Do unused reels roll over? | Recommend no — it is an allowance, not a balance |
| Do unused premium seconds roll over? | Recommend no for the **plan allowance** |
| Do **purchased** premium seconds expire? | **Recommend never.** They are already durable in code, and expiring paid-for seconds is the defect that was fixed |

**No plan values have been changed in code.** `PLANS` in `packages/shared/src/plans.ts` still holds
the current test configuration. Changing them is a deliberate act once these decisions are made.

## Capacity

Standard mix — 8 reels, 5 premium seconds each — per month.

| Salons | Reels | Premium seconds | AI/media COGS | Fixed infra | Total |
|---:|---:|---:|---:|---:|---:|
| 5 | 40 | 200 | ₹1,870 | ₹3,500 | ₹5,370 |
| 10 | 80 | 400 | ₹3,740 | ₹3,500 | ₹7,240 |
| 20 | 160 | 800 | ₹7,480 | ₹3,500 | ₹10,980 |
| 50 | 400 | 2,000 | ₹18,700 | ₹3,500 | ₹22,200 |
| 100 | 800 | 4,000 | ₹37,400 | ₹3,500 | ₹40,900 |

Fixed infrastructure is flat to roughly 100 salons. **Support labour is deliberately absent** — it
is an input you set, and at these prices it is the difference between a business and a hobby. At
₹1,499 with an hour of support per salon per month, labour is ₹400 against ₹374 of providers: the
larger cost is the founder's time, not the AI.
