# GrowthOS UX acceptance

Ten statements a pilot must be able to satisfy. Each is answered honestly against the code as it
stands, with the evidence. **PASS** means a non-technical owner can do it today. **PARTIAL** and
**FAIL** name what is missing.

| # | Statement | Verdict |
|---|---|---|
| 1 | A new user understands what GrowthOS does | PARTIAL |
| 2 | A new user can sign up | PASS |
| 3 | A new user can reset a forgotten password | **PASS** |
| 4 | A new user can complete onboarding | **PASS** |
| 5 | A user can leave onboarding and resume | **PASS** |
| 6 | A user knows the next action on Home | **PASS** |
| 7 | A user can understand a recommended content idea | PASS |
| 8 | A user can approve it | PASS |
| 9 | A user can view a preview | **PASS** |
| 21 | A user understands what a reel will contain before paying for it | **PASS** |
| 22 | A user knows what is happening while a reel is being made | **PASS** |
| 23 | A user can work through a customer list on a phone | **PASS** |
| 10 | A user can regenerate/localize without losing work | **PASS** |
| 11 | A user sees actual estimated generation usage | **PASS** |
| 12 | A user can generate and export | PASS |
| 13 | A user can mark content published | PASS |
| 14 | A user can open a specific lead | **PASS** |
| 15 | A user can mark that lead converted/booked | **PASS** |
| 16 | A user can later mark payment | **PASS** |
| 17 | A user can understand content-level ROI | **PASS** |
| 18 | A user can distinguish real/demo/mock data | PASS |
| 19 | A user can complete the critical flow on mobile | **PASS** |
| 20 | A user never needs engineering terminology to finish | PARTIAL |

**21 PASS · 2 PARTIAL · 0 FAIL.** Bold entries changed in a UX phase; the last three were added in the pilot UI closure phase.

---

### PASS — what a non-technical owner can now do unaided

**Reset a forgotten password (3).** Single-use link, one-hour expiry, hashed token, rate-limited,
audited. The response is identical for an address with and without an account. With no email
provider the link is shown on screen in development, and in production she is told plainly that
nothing was sent — never "check your email" for a message that will not arrive.

**Know what to do next (6).** Home leads with one action and a button, ordered deterministically:
uncollected money, then a waiting customer, then a reel to post, then one to review, then unseen
ideas — and above all of it, the setup without which nothing can be attributed.

**Regenerate without losing work (10).** The editor re-syncs to the server's version, so the AI's
output actually appears; unsaved edits are committed as a version before an AI action runs, so
they end up in history rather than gone. The header states Saved or Unsaved changes.

**See what a reel costs before making it (11).** The confirmation is built from the real estimate:
credits split by purpose, resulting balance, premium seconds, and any blocker. With no video
provider it says the reel will use her own photos and that premium seconds are not charged.

**Handle a specific customer (14, 15, 16).** Every lead row shows its own next step. A booking can
be taken with no payment and settled days later, from the row itself.

**Do it on a phone (19).** The booked/paid flow is tested at 390px with a numeric keypad and UPI
first. The navigation drawer traps focus and closes on Escape. Inputs are 16px so iOS does not
zoom.

**Complete onboarding (4).** Nine steps, and which ones she sees comes from the vertical she
picked. Everything the registry marks "attribution depends on it" is asked for and validated in
words she can act on — a salon for its booking WhatsApp number and locality, a restaurant for its
cuisine and ordering link. She can see the exact `wa.me` link her customers will open before she
commits to it. The review screen names what is still missing rather than declaring her ready.

**Leave and resume (5).** The draft is a row on the server, saved at every step boundary and keyed
to her, not to a browser. A closed tab, a logout, a different phone or a return the next day all
resume at the first step she has not finished, including the list of things she sells. The save
badge says saving / saved / could not save · retry and never claims a success it did not get.

**See how the reel is built (9).** The segment breakdown she approved on — which seconds are her
own photos, which are generated, and how many premium seconds that costs — is one component
(`ReelPlanBreakdown`) rendered both on the ideas screen and in Studio, so approving and editing
show the same explanation instead of the second one forgetting the first.

**See the reel before paying for it (21).** The storyboard shows six cards — the time range, what
is on screen, where the footage comes from and how many AI seconds it costs — above three numbers
that answer "what am I paying for": your footage, AI video, text and template. Generated media in a
demo workspace says it is simulated.

**Know what is happening while it is made (22).** A stepper, never a percentage, because the
backend knows four job states and nothing finer. STILL_RUNNING says the work continues, that
leaving is safe, and not to restart it because that charges twice. A failure says her edits are
saved and that she was not charged for what did not happen.

**Work through customers on a phone (23).** A nine-column table becomes labelled cards below 768px
without changing the markup, so semantics survive. Verified clean of horizontal overflow at 390,
430, 768, 1024, 1280 and 1440.

**Understand content-level ROI (17).** A top post opens on what it earned: revenue attributed to
it, what it cost to make broken down by kind, net, return, cost per enquiry, and the taps GrowthOS
counted itself. Reach appears only where a platform measured it; where nothing did, the panel says
so rather than printing a number.

### PARTIAL — works, with a named gap

**Understand the product (1).** The two things she does daily are still called "Blitz" and
"Studio", and the nav offers 18 destinations.

**Terminology (20).** Improved on Connections, the dashboard and leads. Blitz, Studio and parts of
the trend detail still speak our language, not hers.

## How to re-run this

There is no automated harness for these twenty statements; they are judged by walking the product.
The mechanical parts are covered by `pnpm verify:full` — the Playwright suite runs against the
standalone artefact and covers signup and setup for two different verticals, resume after a closed
tab, the mobile booked/paid flow, password-reset recovery, the studio re-sync regression, the
generation estimate, the accessibility assertions, the provenance checks, and the per-content
results screen. On a memory-constrained machine use `pnpm test:e2e:batched`, which restarts the
server between spec files.
