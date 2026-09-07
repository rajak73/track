# Founder actions required

## Updated after the pilot UX phase

The product side of the pilot is now largely done. What remains is almost entirely things only a
human can obtain or decide. In rough order of what unblocks the most:

### 1. Legal sign-off (blocks every real customer)
Counsel must approve the privacy notice, cookie notice, lawful-basis decision, retention policy,
data-principal-request process and pilot agreement. The gate that enforces this is now real: lead,
conversion, payment and both public webhooks refuse to store a real business's data until those
artefacts are approved by a named counsel. No operator can self-approve — that is deliberate.

### 2. A transactional email provider
Without one, a pilot customer who forgets her password cannot recover her account on her own. The
product refuses to pretend an email was sent, so today an operator would have to reset it by hand.
Any of `RESEND_API_KEY`, `SMTP_URL` or `POSTMARK_API_KEY` closes this.

### 3. An LLM key
`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`. Until then all copy is deterministic mock text: brand-aware
but template-shaped. The loop is real; the creative input is not.

### 4. Meta App Review (Instagram publishing)
Blocked externally. Export-first publishing works today and keeps identical attribution, so this
is an improvement rather than a blocker — but it is the one thing a customer will ask about.

### 5. A staging host
Config, environment documentation and a smoke script are ready (docs/STAGING_SETUP.md). No hosting
account exists.

### 6. Optional, in value order
`FAL_KEY` (premium video — the reel is built from the business's own photos without it, and no
premium seconds are charged), object storage credentials (local disk does not survive a restart),
Razorpay test keys, `YOUTUBE_API_KEY` (live trend ingestion; curated trends work today).

### What does NOT need you
The customer journey itself. Signup, password reset, ideas, approval, editing, cost-before-spend,
export, tracking, leads, booking, payment and ROI all work without a single credential — see
docs/CUSTOMER_JOURNEY.md. The remaining code gaps are onboarding field collection and a
per-content ROI view; both are engineering work, not decisions for you.
