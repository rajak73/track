# Founder actions required

Everything left before a first pilot, and none of it is code.

**Engineering status: no code blockers.** An export-first pilot needs no further source change —
see [PILOT_READINESS.md](PILOT_READINESS.md) for what that claim rests on.

---

## LEGAL / COUNSEL — blocks every real customer

The server-side gate refuses to store a real business's customer data until **every** artefact
below is approved by named counsel. An operator marking one `APPROVED_BY_OPERATOR` does not
satisfy it, and the code will not let anyone self-approve. This is deliberate.

| Artefact | State |
|---|---|
| Privacy notice | draft |
| Cookie notice | draft |
| Lawful-basis decision | draft |
| Retention policy | draft |
| Data-principal-request process | draft |
| Pilot agreement | draft |

Drafts are in `legal/DRAFT_*.md`, each marked "REQUIRES LEGAL REVIEW".

Until this is done you can still rehearse the whole loop — setup, ideas, generation, export — on a
real account, and the attribution half on the demo workspace. You cannot hold a real customer's
name and phone number.

## CREDENTIALS — five things

Full detail, including where to get each one and what it costs, is in
[FOUNDER_CREDENTIAL_CHECKLIST.md](FOUNDER_CREDENTIAL_CHECKLIST.md).

| # | What | Why it is required | Card? |
|---|---|---|---|
| 1 | Object storage (Cloudflare R2 or S3) | Media does not survive a restart without it, and the boot guard refuses a deployed start on local disk | Yes, free tier covers a pilot |
| 2 | Language model (Anthropic preferred) | Without it every hook, caption and script is deterministic template text | Yes, prepaid credit |
| 3 | Transactional email (Resend) + a verified sender | Without it a salon who forgets her password needs you to issue a link by hand | No, at pilot volume |
| 4 | fal.ai — **only if** premium video is part of what she pays for | Reels are built from her own photos without it, and no premium seconds are charged | Yes |
| 5 | — | Nothing else is required for an export-first pilot | |

Optional, for later: YouTube Data, Razorpay test keys, Sarvam, WhatsApp Cloud.

## HOSTING — one account

Somewhere to run two processes plus managed Postgres and Redis. Railway, Render or Fly.io are all
adequate. Roughly ₹3,500/month, flat to about 100 salons.

Staging must have its own database and Redis, never production's, and never real customer data.
The exact configuration is in [STAGING_SETUP.md](STAGING_SETUP.md) — note that staging is judged by
production rules, so object storage and Redis are mandatory there, not optional.

There is a Railway config in your home directory from June, but no CLI installed and no project
linked to this repository, so nothing has been started. Provisioning hosting spends your money and
creates real resources, so it waits for you to say go rather than being done on your behalf.

## LEGAL — Creator Mode is not covered by the current drafts

The counsel gate is intact and Creator Mode does not bypass it. But the artefacts awaiting review
were written for a salon processing its own customers' data, and a creator is a different subject:
their handle, niche and audience description are personal data about an individual; their footage
usually shows their own face and voice, so the identity-consent model no longer has a separate
subject and account holder; and content is produced in their name and voice.

Before a real creator is onboarded, counsel needs to approve the privacy notice, terms, DPA and
identity-consent language **extended to cover a creator as their own data subject**. Until then
Creator Mode stays on the demo workspace, labelled Beta.

Details in [CREATOR_PILOT_RUNBOOK.md](CREATOR_PILOT_RUNBOOK.md).

## EXTERNAL PLATFORM APPROVAL — not needed for the pilot

**Meta App Review**, for automatic Instagram publishing. Not required: export-first is the launch
path and carries identical attribution.

Do not buy a Meta app expecting publishing to switch on. Beyond App Review it needs an OAuth
consent flow that does not exist in this codebase, and media Meta's servers can fetch. That is
engineering work which follows a credential; it is not scheduled, and it should not be until a
customer asks for it.

## DECISIONS — yours, not the code's

These have no right answer in software. The analysis behind each is in
[PRICING_UNIT_ECONOMICS.md](PRICING_UNIT_ECONOMICS.md).

| Decision | The evidence |
|---|---|
| **Plan shape: finished reels + premium AI seconds, separately?** | A reel from her own footage costs ₹4. One premium AI second costs ₹8.4 — a five-second hook is eleven times the rest of the reel. One number cannot describe both |
| Finished-reel allowance per plan | The cheap lever. Be generous |
| Premium-second allowance per plan | The expensive lever. This is the real price |
| Price of an extra reel / extra premium seconds | Marginal cost ₹4 and ₹8.4/s |
| Do plan allowances roll over? | Recommend no |
| Do **purchased** premium seconds expire? | Recommend never. They are already durable in code |
| Should an EDITOR be able to maintain the service menu? | They can — that was fixed. They still cannot move the booking number or edit the Brand Brain. Widening further is one line in `permissions.ts` |

**No plan values have been changed in code.** `PLANS` still holds the current test configuration.

## What is NOT on this list

Anything requiring an engineer. There are no code blockers for an export-first pilot. The next
step after the items above is a first real customer, not another engineering phase.
