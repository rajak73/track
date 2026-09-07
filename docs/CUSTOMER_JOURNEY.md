# The GrowthOS customer journey

What a business owner actually does, in order, and what the product does for her at each step.
Written against the code as it stands — where a step is incomplete, this says so.

The persona throughout is the first pilot customer: a salon owner in Mumbai, not an engineer,
often on a phone between clients.

---

## 1. Sign up and get back in

`/signup` → `/onboarding`

Email, name, password. If she forgets the password, `/forgot-password` issues a single-use link
that expires in an hour; the old password stops working the moment she sets a new one.

No transactional email provider is configured. In development the link is shown on screen; in
production nothing is sent and she is told so plainly, because "check your email" for a message
that will never arrive is how someone loses an account. "Email delivery" appears in
`getProviderHealth`, so the gap is visible in Connections and `pnpm doctor` rather than being
discovered at the worst moment.

**Status: complete.**

## 2. Describe the business

`/onboarding` → `/app/b/:id/setup`

**Status: incomplete — the largest remaining gap.** Onboarding is two cards, nothing is persisted
between them, and the vertical registry's own required fields (booking WhatsApp number, service
menu, locality — each marked "attribution depends on it") are never rendered by any screen. An
owner can finish onboarding with no way for a single rupee to be attributed. See
[UX_AUDIT.md](UX_AUDIT.md) and the FAIL in [UX_ACCEPTANCE.md](UX_ACCEPTANCE.md).

## 3. Open the app and know what to do

`/app/b/:id`

One action dominates: the thing that needs her now, with a button. The order is deterministic and
has a right answer — money already earned but uncollected, then a customer waiting for a reply,
then a reel ready to post, then one awaiting review, then unseen ideas; and above all of it, the
setup without which nothing can be attributed. If there is nothing, it says she is up to date.

Then the numbers, in business order: revenue from content, customers won, enquiries, reels
published. Efficiency ratios are a second read.

**Status: complete.**

## 4. Decide what to post

`/app/b/:id/opportunities`

Each idea carries the concept, the hook, why it was recommended, the format, which of her
offerings it features, the language, the CTA, and the trend evidence. Yes / no / edit.

**Status: works. Known friction:** the "why" panel sits below the fold on a phone, and cost is
quoted in credits with no rupee value.

## 5. Check and adjust the creative

`/app/b/:id/studio/:contentId`

Every edit creates a version; nothing is destroyed. Regenerate and Localize now replace what is on
screen and the header states whether the work is Saved or has Unsaved changes. Unsaved edits are
committed as a version before an AI action runs, so they end up in history rather than gone.

**Status: complete for the core loop.**

## 6. Make the reel, knowing the cost

Creating the final reel opens a confirmation built from the real estimate: credits (split into
making the reel vs premium footage), the balance she will be left with, premium seconds and how
many remain, and any blockers. Nothing is charged by looking.

If premium video is unavailable — the pilot's actual state — the reel is built from her own photos
and templates, she is not charged premium seconds, and the creative says so.

**Status: complete.**

## 7. Post it

`/app/b/:id/studio/:contentId` → Export panel

Download the reel, copy the caption, copy the tracking link, download the cover, mark it published.
This is assisted publishing, and it is the real pilot path: Instagram API publishing is blocked on
Meta App Review, which Connections states plainly rather than showing a green pill.

**Status: works.** Known gaps: published time is not collected, and the download breaks under S3
storage.

## 8. A customer arrives

Tracked link → `/r/:code` → WhatsApp, with a quotable reference.

The click is recorded before the redirect, so attribution does not depend on the customer coming
back. This path is genuinely live and needs no platform credential.

**Status: complete.**

## 9. Record what happened

`/app/b/:id/leads`

Each lead row shows the one thing outstanding for that lead: nothing yet, "Mark paid" for a
booking still owed, or the amount collected. The payment dialog is built for a counter on a phone
— numeric keypad, UPI first, INR throughout.

A booking taken on Tuesday and paid on Saturday is now an ordinary two-step, not a dead end.

**Status: complete.**

## 10. See whether it made money

`/app/b/:id/revenue`, `/app/b/:id/analytics`

Attributed revenue means revenue actually traced to a piece of content; the whole till is reported
separately as "recorded". Content ROI and revenue-per-reel are computed from the attributed
figure. Language stays attributive — "traced to content", "under last-touch" — never causal.

**Status: works. Known gap:** no per-content ROI view; clicking a top post lands in the editor.

---

## Where the journey still breaks

1. **Onboarding** does not collect the fields attribution depends on, and cannot be resumed.
2. **Per-content ROI** does not exist as a view.
3. **Mock publications** can still present invented view counts as real performance.
4. **Accessibility**: most form controls have no accessible name.

These are the honest blockers between here and a pilot. See
[PILOT_READINESS.md](PILOT_READINESS.md).
