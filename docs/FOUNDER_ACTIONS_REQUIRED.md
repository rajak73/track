# Founder actions required

Only things **the agent genuinely cannot do**: they need a credential, a human identity, a
payment method, a legal judgement, or an external approval. Everything technical that could be
built without these is already built and verified.

Ordered by what unblocks the pilot soonest.

---

## Before onboarding the first real salon (blocking)

Six drafts now exist under `legal/` to argue with rather than start from — `DRAFT_PRIVACY_NOTICE`,
`DRAFT_COOKIE_NOTICE`, `DRAFT_DATA_RETENTION_POLICY`, `DRAFT_DATA_PRINCIPAL_REQUEST_PROCESS`,
`DRAFT_PILOT_AGREEMENT`, `DRAFT_DATA_PROCESSING_TERMS`. **They are drafts written by an engineer,
not legal advice, and every one is marked "DRAFT — REQUIRES LEGAL REVIEW".** Each `[BRACKETED]`
item is a decision only you or counsel can make. The real-customer gate now refuses to open until
each artefact is recorded as approved by *named counsel* — your own acknowledgement is not enough.

- [ ] **Have counsel review and finalise each draft**, then record it at
      **Admin → Real customer data gate → Legal artefacts** with the reviewing counsel named.

- [ ] **Write and publish a privacy notice.** Must cover salon data, lead/customer personal data,
      the `gos_vid` tracking cookie, and AI processing by third-party providers.
      *Blocks: `LEGAL_REVIEW_CHECKLIST.md` item 2; the real-customer gate cannot be enabled without it.*

- [ ] **Decide the lawful basis for storing salon customers' contact details.** GrowthOS records a
      lead's name and phone entered by salon staff, without consent collected from that customer
      directly. This is a legal question, not a code question.
      *Blocks: item 3.*

- [ ] **Choose retention periods** for each data class in `docs/DATA_PROCESSING_INVENTORY.md`.
      Every value there is currently an engineering assumption marked as such.
      *Blocks: item 5.*

- [ ] **Decide whether a data-principal access/erasure flow is required before the pilot.**
      There is no endpoint today; requests would be handled by manual database work.
      *Blocks: item 6.*

- [ ] **Sign a pilot agreement with each salon** covering term, ₹1,499/₹1,999 price, data rights
      and termination. OD-08 currently defaults to *no* cross-customer data use — confirm or change.
      *Blocks: item 20.*

- [ ] **Decide the cookie-notice position** for the tracked redirect.
      *Blocks: item 19.*

Once these are settled, set `REAL_CUSTOMER_MODE=true` in the deployment, record counsel approval
for all six legal artefacts, and complete the acknowledgements at
**Admin → Real customer data gate**. Until then GrowthOS blocks real customer
personal data for non-demo organizations by design.

---

## To make the product materially better (not blocking)

- [ ] **Provide `ANTHROPIC_API_KEY`.** Biggest single quality jump: copy becomes genuinely
      brand-specific instead of template-shaped. Set a spend cap on the provider dashboard.
      *Setup: `docs/LIVE_PROVIDER_ACTIVATION.md` §1.*

- [ ] **Provide `SARVAM_API_KEY`.** Real Hindi/Hinglish voiceover instead of a silent placeholder track.
      *§7.*

- [ ] **Provide `FAL_KEY`** to turn the 3–7 second premium hook into real generated pixels.
      Start with `MAX_PREMIUM_COST_PER_RENDER=0.4` and verify on a single 3-second render — the
      estimate panel shows cost before you spend anything.
      *§2.*

- [ ] **Provide `YOUTUBE_API_KEY`.** Adds a live trend source alongside curation. Free tier is
      ample (trend ingestion costs 1 quota unit per call).
      *§3.*

- [ ] **Create Razorpay *test* keys** (`rzp_test_…`) and configure the webhook. Verifies the
      payment path end to end without any real charge. **Do not use live keys in development.**
      *§6.*

---

## Infrastructure decisions

- [ ] **Provision object storage** (S3 or Cloudflare R2) and set `STORAGE_DRIVER=s3`. Local disk
      does not survive a container restart and will not scale past one instance. The environment
      audit flags this as a production blocker.

- [ ] **Provision a managed Postgres and Redis** for the pilot deployment, with backups enabled.

- [ ] **Set `TOKEN_ENCRYPTION_KEY`** (32 random bytes, base64) in production. Without it, social
      tokens fall back to a key derived from `AUTH_SECRET`.

---

## Optional / later

- [ ] **Meta developer app + App Review** for live Instagram publishing.
      **The pilot deliberately does not need this** — export-first publishing is a first-class
      path with identical attribution. Pursue it only if manual upload proves to be real friction
      for salon owners. Review typically takes weeks.

- [ ] **WhatsApp Cloud API access** (business verification + template approval) for the digest
      and reply-to-approve flow. Tracked click-to-chat attribution — the part the pilot depends on
      — already works without it.

- [ ] **Recruit 10–20 salons** in one or two dense areas of one city. See
      `docs/SALON_PILOT_RUNBOOK.md` "Day 0" for qualification criteria and the pitch.

---

## About other verticals

Restaurant, D2C and SaaS exist as vertical packs with passing tests and, for restaurant, a proof
script that runs the entire loop. **None of them has been used by a real business**, none has an
operator runbook, and none should be sold as ready. Adding a vertical is configuration (see
`docs/VERTICAL_EXPANSION_GUIDE.md`); making one *pilot ready* is field work only you can do.

---

## Explicitly not on this list

These were completed and verified by the agent and need nothing from you:

pilot cohort and membership tracking · KPI instrumentation for every Section 14 metric ·
operator cockpit · onboarding checklist · export-first publishing · tracked WhatsApp attribution
with quotable references · mark booked / mark paid on mobile · premium-second metering and
pre-flight cost estimates · rupee COGS accounting · curated trend workflow with provenance ·
asset consent gating · claim-safety scanning · real-customer-mode gate · environment guards
against seeding or resetting production · the learning-loop proof · the vertical definition system
with restaurant/D2C/SaaS packs and their proofs · provider health states surfaced in `/admin` ·
all documentation in `docs/` and the drafts in `legal/`.
