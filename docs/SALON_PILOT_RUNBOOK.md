# Salon pilot runbook

For the person running the pilot. Assumes export-first publishing (no Meta approval) and
curated trends. Follow it literally.

---

## Day 0 — recruiting a salon

**Who to approach.** Unisex or women's salons in one dense area of one city, doing ₹1.5L+/month,
already posting on Instagram occasionally, with a WhatsApp number they actually answer. Skip
salons with no Instagram presence at all — there is nothing to build on.

**The pitch, in one sentence:**

> "Har week GrowthOS batayega kya post karna hai, Reel banayega, publish karne mein help karega,
> aur batayega kis Reel se WhatsApp booking aur kitna revenue aaya."

**What to promise:** 3–5 content ideas a week, finished Reels they can post, and a report showing
which post produced WhatsApp enquiries and bookings.

**What NOT to promise:** guaranteed bookings, automatic posting to their Instagram, or a specific
revenue number.

**Price.** ₹1,499/month founding for 2–3 months. ₹1,999 if they want more brands or higher volume.
Both are configured per cohort — never quote a price not in the cohort.

**Qualify out** if: no one will record bookings, no WhatsApp number, or they expect you to run
their whole marketing.

---

## Onboarding (target: 45 minutes, one sitting)

Create the cohort first (Admin → Pilot ops → New cohort), then the brand, then enroll it.

**Collect in this order:**

1. **Business basics** — name, exact city/area, what makes them different in one sentence.
2. **Service menu with real prices.** At least 3, ideally their 6–8 most-sold. Prices must be
   what they actually charge; content quotes these numbers.
3. **Booking WhatsApp number.** The one staff actually watch. Verify it opens in WhatsApp.
4. **Brand tone.** Ask: "if your salon was a person, how would they talk?" Two or three words.
5. **Assets.** See below.
6. **Language.** English, Hindi or Hinglish. For most metro salons, Hinglish.

Mark any step you did *for* them in Admin → Pilot ops. If you are doing 8 of 14 steps for every
salon, that is the finding, not a failure — record it.

---

## Asset collection — what counts as usable

**Good:**
- Before/after pairs, same lighting, same angle, face optional
- 10–20 second clips of a service actually happening (colour application, blow-dry finish)
- Clean interior shots without clutter
- Their logo as a PNG

**Not usable:**
- Screenshots of other salons' work
- Heavily filtered photos where the actual result is unclear
- Blurry vertical video shot through a mirror
- Stock images

**Ask for 6–10 items.** Three is the minimum for the router to avoid premium generation.

**Before/after consent — do not skip this.** If a customer's face is identifiable, tick
"contains identifiable person" on the asset and get the salon to confirm the customer agreed to
its use in marketing. GrowthOS will refuse to use unconfirmed identifiable media. If the salon
cannot confirm, ask for crops that exclude the face.

---

## Weekly process

**Monday — surface trends.** Add 2–4 curated trends for the city and niche (Admin → curate).
Every one needs a real source URL and a written reason. If you cannot explain why a trend matters
for salons in that city, do not add it.

**Monday — generate opportunities.** Run "Generate today's ideas" per brand. Target 4–6 proposed.

**Tuesday — get approvals.** Send the owner to Blitz, or walk them through it on a call. Aim for
3–5 decisions in one sitting.

**Wednesday — render and hand over.** Approve previews, render finals, then use the export panel:
download the Reel, copy the caption with its tracking link, send both on WhatsApp.

**Thursday — confirm posting.** Once posted, mark as published with the post link.

**Friday — check outcomes.** Look at clicks and leads. If clicks are zero after 48 hours, the link
is probably not in the caption or bio — fix that before making more content.

**Volume:** 3–5 opportunities and 2 published pieces per salon per week is the pilot target. More
content with no attribution is worth less than two posts you can measure.

---

## Handling rejections

Always capture a reason. "Too generic" and "wrong trend" are the two that matter most —
they change what the recommender surfaces next.

If a salon rejects more than 70% of ideas, stop generating and diagnose: usually the Brand Brain
is thin (no real services, no voice) or the trends are wrong for that neighbourhood.

---

## Publishing: manual export vs connected

**Manual export (the pilot default).** GrowthOS gives the owner an MP4 and a caption containing
the tracking link. They post it themselves. Attribution is unaffected — it rides on the link.

**The one rule:** the tracking link must be in the caption or the bio. If they strip it, the post
is unmeasurable. Check this on the first two posts of every salon.

**Connected publishing** needs Meta App Review. Do not wait for it.

---

## Attribution: how tracked WhatsApp works

1. A viewer taps the link in the caption or bio.
2. GrowthOS records the click **before** redirecting.
3. WhatsApp opens with a prefilled message ending in a reference like `Ref: GOS-7K4M`.
4. The customer sends it; the salon sees the reference in the chat.
5. Staff record the booking using that reference, which attaches it to the exact Reel.

If a customer deletes the reference before sending, the booking can still be recorded — it just
attributes by visitor history instead, which is weaker.

---

## Booking: what staff must do

Train one person. The whole job is:

> When a WhatsApp booking comes in, note the `GOS-` code from their message. When they show up,
> open GrowthOS → Leads → **Mark booked**, paste the code, tap Find, fill the name and service.

That is it. If they collected payment, tap **Already paid** and record the amount and method.

**Make this frictionless.** If staff will not do it, the pilot cannot measure revenue and you
should say so in the weekly review rather than inventing numbers.

---

## Payment: recording revenue

**Mark paid** captures amount, method (UPI/Card/Cash/Razorpay/Other) and an optional reference.
It is stored as supplied by the salon with the recorder's identity and timestamp — never presented
as verified gateway data.

Record payment when money is actually collected, not when the booking is made. A booking without
payment still counts as a conversion; it just carries no revenue.

---

## Follow-up cadence

| When | What |
|---|---|
| Day 1 after onboarding | Confirm the first opportunities arrived and make sense |
| Day 3 | Confirm the first Reel is posted with the link intact |
| Day 7 | First outcome check: clicks, any leads |
| Weekly thereafter | 15-minute call: what to post, what worked, are bookings being recorded |
| Day 14 | Week 2 review (below) |
| Day 30 | Week 4 review and ROI report |

Set the next follow-up date in the cockpit after every contact.

---

## Week 2 review — what to inspect

Open Admin → Pilot ops and look at that salon's row:

- **Published ≥ 2?** If not, the blocker is usually approval, not production.
- **Clicks > 0?** Zero clicks with published content means the link is missing. Fix immediately.
- **Leads > 0?** Clicks but no leads usually means staff are not recording bookings.
- **Approval rate.** Below 30% means the Brand Brain or the trends are wrong.
- **Operator effort.** If everything is `OPERATOR_CREATED`, note it — that is a product finding.

Ask the owner one question: *"Did any of these posts bring you an enquiry?"* Compare their answer
to what GrowthOS recorded. A gap means the recording flow is failing, not the content.

---

## Week 4 review — calculating ROI

From the cockpit for that salon:

```
Attributed revenue (last-touch)   ₹ A
Subscription paid                 ₹ S   (₹1,499 or ₹1,999)
AI/media COGS                     ₹ C   (shown per salon)

Value to the salon   = A − S
Gross margin to us   = S − C   (before your own time)
```

State the attribution model out loud every time: *"Under last-touch attribution, ₹A of bookings
traced back to GrowthOS posts."* Never say a Reel "generated" revenue.

If A is small but leads are real, say so — early pilots often prove the loop before the volume.

Record how many hours you personally spent on that salon. If it is more than about two hours a
month, the current product is not yet self-serve, and that is the most important pilot finding.

---

## Customer interview

At day 30 or day 45, run `PILOT_INTERVIEW.md` verbatim. Do not lead the answers, and write down
what they actually say — especially the price question.
