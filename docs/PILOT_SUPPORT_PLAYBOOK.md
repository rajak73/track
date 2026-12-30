# Pilot support playbook

What to do when a pilot salon reports a problem. Every action here is something an operator can do
from a screen or a documented command — **nothing on this page requires editing source code.**

If you find yourself needing a database client to answer a customer, that is a product gap: write
it down rather than working around it quietly.

---

## Where to look first

| Question | Screen |
|---|---|
| Is this salon ready to be live? | `/admin/pilot` → **Can this salon go live?** |
| How is she doing overall? | `/admin/pilot` → **Pilot cockpit** |
| Did a job fail, and can I retry it? | `/admin` → **Jobs** and **Failed jobs** |
| Was she charged for it? | `/admin` → **Cost by brand**; her own view is Billing → credit ledger |
| Why is a provider unavailable? | `/admin` → **Provider health**, or `pnpm run doctor` for the same truth with config reasons |
| What needs attention right now? | `/admin` → **Operational alerts** |
| Which post did an enquiry come from? | Her Leads list — each row links to the content it was attributed to |
| What did a post earn? | That post → **What this earned** |

---

## She forgot her password

**If email is configured:** tell her to use "Forgot password" on the login page. The link is
single-use and expires in an hour.

**If email is NOT configured** — which is the case today — she cannot recover it herself, and the
product will tell her nothing was sent rather than pretending. You are the recovery route:

1. Confirm it is really her, by a channel you already trust (the WhatsApp number on her account).
2. Reset it from the operator console.
3. Tell her to change it once she is in.

**Fix the underlying problem:** set `EMAIL_FROM` plus `RESEND_API_KEY`. See
[FOUNDER_CREDENTIAL_CHECKLIST.md](FOUNDER_CREDENTIAL_CHECKLIST.md).

## Her WhatsApp link goes to the wrong number

The booking number is the destination every tracked customer lands on, so only an owner or admin
can change it — an editor sees the field disabled with the reason on screen.

1. Salon setup → **Booking WhatsApp number**. Correct it and save.
2. **Test it yourself** before telling her it is fixed: open a tracked link and confirm it reaches
   the right chat with a `GOS-XXXX` reference.
3. Links already published keep working — they redirect through us, so the destination is resolved
   at click time, not baked into the post.

## She has no useful photos or video

Perfectly normal in week one, and not a blocker.

- The creative router prefers her own footage and falls back to templates when there is none. Reels
  will look generic, not broken.
- The activation check flags fewer than three assets as a **warning**, not a blocker.
- Ask for: five service photos, one before/after with the customer's consent, and the shopfront.
  That is enough to change the output noticeably.
- If she sends photos of identifiable customers, consent is recorded per asset. Do not skip it.

## AI generation failed

1. `/admin` → **Jobs**. Find the row: it carries the type, the attempts, and the error.
2. **Credits were not consumed for work that did not happen.** Confirm on Cost by brand if she
   asks. A premium render that fell back to templates releases its premium reservation.
3. Retry from the Jobs row.
4. If it fails repeatedly, check **Provider health** — an unconfigured or failing provider is the
   usual cause, and the loop keeps working without it.

**Never read the raw job error to a customer.** It is for you.

## "It's still making my reel"

That is a real state, not a stuck one. A video render can legitimately take several minutes.

- The screen says it is still being made and warns against starting it again. **Believe it.**
- Starting it again would charge her twice, which is exactly what that message exists to prevent.
- Confirm on `/admin` → Jobs that the job is `PROCESSING`.
- If it has been longer than about fifteen minutes, treat it as a failed generation above.

## Storage failed / her media will not load

1. `pnpm run doctor` → Media storage. `DEGRADED (local-disk)` means object storage is not configured.
2. On local disk, media does not survive a restart or redeploy. **This is why object storage is a
   pilot prerequisite, not an optimisation.**
3. A render that could not store its output fails loudly rather than recording an asset that is not
   there — so a missing reel is a failed job, findable in Jobs, not silent corruption.

## Export is unavailable

Export-first is the pilot's publishing path and needs no provider at all. If the export panel is
missing, the content is not finished yet — it needs a final render, not a fix. Check the Studio
item's stage.

## The tracking link is not working

1. Open it yourself. It should 302 to `wa.me` with a `GOS-XXXX` reference in the message.
2. If it does not redirect, check the booking number is set (Salon setup).
3. **A click is recorded before the redirect**, so a customer who never came back is still counted.
   If she says "nobody clicked" but the post is live, check the post's **What this earned** screen —
   the clicks are ours and are real whoever published it.

## A lead is not showing up

Leads are recorded when *she* records them, or when a signed webhook delivers one. GrowthOS does
not read her WhatsApp inbox.

- Ask how the customer contacted her. If it was through a tracked link, the reference lets her find
  it: Leads → **Record booking** → paste the `GOS-XXXX`.
- If the customer walked in without clicking anything, there is nothing to attribute, and the
  product will say the booking is unattributed rather than guessing.

## A booking is still showing as unpaid

That is the intended state, not a bug — a salon books on Tuesday and takes the money on Saturday.

- Her Leads row shows **Mark paid** for exactly that reason.
- If she has both a paid and an unpaid booking, the outstanding one takes precedence on the row.
- Payment method is UPI first, because that is how she is actually paid.

## Provider quota or spend limit hit

1. `/admin` → **Cost by brand** and **Cost by provider / model**.
2. Spend guards are per-day and per-month, and they stop work rather than letting it run away.
   Defaults are deliberately small outside production.
3. If a legitimate pilot is being blocked, raise `MAX_DAILY_PROVIDER_COST_USD` and the monthly
   equivalents in the environment — a config change and a restart, not a code change.
4. If it is premium video, read [PRICING_UNIT_ECONOMICS.md](PRICING_UNIT_ECONOMICS.md) first. One
   second of premium AI costs about as much as two whole finished reels.

## She wants automatic Instagram publishing

Not available, and not because of a bug. It needs Meta App Review, an OAuth consent flow that does
not exist yet, and publicly reachable media. Say so plainly.

What she has instead: GrowthOS makes the reel, the caption and the tracking link; she posts it and
marks it published. **Attribution is identical either way** — the tracked link does the work, not
the publishing API.

## Something is wrong and I cannot tell what

```
pnpm run doctor        # environment, config, and every provider's real state
pnpm check:queue       # is the queue actually draining?
```

Then `/admin` → Operational alerts. If none of those explains it, capture the correlation id from
the failing request and the job id, and treat it as a defect worth filing rather than a support
answer worth improvising.
