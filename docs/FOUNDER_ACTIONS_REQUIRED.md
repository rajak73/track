# Founder actions required

## Updated after the provider-activation phase

The product side of the pilot is done, and so is the machinery for switching providers on:
activation is a key plus one command, with a smoke target per provider that proves the product
works rather than that the key is well-formed. See
[PROVIDER_ACTIVATION.md](PROVIDER_ACTIVATION.md).

**No provider credential exists in this repository.** Nothing below is engineering work.

### Read this as three separate columns

| Kind | What it means | Who |
|---|---|---|
| **ENGINEERING COMPLETE** | Built, tested, waiting on something else | done |
| **FOUNDER ACTION** | An account, a card, a credential, a hosting decision | you |
| **LEGAL / COUNSEL ACTION** | A qualified person's judgement, which no operator can substitute | counsel |

| Item | Kind | Status |
|---|---|---|
| Provider adapters, smoke tests, cost guards | ENGINEERING COMPLETE | done |
| Config validation, health probes, queue resilience | ENGINEERING COMPLETE | done |
| Pilot activation gate and cockpit | ENGINEERING COMPLETE | done |
| Export-first customer journey | ENGINEERING COMPLETE | done |
| API keys (LLM, fal.ai, Sarvam, YouTube) | FOUNDER ACTION | not started |
| Object storage account (R2 or S3) | FOUNDER ACTION | not started |
| Transactional email account + verified sender | FOUNDER ACTION | not started |
| Razorpay test keys | FOUNDER ACTION | not started |
| Hosting account for staging | FOUNDER ACTION | not started |
| Meta App Review submission | FOUNDER ACTION | not started |
| Instagram OAuth consent flow | ENGINEERING, blocked on the credential above | not started |
| Privacy notice, cookie notice, lawful basis | LEGAL / COUNSEL ACTION | drafts only |
| Retention policy, DPR process, pilot agreement | LEGAL / COUNSEL ACTION | drafts only |

Nothing in the last two rows can be approved by an engineer or an operator, and the code will not
let them try: marking an artefact `APPROVED_BY_OPERATOR` does not open the gate.

In rough order of what unblocks the most:

### 1. Legal sign-off (blocks every real customer)
Counsel must approve the privacy notice, cookie notice, lawful-basis decision, retention policy,
data-principal-request process and pilot agreement. The gate that enforces this is now real: lead,
conversion, payment and both public webhooks refuse to store a real business's data until those
artefacts are approved by a named counsel. No operator can self-approve — that is deliberate.

### 2. A transactional email provider
Without one, a pilot customer who forgets her password cannot recover her account on her own. The
sender is built and waiting; the product refuses to pretend an email was sent, so today an operator
would have to reset it by hand.

Set **both** halves: `EMAIL_FROM` (a verified sender, e.g. `GrowthOS <hello@yourdomain.in>`) and
one of `RESEND_API_KEY` or `POSTMARK_API_KEY`. A key without a sender address sends nothing, so the
product reports the channel as unconfigured rather than claiming a link went out. SMTP is not
supported — adding it would mean a new dependency, and half-supporting it would mean dropping
messages silently.

### 3. An LLM key
`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`. Until then all copy is deterministic mock text: brand-aware
but template-shaped. The loop is real; the creative input is not.

### 4. Meta App Review (Instagram publishing)
Blocked externally. Export-first publishing works today and keeps identical attribution, so this
is an improvement rather than a blocker — but it is the one thing a customer will ask about.

Note that App Review is not the only gap: there is no OAuth consent flow in this codebase for
either platform. Connections now says so plainly instead of offering "Continue with OAuth" and
creating a demo account. When a credential arrives, the consent flow is the engineering work that
follows it.

### 5. A staging host
Config, environment documentation and a smoke script are ready (docs/STAGING_SETUP.md). No hosting
account exists.

### 6. Optional, in value order
`FAL_KEY` (premium video — the reel is built from the business's own photos without it, and no
premium seconds are charged), object storage credentials (local disk does not survive a restart),
Razorpay test keys, `YOUTUBE_API_KEY` (live trend ingestion; curated trends work today).

### One product decision that is yours
An EDITOR — the default role for the first teammate an owner invites — cannot edit the service menu
or the Brand Brain, because those need `brand:update`, which only OWNER and ADMIN hold. The screens
now match that rule instead of showing a form that always failed to save. If a salon manager should
be able to maintain the menu, the fix is to widen the role, not the screen: say so and it is a
one-line change in `packages/shared/src/permissions.ts`.

### What does NOT need you
The customer journey itself. Signup, password reset, setting up a business, ideas, approval,
editing, cost-before-spend, export, tracking, leads, booking, payment and per-content ROI all work
without a single credential — see docs/CUSTOMER_JOURNEY.md and docs/ONBOARDING_ARCHITECTURE.md.
