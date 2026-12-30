# Founder credential checklist

Everything Raja has to obtain, in the order that unblocks the most. Nothing on this list is
engineering work — the adapters, the smoke tests and the cost guards are built and waiting.

**Current state: no external provider credential exists.** Verified against `.env` and the shell
environment; commented placeholders in `.env.example` are not credentials.

The test after each one is always the same shape: set the variables, run the smoke target, and
only then call it activated. A key that parses is not a working provider.

---

## Required for the export-first pilot

Five things. Everything else on this page can wait.

### 1. Object storage — Cloudflare R2 (recommended) or AWS S3

| | |
|---|---|
| **Variables** | `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT` (R2), `S3_REGION=auto` (R2) |
| **Where** | dash.cloudflare.com → R2 → Create bucket → Manage API tokens → Object Read & Write |
| **Mode** | Live. There is no sandbox for storage |
| **Scopes** | Object Read & Write on that one bucket. Not account-wide |
| **Card needed** | Yes, but R2 has a free tier (10 GB storage, no egress fee) that a pilot will not exceed |
| **Cost risk** | ~₹12/salon/month at pilot volume. Very low |
| **Bucket policy** | **Private.** The smoke test fails the run if the bucket serves objects without a signature — customer media must not be world-readable |
| **Required for pilot** | **Yes.** Without it media lives on the container's local disk and does not survive a restart. The boot guard refuses a staging or production start on local disk |
| **Prove it** | `pnpm smoke:provider:storage` |

### 2. A staging host

| | |
|---|---|
| **What** | Somewhere to run two processes (web, worker), plus managed Postgres and Redis |
| **Where** | Railway, Render or Fly.io are all adequate at this size |
| **Card needed** | Yes |
| **Cost risk** | ~₹3,500/month all-in, flat until roughly 100 salons |
| **Required for pilot** | **Yes.** A salon cannot log into a laptop |
| **Prove it** | `pnpm smoke:staging` against the deployed URL, then `pnpm check:queue` |

Staging must have its **own** Postgres and Redis. Never point it at a database that will hold real
customer data. See [STAGING_SETUP.md](STAGING_SETUP.md) for the exact variables — note that
staging is judged by production rules, so Redis, object storage and `DEMO_MODE=false` are all
mandatory, not optional.

### 3. A language model — Anthropic (preferred) or OpenAI

| | |
|---|---|
| **Variables** | `ANTHROPIC_API_KEY`, or `OPENAI_API_KEY`. Optionally `AI_PROVIDER=auto\|anthropic\|openai\|mock` |
| **Where** | console.anthropic.com → API keys |
| **Mode** | Live. Set a spend limit on the account |
| **Card needed** | Yes, prepaid credit is enough |
| **Cost risk** | ~₹40/salon/month modelled — the smallest AI line by a wide margin |
| **Required for pilot** | **Yes**, if the salon is paying for content. Without it every hook, script and caption is deterministic template text. The loop works; the writing is not a model's |
| **Prove it** | `pnpm smoke:provider:llm`, then read the output against a real salon fixture — see [PROVIDER_ACTIVATION.md](PROVIDER_ACTIVATION.md) §3. **An HTTP 200 is not activation.** |

### 4. Transactional email — Resend (recommended) or Postmark

| | |
|---|---|
| **Variables** | `EMAIL_FROM` **and** `RESEND_API_KEY` (or `POSTMARK_API_KEY`) |
| **Where** | resend.com → add and verify a domain → API keys |
| **Mode** | Live. Resend's free tier covers a pilot |
| **Scopes** | Sending only |
| **Card needed** | No, at pilot volume |
| **Cost risk** | Effectively zero |
| **Required for pilot** | **Yes.** Without it a salon who forgets her password cannot recover her account — you are her only route back in |
| **Prove it** | `SMOKE_EMAIL_TO=you@… pnpm smoke:provider:email` |

Both halves or neither. An API key without a verified sender is rejected by every provider, and the
product reports the channel as unconfigured rather than telling her to check her inbox. SMTP is
deliberately unsupported.

### 5. fal.ai — only if premium video is part of what she is paying for

| | |
|---|---|
| **Variables** | `FAL_KEY`. Optionally `VIDEO_MODEL`, `VIDEO_COST_PER_SECOND_USD`, `MAX_PREMIUM_SECONDS_PER_RENDER`, `MAX_PREMIUM_COST_PER_RENDER` |
| **Where** | fal.ai → dashboard → keys |
| **Mode** | Live, pay as you go |
| **Card needed** | Yes |
| **Cost risk** | **The largest line by far — roughly 84% of AI/media COGS.** Read [PRICING_UNIT_ECONOMICS.md](PRICING_UNIT_ECONOMICS.md) before turning this on |
| **Required for pilot** | **Only if you are selling premium footage.** Without it reels are built from the salon's own photos, no premium seconds are charged, and the creative says so. That is a legitimate product |
| **Prove it** | `pnpm smoke:provider:fal` — one four-second clip, refuses anything estimated over $1 |

Set `MAX_PREMIUM_SECONDS_PER_RENDER` deliberately. It is capped at 15 by config validation because a
thirty-second generative reel is roughly six times the intended cost per reel.

---

## Optional — for later automation, not for the pilot

| Provider | Variables | What it buys | Why it can wait |
|---|---|---|---|
| **YouTube Data** | `YOUTUBE_API_KEY` | Live India trend ingestion | 24 curated trends already work, and a curated trend carries a checkable source and a written reason — a stronger claim than a metric, not a weaker one |
| **Razorpay** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (**test keys** — `rzp_test_`) | Payments confirm themselves | A pilot salon pays by UPI or cash and you record it. All three keys or none: without the webhook secret, verified revenue is indistinguishable from a forged one |
| **Sarvam** | `SARVAM_API_KEY` | Hindi/Hinglish voiceover and translation | Deterministic audio works; a voiceover is a nice-to-have on a first pilot |
| **Meta / Instagram** | `META_APP_ID`, `META_APP_SECRET` | Automatic publishing | **Not required, and not sufficient.** See below |
| **WhatsApp Cloud** | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` | A daily WhatsApp digest of ideas to approve | She approves in the app instead |

### Meta needs more than a credential

Three separate things, and only the first is a key:

1. **App Review** — Meta's decision, needed for any account you do not control.
2. **An OAuth consent flow that does not exist in this codebase.** No start route, no callback, no
   token exchange. Setting `META_APP_ID` and `META_APP_SECRET` connects nothing. This is
   engineering work that follows a credential.
3. **Media Meta's servers can fetch** — object storage plus a public `APP_URL`.

Do not buy a Meta app expecting publishing to switch on.

### WhatsApp: two different things

**Tracked WhatsApp click attribution is live today and needs no credential.** A tracked link is our
own redirect to `wa.me`, recorded before the customer reaches WhatsApp. WhatsApp *Cloud Messaging*
— us sending her a message — is the thing that needs the token above. A salon does not need Cloud
Messaging to use tracked booking links.

---

## The order to do it in

```
1. Object storage        → pnpm smoke:provider:storage
2. Staging host + DB + Redis  → pnpm smoke:staging && pnpm check:queue
3. Language model        → pnpm smoke:provider:llm  (then READ the output)
4. Email                 → pnpm smoke:provider:email
5. fal.ai, only if selling premium video → pnpm smoke:provider:fal
```

Then `pnpm run doctor` and confirm every provider reads what you expect. Nothing moves to LIVE in
[REALITY_MATRIX.md](REALITY_MATRIX.md) on the strength of a key existing — only on a passing smoke
run.

## What no credential can buy

Counsel approval of the six legal artefacts. The gate is server-side and refuses real customer data
until each is approved by named counsel; an operator marking them approved does not satisfy it and
never will. See [FOUNDER_ACTIONS_REQUIRED.md](FOUNDER_ACTIONS_REQUIRED.md).
