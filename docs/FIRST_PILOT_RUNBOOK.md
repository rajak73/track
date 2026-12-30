# First pilot runbook

For Raja, operating the first real salon. Written so it can be followed without reading source
code.

This covers **switching the first customer on and keeping her running**. The week-by-week
customer-facing process — recruiting, asset collection, rejections, reviews, the interview — is
[SALON_PILOT_RUNBOOK.md](SALON_PILOT_RUNBOOK.md) and is not repeated here.

---

## 0. Before you speak to anyone

Two things are true today and you should say them out loud rather than discover them in a meeting:

1. **No provider credential exists.** Every AI output is deterministic mock text, not a model's
   writing. You can demonstrate the whole loop; you cannot demonstrate the copy quality.
2. **Instagram publishing is blocked on Meta App Review.** The pilot path is export-first: GrowthOS
   makes the reel, she posts it. Attribution is identical either way — that is not a workaround,
   it is the product.

Run `pnpm run doctor`. It prints the environment, the config state and every provider's real state in
one screen. If anything says FAIL, fix that before anything else.

The credentials to obtain, in the order that unblocks the most, are in
[FOUNDER_CREDENTIAL_CHECKLIST.md](FOUNDER_CREDENTIAL_CHECKLIST.md). Five things are genuinely
required: object storage, a staging host, a language model, email, and fal.ai **only if** you are
selling premium video.

### A constraint you will meet on day one

Signing a salon up creates a real organization, not a demo one — so the server-side legal gate
refuses to store her customers' names and phone numbers until counsel has approved every artefact.
The refusal is visible, not silent.

Until that approval exists, rehearse the attribution half of the loop on the **demo** workspace.
The content half — setup, ideas, generation, export — works on a real account today.

## 1. Switch the providers on

Follow [PROVIDER_ACTIVATION.md](PROVIDER_ACTIVATION.md) in its order — storage, email, LLM, then
the rest. After each one:

```
pnpm smoke:provider:<name>
```

A green line means the product works against that provider, not that the key is well-formed.
Nothing is activated until its smoke target passes. Then re-run `pnpm run doctor` and confirm the
provider reads LIVE rather than MOCK.

**Do not skip the LLM quality read.** A 200 from the API is not activation. Generate against a
salon fixture and read the output for: does it name a real service at a real price, does the
Hindi sound like a person, does it invent an offer nobody authorised, is the CTA the one she
actually uses. If the answer to any of those is wrong, that is a prompt problem to fix before a
customer sees it, not after.

## 2. Get legal approval in place

The gate is real and server-side: leads, conversions, payments and both public webhooks refuse to
store a real business's data until every legal artefact is approved **by named counsel**. An
operator marking something `APPROVED_BY_OPERATOR` does not satisfy it and never will.

Until that is done, everything below is rehearsed with demo or synthetic data. That is a real
rehearsal — the whole loop runs — it just must not hold a real person's phone number.

See [FOUNDER_ACTIONS_REQUIRED.md](FOUNDER_ACTIONS_REQUIRED.md).

## 3. Check the salon is actually ready

`/admin/pilot` → **Can this salon go live?**

Twelve items, each derived from stored state. A blocker means do not switch her on. Two are marked
*by hand* and can never pass automatically, because nothing in a database can prove a human did
them:

- **Log in as the owner once, from a phone.** Not as yourself — as her.
- **Request a password reset and confirm the link arrives and works.** If email is not configured,
  know that you are her only recovery route and tell her so.

Two more deserve attention because they are the ones people assume:

- **A tracked link has actually been clicked.** Open one yourself. A configured destination is not
  a working one.
- **The export path has been used once.** Walk it before she does.

## 4. The first week

Aim for the loop to close once, not for volume.

| Day | What you are trying to make happen |
|---|---|
| 1 | Setup finished in one sitting. Offerings, locality and booking number in. Assets uploaded. |
| 1 | Trends scored for her brand — automatic on finishing setup; confirm the feed is not empty. |
| 2 | At least three ideas she recognises as her business. Reject the ones she does not; the rejection reason is training data. |
| 2–3 | One approved, generated, and exported. She posts it herself. |
| 3 | Mark it published, with the post URL. Confirm the tracking link is on the post. |
| 3–7 | One tracked click. One enquiry. If a booking happens, record it; if it is paid, record that. |
| 7 | Open **What this earned** on that post and read it with her. |

## 5. Week-one success criteria

Operational, not vanity. A sale is not required to prove the software works.

- [ ] She completed setup herself, in one sitting, without you typing for her.
- [ ] At least 3 ideas generated that she agreed were relevant to her business.
- [ ] At least 1 approved and generated.
- [ ] At least 1 exported and actually posted.
- [ ] The tracking link on that post produced at least 1 recorded click.
- [ ] If a real customer journey occurred, it is captured end to end: click → enquiry → booking →
      payment → attributed to that post.
- [ ] **No mock metric was shown to her as real** — check Analytics and the dashboard say how much
      reach was unmeasured.
- [ ] Provider spend stayed inside the configured ceilings.

Failing a criterion is information, not a disaster. Failing the seventh is a defect — stop and fix
it.

## 6. When something goes wrong

| Question | Where the answer is |
|---|---|
| Why did generation fail? | `/admin` → Jobs. Type, status, attempts, and the error. Retry from there. |
| Was she charged for it? | `/admin` → Cost by brand. Her own view is Billing → credit ledger. A fallback render releases its premium reservation, so a failed premium generation should show no premium charge. |
| Did the click persist? | The post's **What this earned** screen, and the salon's row in `/admin/pilot`. Clicks are recorded before the redirect, so a click that reached us is recorded even if she never came back. |
| Which content did the enquiry come from? | Leads list — each row links to the piece of content it was attributed to. |
| Why is a provider unavailable? | `/admin` → Provider health, and `pnpm run doctor` for the same truth with the config reasons attached. |
| She is locked out of her account | `/admin` → **Customer account recovery**. Issues a single-use link valid for an hour; hand it over on her WhatsApp number, never unverified email. |
| Is the queue draining? | `/admin` → Jobs (anything stuck QUEUED), and the worker's `/health/ready`. A blip self-heals within five minutes; a job stranded longer than that is re-dispatched automatically. |

Never read a raw provider error to a customer. The job error text is for you.

For the situations you will actually meet — she forgot her password, the WhatsApp link is wrong,
she has no usable photos, a generation failed, a booking is still unpaid — the answers are in
[PILOT_SUPPORT_PLAYBOOK.md](PILOT_SUPPORT_PLAYBOOK.md). Nothing in it needs a code change.

## 7. What to do if a provider dies mid-pilot

The product is built to degrade rather than stop, and the degradations are truthful:

- **LLM down** — generation fails, credits are not consumed for work that did not happen, and the
  opportunity stays intact so it can be retried.
- **Premium video down** — the reel is built from her own photos, no premium seconds are charged,
  and the creative says so on screen.
- **Storage down** — the render fails loudly rather than recording an asset that is not there.
- **Email down** — password reset says nothing was sent instead of "check your inbox". You are the
  recovery route.
- **Redis down** — enqueue fails fast rather than hanging her request, the work stays on the record,
  and the worker re-dispatches it when Redis returns.

Tell her the truth about which one happened. The product is designed to make that easy.
