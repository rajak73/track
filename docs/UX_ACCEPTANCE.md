# GrowthOS UX acceptance

Ten statements a pilot must be able to satisfy. Each is answered honestly against the code as it
stands, with the evidence. **PASS** means a non-technical owner can do it today. **PARTIAL** and
**FAIL** name what is missing.

| # | Statement | Verdict |
|---|---|---|
| 1 | A new user understands what GrowthOS does | PARTIAL |
| 2 | A new user can sign up | PASS |
| 3 | A new user can reset a forgotten password | **PASS** |
| 4 | A new user can complete onboarding | FAIL |
| 5 | A user can leave onboarding and resume | FAIL |
| 6 | A user knows the next action on Home | **PASS** |
| 7 | A user can understand a recommended content idea | PASS |
| 8 | A user can approve it | PASS |
| 9 | A user can view a preview | PARTIAL |
| 10 | A user can regenerate/localize without losing work | **PASS** |
| 11 | A user sees actual estimated generation usage | **PASS** |
| 12 | A user can generate and export | PASS |
| 13 | A user can mark content published | PASS |
| 14 | A user can open a specific lead | **PASS** |
| 15 | A user can mark that lead converted/booked | **PASS** |
| 16 | A user can later mark payment | **PASS** |
| 17 | A user can understand content-level ROI | PARTIAL |
| 18 | A user can distinguish real/demo/mock data | PASS |
| 19 | A user can complete the critical flow on mobile | **PASS** |
| 20 | A user never needs engineering terminology to finish | PARTIAL |

**14 PASS · 4 PARTIAL · 2 FAIL.** Bold entries changed in the pilot UX phase.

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

### FAIL — what still blocks her

**Complete onboarding (4).** The vertical registry marks the booking number, service menu and
locality as fields attribution depends on. No screen renders them. She can finish onboarding with
no way for a single rupee to be traced to content.

**Leave and resume (5).** Nothing is persisted between steps. An interruption means starting over.

### PARTIAL — works, with a named gap

**Understand the product (1).** The two things she does daily are still called "Blitz" and
"Studio", and the nav offers 18 destinations.

**Preview (9).** The segment breakdown exists on the ideas screen and is not carried into the
editor.

**Content-level ROI (17).** The figures are honest, but there is no per-content view; clicking a
top post lands in the script editor.

**Terminology (20).** Improved on Connections, the dashboard and leads. Blitz, Studio and parts of
the trend detail still speak our language, not hers.

## How to re-run this

There is no automated harness for these twenty statements; they are judged by walking the product.
The mechanical parts are covered by `pnpm verify:full` (44 Playwright tests across ten spec files against the standalone artefact, including the
mobile booked/paid flow, the password-reset recovery, the studio re-sync regression, the
generation estimate, the accessibility assertions and the provenance checks).
