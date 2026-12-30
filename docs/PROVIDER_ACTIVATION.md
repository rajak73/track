# Provider activation

How to switch each external provider from mock to real, and how to prove it worked.

The design goal this document exists to keep honest: **activating a provider is a configuration
change, not a code change.** If you find yourself editing source to turn something on, that is a
defect — say so rather than working around it.

---

## Current state

Every provider is unconfigured. `pnpm run doctor` prints the live version of this table; the smoke
harness prints the same truth per credential.

| Provider | State | What runs instead |
|---|---|---|
| Object storage | `NOT_CONFIGURED` → local disk | `LocalStorageDriver`, signed via HMAC |
| Transactional email | `NOT_CONFIGURED` | Reset links shown on screen in development only |
| LLM | `MOCK` | Deterministic, brand-aware template text |
| fal.ai video/image | `MOCK` | Reel built from the business's own photos; no premium seconds charged |
| YouTube trends | `NOT_CONFIGURED` | 24 curated `SYNTHETIC` demo trends |
| Razorpay | `MOCK` | Mock checkout; manual revenue stays `USER_SUPPLIED` |
| Sarvam | `MOCK` | Deterministic audio |
| Meta / Instagram | `BLOCKED_EXTERNAL` | Export-first publishing |
| WhatsApp **click attribution** | **`LIVE`** | — this is real today and needs no credential |
| WhatsApp Cloud messaging | `MOCK` | Digests are recorded, not sent |

## The smoke harness

```
pnpm smoke:providers            # every target whose credentials exist
pnpm smoke:provider:storage
pnpm smoke:provider:llm
pnpm smoke:provider:fal         # ONE 3–5s clip, hard-capped
pnpm smoke:provider:email       # needs SMOKE_EMAIL_TO
pnpm smoke:provider:youtube
pnpm smoke:provider:razorpay    # refuses live keys
pnpm smoke:provider:sarvam
```

Rules these obey, and must keep obeying:

- **Not in CI, not in `pnpm verify`.** Normal verification must never depend on a paid provider.
- **Opt in per provider.** A target with no credentials prints `SKIPPED` and the exact keys it
  wanted. It never guesses, never falls back to a mock and calls that a pass.
- **Through the product's own abstraction.** Never a bespoke HTTP call — a green result has to
  mean the product works, not that the script does.
- **Bounded spend.** fal is one clip of four seconds and refuses anything estimated above $1. The
  LLM prompt is two hooks. Every run prints the total spent.
- **No secret is ever printed** — only `CONFIGURED` / `NOT_CONFIGURED`.

## 1. Object storage — do this first

Media portability already works: `MediaAsset` stores a `storageKey`, and URLs are resolved at the
edge of the server, so nothing in the database changes when the driver does.

```
STORAGE_DRIVER=s3
S3_BUCKET=…
S3_ACCESS_KEY_ID=…
S3_SECRET_ACCESS_KEY=…
S3_ENDPOINT=…          # required for Cloudflare R2
S3_REGION=auto         # R2
S3_PUBLIC_URL=…        # optional CDN base; without it private media is proxied via /media
```

All three of bucket, key and secret, or none: half a set makes `getStorage()` silently return the
local-disk driver, and the config guard blocks a production-like boot rather than let that happen.

`pnpm smoke:provider:storage` writes an object, reads it back, `HEAD`s it, signs a URL, fetches
that URL over the network, **checks the object is not readable without the signature**, deletes it
and confirms it is gone. A publicly readable bucket is reported as a failure: customer media must
not be world-readable.

## 2. Transactional email

```
EMAIL_FROM="GrowthOS <hello@yourdomain.in>"    # a verified sender
RESEND_API_KEY=…            # or POSTMARK_API_KEY
SMOKE_EMAIL_TO=you@…        # only for the smoke test
```

Both halves or neither. A key without `EMAIL_FROM` is rejected by every provider, and the product
reports the channel as unconfigured rather than telling an owner to check her inbox.

SMTP is deliberately unsupported. Supporting it means a new dependency; half-supporting it means
dropping messages silently, which is the exact failure this module exists to prevent.

## 3. Language model

```
ANTHROPIC_API_KEY=…     # preferred
# or OPENAI_API_KEY=…
AI_PROVIDER=auto        # auto | anthropic | openai | mock
```

`pnpm smoke:provider:llm` proves the adapter, the JSON schema contract and the retry policy with a
two-hook prompt. It does **not** judge quality — an HTTP 200 is not activation. Quality is judged
by generating against a controlled salon fixture and reading the output for brand fit, language,
claim safety, and whether it invented an offer or a price. Do that before a real customer sees a
word of it.

## 4. fal.ai — premium video and images

```
FAL_KEY=…
VIDEO_MODEL=…                       # model id is configuration, never a literal in business logic
VIDEO_COST_PER_SECOND_USD=…         # overrides the known price
MAX_PREMIUM_SECONDS_PER_RENDER=10   # hard ceiling, capped at 15 by config validation
MAX_PREMIUM_COST_PER_RENDER=1.5     # hard ceiling in USD
```

The strategy is hybrid: a 30-second reel is **three to five premium seconds** over the business's
own photos, templates, captions and voice. It is not thirty seconds of generated video, and the
ceilings above exist so an ordinary request cannot accidentally become one — roughly six times the
intended cost per reel. `MAX_PREMIUM_SECONDS_PER_RENDER` is refused above 15 for that reason.

Three billing behaviours must hold, and are covered by integration tests:

- premium generation succeeds → the premium seconds actually used are charged;
- premium generation falls back → **nothing** is charged for footage no provider produced;
- the client stops waiting (`STILL_RUNNING`) → polling or retrying does not charge twice.

## 5. YouTube trend ingestion

```
YOUTUBE_API_KEY=…
```

Real evidence and curated trends coexist on purpose. Do not downgrade curated entries because API
data arrived — a curated trend carries a checkable source, a curator and a written reason, which is
a stronger claim than a metric, not a weaker one. Do not synthesise city-level precision the API
does not support.

## 6. Razorpay — test mode only

```
RAZORPAY_KEY_ID=rzp_test_…
RAZORPAY_KEY_SECRET=…
RAZORPAY_WEBHOOK_SECRET=…
```

All three: without the webhook secret, verified revenue would be indistinguishable from a forged
one, so the config guard blocks a production-like boot. `PAYMENT_MODE` resolves `LIVE` from an
`rzp_live_` prefix, and live keys are refused outside production. The smoke test refuses to run
against live keys at all.

Manual payment stays first-class. UPI, card, cash and "other" remain how a pilot salon actually
gets paid; their provenance is `USER_SUPPLIED`, and a Razorpay-verified payment carries a stronger
class. Neither pretends to be the other.

## 7. Sarvam — Indic speech and translation

```
SARVAM_API_KEY=…
```

Test what exists — Hindi TTS and translation — and judge the audio by listening to it. Do not build
a localization system around it.

## 8. Meta and WhatsApp Cloud

Both are `BLOCKED_EXTERNAL`, and neither blocks a pilot. See
[FOUNDER_ACTIONS_REQUIRED.md](FOUNDER_ACTIONS_REQUIRED.md) for the approval work, and
[REALITY_MATRIX.md](REALITY_MATRIX.md) for exactly what is and is not real.

Beyond credentials, there is no OAuth consent flow in this codebase for either platform. That is
engineering work that follows a credential, not something a key alone switches on. Connections says
so rather than offering a button that creates a demo account.

**WhatsApp click attribution is not WhatsApp Cloud messaging.** A tracked link is our own redirect
to `wa.me`, recorded before the customer reaches WhatsApp. It is live today and needs nothing.
