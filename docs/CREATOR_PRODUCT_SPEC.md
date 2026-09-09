# Creator Mode — product spec

## The question this MVP answers

> Can the same GrowthOS intelligence engine help an Indian creator know what to post, create it
> efficiently, and learn what grows their audience?

Not "can it serve every creator workflow". That boundary is deliberate.

## The loop

```
DISCOVER → UNDERSTAND → RECOMMEND → APPROVE → CREATE → EXPORT → TRACK → OUTCOME → LEARN
```

Identical to Business Mode. Only the outcome differs: audience instead of revenue.

## Entry point

Signup asks one question before any other, because every question after it depends on the answer:

- **I run a business** — Create content that brings enquiries, bookings and revenue.
- **I create content** — Know what to post and grow your audience.

## Creator profile

Required: niche, platform(s), at least one goal, at least two content pillars.
Optional but valuable: sub-niche (free text — "React tutorials for first-job engineers" does more
for recommendations than the category above it), audience description, content style, footage.

Never asked: service prices, booking WhatsApp number, offerings.

## Niches

Fifteen generic categories (Technology, Beauty, Fashion, Fitness, Food, Travel, Education, Finance,
Gaming, Entertainment, Lifestyle, Career, Photography, Personal Brand, Other). Each supplies trend
categories and suggested pillars — vocabulary and defaults only. There is no niche-specific backend
architecture, and the recommendation engine stays generic.

## Goals

Grow followers · Increase views · Improve engagement · Post consistently · Build personal brand ·
Grow YouTube subscribers · Drive profile visits.

Every one is an audience outcome. None promises income or brand deals, because GrowthOS cannot
deliver either, and saying otherwise would be the creator equivalent of an unearned revenue claim.

## Content pillars

Educational · Opinion · Story · Tutorial · Behind the scenes · Reaction · Trend remix · List ·
Review · Personal experience · Entertainment · Custom.

Pillars do for creator recommendation what offerings do for business recommendation: they say what
the account is *about*, so an idea can be checked for fit rather than merely for trendiness. Ideas
are round-robined across a creator's pillars so one batch spreads over their themes instead of
producing five variations of whichever ranked highest.

**Never called services in Creator UI.** Nothing here is sold, priced or booked.

## Creator Home

Action first. The top of the screen answers "what should I do next?", ranked deterministically:

1. Finish setting up your profile
2. You have not posted in N days
3. Your Reel is ready to post
4. Add results from your last post
5. Drafts waiting for you
6. Ideas for you

A business owner's worst outcome is money already earned sitting uncollected; a creator's is
silence — which is why the quiet-days nudge outranks everything except finishing setup.

Below it, four audience numbers and the learning tier. Not a social analytics dashboard: a creator
can already see their view count in the app they posted from.

## Ideas

Each card shows the idea, hook, format, content pillar, destination (Instagram Reel / YouTube
Short), language, why it is recommended, the trend signal, required assets and premium AI seconds.
Approve, edit or reject — rejecting teaches the recommender as much as approving.

Reasons are written for a creator: "Rising format right now", "Matches your tutorial pillar",
"Works with footage you already have". Never `commercialFit 0.72`.

## Original execution, never copying

GrowthOS learns the **pattern** from a trend — format, topic, hook type, pacing, structure, CTA
shape — and writes an original execution. The creator prompt states this in the imperative, and
also forbids inventing a personal experience, result, income figure, medical claim or brand
endorsement on the creator's behalf. If an idea needs a personal story, it describes the *shape* of
the story and leaves the creator to supply what actually happened.

## Storyboard, editor, generation, export

All reused unchanged. One storyboard engine; the six segments are relabelled for the audience
reading them (HOOK · Set-up · Main value · Proof/demo · Payoff · Ask them to follow).

The cost architecture is identical, and so is the priority order: creator footage → creator images
→ deterministic templates → AI image → short premium AI video → full generated video only when
explicitly justified.

Export-first. Download the Reel, copy the caption and title, post it yourself, mark it published.
Creator Mode is not blocked on Meta OAuth and does not claim automatic publishing.

## Performance

Audience-focused: followers/subscribers gained, views, engagement, posting consistency, top
content. No rupee figure anywhere. See [CREATOR_METRICS.md](CREATOR_METRICS.md).

## Status

**BETA.** Creator Mode works end to end and has not been through a real creator pilot. The public
page says so, in those words, above the signup button.

## Explicitly out of scope

Agency Mode · hybrid mode · brand-deal marketplace · sponsorship matching · media kits · creator
payouts · affiliate marketplace · Meta OAuth · creator monetisation.
