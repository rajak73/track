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
`getProviderHealth`, so the gap is visible in Connections and `pnpm run doctor` rather than being
discovered at the worst moment.

**Status: complete.**

## 2. Describe the business

`/onboarding` → `/app/b/:id/setup`

**Status: complete.** Nine steps, and which ones she sees is decided by the vertical she picked,
not by a salon script: a salon is asked for its booking WhatsApp number and its locality, a
restaurant for its cuisine and ordering link and never for a locality. Everything the vertical
registry marks "attribution depends on it" is asked for and validated, so nobody finishes setup
with no way for a rupee to be attributed.

Progress is a row on the server, saved at every step boundary, so a closed tab, a logout or a
return the next day resumes where she stopped — including the list of things she sells. The review
screen names what is still missing rather than declaring her ready. "Add a business" starts a clean
setup instead of quietly renaming the first one. See
[ONBOARDING_ARCHITECTURE.md](ONBOARDING_ARCHITECTURE.md).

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

**Status: works.** A publication that went out through a demo connection says so on its card,
offers no "View post" link, and its reach is reported as unmeasured rather than invented. Known
gap: published time is not collected.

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

A top post opens on what it earned, not on what it says: `/app/b/:id/studio/:contentId/results`
shows revenue attributed to that post, what it cost to make broken down by kind, net, return, cost
per enquiry, and the taps we counted ourselves. Reach appears only where a platform measured it;
where nothing did, the panel says so instead of printing a number.

**Status: complete.**

---

## Where the journey still breaks

Nothing in the journey above is blocked by code any more. What is left is external:

1. **No LLM key** — every piece of copy is deterministic mock text. The loop is real; the creative
   input is not.
2. **Meta App Review** — Instagram API publishing. Export-first is the working path and keeps
   identical attribution.
3. **No email provider** — a customer who forgets her password needs an operator. The sender is
   built; it needs `EMAIL_FROM` plus a key.
4. **Legal sign-off** — the server-side gate refuses to store a real business's data until named
   counsel approves. That is deliberate and cannot be self-granted.

See [PILOT_READINESS.md](PILOT_READINESS.md) and
[FOUNDER_ACTIONS_REQUIRED.md](FOUNDER_ACTIONS_REQUIRED.md).
