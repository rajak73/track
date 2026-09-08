# Visual QA

How the frontend was actually checked, and what was found by looking rather than by reading code.

## Method

The standalone production artefact — the same bundle a deployment runs — served locally, driven by
Playwright, captured as full-page screenshots at 1440 and 390, and **looked at**. Reading JSX tells
you what a page contains. It does not tell you that a hero has 250px of dead space above the
headline, that "Content ROI 17190%" reads as a bug, or that a signup page promises a plan which
does not exist.

```
pnpm build
APP_ENV=development PORT=3100 node apps/web/.next/standalone/apps/web/server.js
# then drive with Playwright and screenshot
```

Do not use the dev server for this. The standalone bundle has its own working directory, copied
static assets and different font loading; every one of those has broken in a way `next dev` could
not have shown.

## Defects found by looking

| Surface | Found | Fixed |
|---|---|---|
| Homepage | Text-only hero, entire right half empty at 1440 | `LoopVisual` composition |
| Homepage | Eight uniform cards in architecture language; "Built for agencies" contradicting the SMB positioning | Outcome-led sections with varied rhythm |
| Homepage | No nav, no How it works, no pricing, no FAQ, footer with no links | All added |
| Hero | ~250px dead space above the headline after the first pass | Vertical padding reduced; re-screenshotted to confirm |
| Signup | Full-height purple slab, engineering loop along the bottom | Light layout matching the site |
| Signup | "Free plan includes 1 brand, the trend feed and 30 credits a month" — a plan that does not exist | Replaced with what actually happens next |
| App sidebar | 12 flat items; Blitz / Studio / Brand Brain / Integrations | Four labelled groups in customer language |
| Home | "Content ROI 17190%" | "Return on what it cost", multiple, capped at 100×+ |
| Home | "Explainable insights from your performance dataset"; "1 item(s) need approval in Studio" | Rewritten |
| Ideas | "40% confidence · 45 commercial · 59 rec. score"; "Creative router:" | Judgement chips, numbers behind a disclosure |

## Automated guard

`e2e/tests/customer-surfaces.spec.ts` runs at **390 and 1440** across Home, Ideas, Content,
Customers, Revenue, Performance, Connections and Setup, asserting:

- no horizontal overflow (`scrollWidth <= clientWidth + 2`);
- no plumbing in the rendered text — environment-variable names, `process.env`, `undefined`,
  `[object Object]`, `NaN`, Prisma or connection errors, or the phrase "mock publisher".

That second assertion is the one worth having. Copy regresses quietly, and a provider state
rendered with the operator's sentence instead of the owner's is exactly the kind of thing that
survives review.

It also pins the Connections page to the five customer-facing states and checks the two
capability sentences that must stay in her words.

## What is not covered

- **No pixel-level visual regression.** Screenshots were used to work, not stored as fixtures.
  A snapshot harness across every page is brittle and would mostly catch intentional change.
- **Dark mode is unverified** against the new public surfaces. The tokens exist; nothing has been
  looked at.
- **Breakpoints between 390 and 1440** (430, 768, 1024, 1280) were checked on the onboarding
  overflow sweep only, not across every surface.

## Screenshots taken during this phase

| Surface | 1440 | 390 |
|---|---|---|
| Public homepage | ✔ (full page + hero viewport) | ✔ |
| Pricing | ✔ | — |
| Signup | ✔ (before and after) | — |
| App Home | ✔ (before and after) | via customer-surfaces |
| Ideas | ✔ (before and after) | via customer-surfaces |
| Customers, Performance, Connections | ✔ | via customer-surfaces |
