# GrowthOS UX acceptance

Ten statements a pilot must be able to satisfy. Each is answered honestly against the code as it
stands, with the evidence. **PASS** means a non-technical owner can do it today. **PARTIAL** and
**FAIL** name what is missing.

| # | Statement | Verdict |
|---|---|---|
| 1 | A new user understands what GrowthOS does | PARTIAL |
| 2 | A new user can onboard without developer knowledge | FAIL |
| 3 | A user knows the next action on the dashboard | FAIL |
| 4 | A user understands why content is recommended | PASS |
| 5 | A user sees cost before premium generation | PARTIAL |
| 6 | A user knows whether generation succeeded or fell back | PARTIAL |
| 7 | A user can export and publish without confusion | PASS |
| 8 | A user can mark a lead converted and paid on a phone | PARTIAL |
| 9 | A user can tell which content produced attributed revenue | PARTIAL |
| 10 | A user can distinguish real, curated and demo data | PASS |

---

### 1. A new user understands what GrowthOS does — PARTIAL
The marketing page states the loop. Inside the product the two things the owner does daily are
named "Blitz" and "Studio", neither of which means anything to a salon owner, and the nav offers
18 destinations. Nothing explains the core loop on first use.

### 2. A new user can onboard without developer knowledge — FAIL
Onboarding is a two-card form with a stepper whose third step never activates. Nothing is
persisted, so there is no save-and-resume. The vertical registry's own required fields — booking
WhatsApp number, service menu, locality, all marked "attribution depends on it" — are never
rendered by any screen, so an owner finishes onboarding with no way for a rupee to be attributed.
Typing a bare domain (`auralounge.in`) fails the whole flow with "Invalid input". There is no
password reset anywhere, so a forgotten password is permanent lockout.

### 3. A user knows the next action on the dashboard — FAIL
The home surface opens with five efficiency ratios (approval rate, approved-to-published). There
is no next-best-action anywhere in the codebase, and none of the TODAY/THIS WEEK counts the pilot
needs. A brand-new brand sees a wall of 0% and ₹0 with no empty state.

### 4. A user understands why content is recommended — PASS
The Blitz card carries the concept, hook, a plain-language "why this is recommended", the format,
the offering it features, language, CTA, and a link to the trend evidence behind it. This is the
strongest screen in the product.

### 5. A user sees cost before premium generation — PARTIAL
*Fixed:* a fallback render no longer bills the premium rate, and premium seconds are only consumed
when premium footage is genuinely produced. *Still open:* the render button quotes base credits
only, so the number shown can understate the real charge; a fully-built pre-flight estimate
endpoint (`/estimate`) that returns credits, ₹ cost and blockers has no caller in the UI.

### 6. A user knows whether generation succeeded or fell back — PARTIAL
*Fixed:* the fallback is recorded in provenance (`premiumFallback`, `premiumSecondsPlanned`,
`premiumSecondsUsed`) and the renderer field states what actually ran, so the creative can no
longer claim generation that did not happen. *Still open:* none of that is surfaced in Studio, the
render is a single spinner with no progress states, and a failure toasts the raw provider or
ffmpeg exception.

### 7. A user can export and publish without confusion — PASS
One card offers download, copy caption, copy tracking link, cover download, numbered instructions
and mark-as-published, with proper copy confirmation. This is the real pilot path and it works.

### 8. A user can mark a lead converted and paid on a phone — PARTIAL
The mobile booked/paid flow exists and is tested at 390px. *Still open:* it is not reachable from
a specific lead row — the owner scrolls to the top and retypes the name and phone of the customer
whose row she was looking at, which silently creates duplicates. Saving a booking without payment
has no path to mark it paid later, which is the most common Indian salon pattern.

### 9. A user can tell which content produced attributed revenue — PARTIAL
*Fixed:* attributed revenue now means revenue actually traced to a piece of content; Content ROI
and revenue-per-post are computed from it rather than from the whole till, and the dashboard
distinguishes "traced to content" from "recorded". *Still open:* there is no per-content ROI view
— clicking a top post lands in the script editor under a likes-and-saves scoreboard.

### 10. A user can distinguish real, curated and demo data — PASS
Every provenance class has a distinct owner-facing label and description. Seeded demo revenue is
`SYNTHETIC`, the fictional trend baseline is `SYNTHETIC`, and an E2E test asserts that no "Real"
chip ever appears on demo money. Connections shows seven distinct provider states, so "waiting on
Meta approval" no longer looks identical to "connected".

---

## How to re-run this

There is no automated harness for these ten statements; they are judged by walking the product.
The mechanical parts are covered by `pnpm verify:full` (32 Playwright tests against the standalone
artefact, including the mobile booked/paid flow and the provenance assertions).
