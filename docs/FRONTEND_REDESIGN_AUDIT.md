# Frontend redesign audit

Every customer-facing surface, inspected as a rendered page rather than as JSX, at 1440 and 390.
Written before the redesign and updated with what was actually done.

Method: build the standalone artefact, serve it, drive it with Playwright, capture full-page
screenshots, and look at them. Reading the source tells you what a page contains; it does not tell
you that the hero has 250px of dead space above the headline, or that "Content ROI 17190%" reads as
a bug.

---

## Public site

| Route | Purpose | Verdict | What was wrong | Action taken |
|---|---|---|---|---|
| `/` | Explain the product, convert | **REDESIGN** | Text-only hero with an empty right half. Eight uniform feature cards written in architecture language — "creative router", "the recommender learns from every swipe", "Organizations → workspaces → brands", "Built for agencies" (contradicting the SMB positioning). A raw ten-chip loop. No nav. "North-star metric" as a public heading. Footer with no links. | Rebuilt from section components: hero with a product composition, eight-step loop in plain words, side-by-side differentiation, outcome-led features, honest vertical states, salon journey, trust, FAQ, closing CTA |
| `/how-it-works` | The argument in full | **NEW** | Did not exist | Built |
| `/pricing` | Price, or the honest absence of one | **NEW** | Did not exist | Founding pilot + the two things a plan will meter. No invented plan table |
| Nav / footer | Orientation | **NEW** | No navigation existed at all | Four items, accessible mobile drawer sharing the app's focus trap, footer linking only to pages that exist |

## Auth

| Route | Verdict | What was wrong | Action taken |
|---|---|---|---|
| `/login`, `/signup` | **REDESIGN** | Full-height solid purple slab in a visual language used nowhere else, with the engineering loop printed along the bottom. Signup promised "1 brand, the trend feed and 30 credits a month" — a plan that does not exist. | Light layout matching the site, "What happens next" beside the form, honest copy |
| `/forgot-password`, `/reset-password` | **KEEP** | Inherit the layout; content was already correct and honest about delivery | Inherited the new layout |

## Customer app

| Route | Purpose | Verdict | What was wrong | Action taken |
|---|---|---|---|---|
| App shell | Orientation | **REDESIGN** | Twelve flat nav items, several named for our modules: Blitz, Studio, Brand Brain, Integrations, Analytics. No grouping, so the four daily items sat among eight rarely-used ones. Sidebar shouted the organization name at someone who has one. | Four labelled groups — Every day / Customers & money / Your business / Explore — in customer language. Routes unchanged |
| `/app/b/:id` (Home) | What to do next | **REFINE** | Next-best-action card was already strong. Seven metric cards of near-equal weight. "Content ROI 17190%" — true and unbelievable. "Explainable insights from your performance dataset". "1 item(s) need approval in Studio". | ROI became "Return on what it cost", a multiple capped at 100×+. Analytics jargon rewritten. Headings match the nav |
| `/app/b/:id/opportunities` (Ideas) | Decide what to post | **REFINE** | Titled "Blitz mode". Raw scores: "40% confidence · 45 commercial · 59 rec. score". "Creative router:" exposed. Good reel-plan breakdown already present. | "Ideas for you". Scores became judgements — "Strong fit for you", "People buy from this" — with numbers behind a disclosure |
| `/app/b/:id/studio` (Content) | Edit and finish | **REFINE** | "Content Studio", "New from Blitz", "Approve an opportunity in Blitz" | Renamed to Content; internal names removed from copy |
| `/app/b/:id/leads` (Customers) | Record enquiries and money | **KEEP** | Already strong: per-row next action, mobile-first payment flow, UPI first. Only the label was ours. | Renamed to Customers |
| `/app/b/:id/analytics` (Performance) | What worked | **REFINE** | Titled "Analytics" | Renamed to Performance |
| `/app/b/:id/brain` (Business profile) | Confirm what we know | **REFINE** | Titled "Brand Brain" — our name for our data model | Renamed to Your business. AI-guess chips already correct, kept |
| `/app/b/:id/integrations` (Connections) | What is connected | **KEEP** | Rewritten into owner language in the previous phase | Unchanged |
| `/app/b/:id/studio/:id/results` | What a post earned | **KEEP** | Built in the pilot UX phase; outcome-first hierarchy already correct | Unchanged |
| `/onboarding` | Set the business up | **KEEP** | Vertical-driven, autosaving, mobile-first, readiness-honest. The logic and the layout were both built for this. | Unchanged |
| `/app/b/:id/trends`, `/competitors` | Research | **REFINE** | Named for the data, not the job | "What's trending", "Others in your trade", demoted to an Explore group |

## Operator

| Route | Verdict | Note |
|---|---|---|
| `/admin`, `/admin/pilot` | **KEEP** | Dense and functional is correct here (§85). Customer polish takes priority; operator screens are for someone who knows the system |

## What was deliberately not done

Honest about scope. These were in the brief and are not finished:

- **Content preview as a storyboard** (§41) — the reel-plan breakdown exists and is good, but it is
  a list, not a visual timeline with per-segment assets.
- **Video preview player** (§43) — still a plain container.
- **Generation progress stages** (§45) — states are honest but not staged into "Creating the
  hook" / "Adding subtitles".
- **Responsive table strategy** (§61) — leads works on mobile; other tables are not standardised.
- **Dark mode** (§71) — tokens exist and are unverified against the new surfaces. A superb light
  experience was the priority.
- **Visual regression harness** (§81) — screenshots were used to work, not pinned as fixtures.
