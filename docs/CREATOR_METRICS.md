# Creator metrics

What Creator Mode measures, where each number comes from, and the one rule that must never bend.

## The rule

**A number a creator typed is `USER_SUPPLIED`, and no surface may present it as something a
platform reported.**

This is not a UI convention. Manual metrics are written into the same `PostMetricSnapshot` a
platform sync would write to, carrying `sourceClass: USER_SUPPLIED`, and flow into the same
`ContentPerformanceRecord` the business dataset is built from. Every aggregate downstream already
filters on `sourceClass`, so the honesty is structural rather than remembered — nothing has to
recall to treat these differently.

## Provenance vocabulary

Creator Mode reuses the platform's existing `DataSourceClass` rather than inventing a second one.

| Creator-facing | `DataSourceClass` | Meaning |
|---|---|---|
| From the platform | `REAL` | Fetched from an authorised Instagram/YouTube API |
| Entered by you | `USER_SUPPLIED` | The creator read it off their own app and typed it |
| Demo data | `SYNTHETIC` | Invented for the demo workspace. Never a real metric |

Today, **no creator metric is `REAL`** — Instagram and YouTube are not connected, and the product
says so rather than implying otherwise.

## What is measured

| Metric | Manually enterable | Notes |
|---|---|---|
| Views | yes | |
| Likes | yes | |
| Comments | yes | |
| Shares | yes | |
| Saves | yes | Not shown on every account |
| Followers gained | yes | Instagram |
| Subscribers gained | yes | YouTube. Kept separate from followers on purpose |
| Profile visits | yes | Not shown on every account |
| Engagement rate | no — derived | (likes + comments + shares + saves) / views |
| Posts published | no — derived | Counted by GrowthOS from what was marked published |

Followers and subscribers are separate columns because a creator growing Shorts subscribers and
one growing Instagram followers are chasing two different numbers, and summing them would report a
total neither platform shows.

**Revenue is deliberately absent.** Nothing in Creator Mode produces rupees, and a revenue tile
reading zero would look like a result rather than an absence.

## Empty states, not zeroes

A published post with no numbers shows "No numbers yet", never a row of zeroes. "0 views" is a
claim that the post failed, and we do not know that.

## Validation

Manual entry refuses interactions more than five times the view count. That is a typo, not a viral
post, and letting it through would poison every rate the learning loop computes afterwards.

## The learning ladder

Recommendations state which rung they are standing on, because saying "learning from your results"
before the results exist is a claim the product cannot support.

1. **Your own published results** — needs 5+ posts with numbers
2. **What you approve and reject** — needs 1+ decision
3. **Your content pillars**
4. **Others in your niche** — the default with no history
5. **Trend fit**

`creatorLearningSignals()` returns nothing at all when there are no `REAL` or `USER_SUPPLIED`
rows, rather than inventing a preference from demo data.
