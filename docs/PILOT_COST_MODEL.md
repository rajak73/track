# Pilot cost model

Run it yourself: `pnpm cost:model`. The script reads the **same** pricing catalogue the runtime
uses (`PROVIDER_PRICING`), so the model and the eventual invoice cannot quietly drift apart.
**No paid generation was performed to produce these numbers** — it is arithmetic over a content
mix, not a load test.

## The modelled month

One salon on the BRD content mix: 12 published pieces — 8 Reels each with a 3–7s premium hook
(modelled at 5s), 3 carousels, 1 image — plus 1.6 preview attempts per published piece
(rejections are real and are counted), captions, Hindi/Hinglish localization, voiceover on the
Reels, and 30 trends classified.

## Provider COGS per salon per month

| Line | ₹ | Basis | Price source |
|---|---:|---|---|
| Scripts and hooks | 22 | 19.2 attempts | published |
| Captions | 6 | 12 pieces | published |
| Localization (hi/hinglish) | 6 | 12 pieces | published |
| Trend classification | 7 | 30 trends | published |
| Images | 5 | 18 images | **estimate** |
| Premium video hooks | 336 | 8 × 5s | **estimate** |
| Voiceover (TTS) | 6 | 8 reels | **estimate** |
| Deterministic render | 2 | 12 pieces | measured |
| Object storage | 12 | ~2 GB | estimate |
| **Total** | **₹402** | | |

**Premium video is 84% of COGS.** Everything else together is under ₹70. That single line is
what the whole hybrid-Reel architecture exists to control, and it is why RULE-01 caps premium
footage at 3–7 seconds of a 30-second Reel.

## At scale

| Salons | Provider COGS / month |
|---:|---:|
| 1 | ₹402 |
| 10 | ₹4,017 |
| 20 | ₹8,035 |
| 100 | ₹40,174 |

Fixed infrastructure — managed Postgres, Redis, two small app instances, object storage — is
roughly **₹3,500/month** and does not move with salon count below 100 brands.

## Unit economics

Support labour is an **input you set**, not something GrowthOS has measured. The default is
60 minutes per salon per month at ₹400/hour; override with
`LABOUR_MIN_PER_SALON` and `LABOUR_INR_PER_HOUR`.

| Price | COGS | Gross (media/AI) | Margin | After 60 min support | Margin |
|---:|---:|---:|---:|---:|---:|
| ₹999 | ₹402 | ₹597 | 60% | ₹197 | 20% |
| ₹1,499 | ₹402 | ₹1,097 | 73% | ₹697 | 47% |
| ₹1,999 | ₹402 | ₹1,597 | 80% | ₹1,197 | 60% |
| ₹2,499 | ₹402 | ₹2,097 | 84% | ₹1,697 | 68% |
| ₹4,999 | ₹402 | ₹4,597 | 92% | ₹4,197 | 84% |
| ₹5,999 | ₹402 | ₹5,597 | 93% | ₹5,197 | 87% |

**₹999 is the price to be careful with.** Media/AI margin still looks healthy at 60%, but a
single hour of support takes it to 20% — ₹197 a month, which does not pay for the conversation
that sells it. The gap between those two columns is the whole argument for keeping support
labour out of COGS.

### The volume that actually moves it

Premium video is 84% of COGS, so content volume — not customer count — is what changes the
picture. At the modelled 5 premium seconds per reel:

| Reels/month | Premium seconds | AI+media COGS | at ₹1,499 | at ₹2,499 | at ₹4,999 |
|---:|---:|---:|---:|---:|---:|
| 10 | 50s | ₹479 | ₹1,020 (68%) | ₹2,020 (81%) | ₹4,520 (90%) |
| 20 | 100s | ₹938 | ₹561 (37%) | ₹1,561 (62%) | ₹4,061 (81%) |
| 50 | 250s | ₹2,315 | **−₹816 (−54%)** | ₹184 (7%) | ₹2,684 (54%) |

**At 50 reels a month, ₹1,499 loses money before anyone has answered a support call**, and
₹2,499 clears 7%. Either cap premium seconds per plan — which the code already does, and the
allowance is the enforcement point — or sell volume at a price that carries it. Do not discover
this from an invoice.

At 20 salons on ₹1,499 with an hour of support each: ₹29,980 revenue − ₹8,035 COGS − ₹3,500
infrastructure = **₹18,445/month before founder time**, and 20 hours of that founder time is
the real cost. The pilot is not a profit exercise; it is an evidence exercise.

## The binding constraint is premium footage, not credits

```
credits          needed ~93   Business grants 700   ->  13% used
premium seconds  needed 40s   Business allows 48s   ->  83% used
```

Eight Reels at 5s consume 83% of the Business plan's monthly premium allowance. One extra Reel,
or a 7s hook instead of 5s, exhausts the month. Two consequences:

1. The plan's premium-second allowance — not its credit grant — is what to watch during the
   pilot, and the billing page already shows it.
2. If salons want more Reels, the answer is a premium-second top-up pack, not more credits.

## What would change these numbers

- **A real fal.ai invoice.** Every video, image and TTS rate above is an estimate. The video
  line is 84% of COGS, so a 2× difference there moves total COGS by ~₹340.
- **A cheaper video model.** `fal-ai/ltx-video` is modelled at $0.02/s against minimax at
  $0.10/s. That alone would take COGS from ₹402 to roughly ₹135.
- **Dropping premium footage entirely.** Deterministic Reels cost ₹66/salon/month all-in. The
  product still works; the hook is simply less cinematic.
- **Prompt size.** Script generation is the largest non-video line and scales with brand-brain
  verbosity.

## Honesty

**Nothing here is a measurement of a real invoice, because no provider credential exists in this
repository.** `pnpm smoke:provider:fal` and `pnpm smoke:provider:llm` are written and waiting;
the moment a key exists, run them, then re-run `pnpm cost:model` and replace the `estimate` rows
in `PROVIDER_PRICING` with billed fact.

Anthropic token rates are published rate-card numbers. fal.ai and Sarvam rates are our own
estimates, labelled `estimate` in the catalogue, and must not be shown to anyone as billed
fact. Render cost is measured on a development machine and will differ on the deployment host.

Read the two margin columns as different kinds of claim. Media/AI COGS is arithmetic over
published and estimated rates and will be roughly right. Support labour is an assumption you
supply, and at the prices above it is the difference between a healthy business and a hobby.
