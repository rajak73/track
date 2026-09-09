# GrowthOS design system

What exists today, where it is authoritative, and where it stops. This describes the code as it
is — not an aspiration. If something here is wrong, the code moved and this file did not.

## Where things live

| Layer | Location | Notes |
|---|---|---|
| Tokens | `apps/web/src/app/globals.css` | ~80 CSS custom properties in oklch, plus Tailwind v4 `@theme inline`. There is **no** `tailwind.config` file. |
| Primitives | `apps/web/src/components/ui/` | badge, button, card, dialog, dropdown-menu, input, label, misc, switch, table, tabs, tooltip |
| App components | `apps/web/src/components/app/` | charts, empty-state, page-header, provenance-badge, **provider-state**, shell, stat-card, status-badge |
| Formatting | `apps/web/src/lib/format.ts` | `formatInr`, `formatNumber`, `formatDateTime`, `labelize` |

Not a single inline colour hex appears in any route: colour only ever comes from a token. Keep it
that way — it is what makes dark mode and future theming a token change rather than a sweep.

## Colour tokens

Semantic, not literal. `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`,
`--success`, `--warning`, plus `-foreground` pairs, `--background`, `--card`, `--popover`,
`--border`, `--input`.

Never introduce a raw colour. If a new meaning is needed, add a semantic token.

## Badge variants

`default · secondary · outline · success · warning · destructive · info · muted`

**Choose by meaning, not by colour.** `success` means the thing genuinely works; `warning` means
it looks on but is not; `muted` means it is simply not set up. This distinction is load-bearing —
see "Truth-telling components" below.

## Truth-telling components

Two components exist specifically so the product cannot overstate itself. Prefer them over
hand-rolled badges every time.

### `ProvenanceBadge` — where a number came from
Backed by `PROVENANCE` in `packages/shared/src/provenance.ts`:

| Class | Owner-facing label | Means |
|---|---|---|
| `REAL` | Real | Fetched from an authorized API, live webhook or verified payment |
| `CURATED` | Curated | A human verified something that actually happened |
| `USER_SUPPLIED` | You supplied | Entered by the business; not independently verified |
| `SYNTHETIC` | Simulated | Generated for illustration. Never a real metric |
| `MOCK` | Demo data | Produced by a mock provider while credentials are absent |

`observedFact` is true only for `REAL` and `CURATED`. Anything else must never be described to a
customer as fact.

### `ProviderStateBadge` — whether a capability actually works
Backed by `getProviderHealth()`. Seven states, never collapsed to a boolean:

| State | Owner-facing | Tone |
|---|---|---|
| `LIVE` | Connected | success |
| `SANDBOX` | Test mode | info |
| `DEGRADED` | Needs attention | warning |
| `BLOCKED_EXTERNAL` | Waiting on approval | warning |
| `NOT_CONFIGURED` | Not connected | muted |
| `MOCK` | Demo mode | muted |
| `ERROR` | Not working | destructive |

Pass `audience="operator"` to show the exact state name instead.

## Layout rules learned the hard way

**Grid items need `min-w-0`.** A grid item defaults to `min-width: auto`, so it grows to its
widest unbreakable child — a long content title or a wide table — and takes the whole page
sideways with it. Four screens overflowed a 390px phone for exactly this reason. Any grid holding
a card that can contain a table or long text needs `*:min-w-0`.

**Tables scroll inside themselves, pages never scroll sideways.** `Table` already wraps in
`overflow-x-auto`; that only works if its ancestor is allowed to shrink (see above).

**Tab lists scroll.** `TabsList` is `max-w-full overflow-x-auto`, because an inline-flex list of
four triggers is wider than a phone.

## Patterns added in the pilot UX phase

**Next-best-action card.** One instruction, one button, above everything else on Home. Fed by
`getNextBestActions()`, which is deliberately deterministic — ordering the owner's day is a product
decision with a right answer, not something to hand to a model.

**Cost confirmation before spend.** `RenderConfirm` asks the server what the work will actually
cost and shows credits, the resulting balance, premium seconds and any blocker before charging
anything. Any future action that spends the customer's money should follow this shape: never quote
a constant, never charge before showing.

**Per-row next step.** `LeadNextAction` shows the one thing outstanding for that row — nothing yet,
"Mark paid", or the amount collected — instead of a global form that makes the owner retype who she
was looking at.

**Saved / Unsaved state.** Anything with an editable form states which it is. Whether her typing is
safe is not something an owner should infer.

**Modal drawer.** The mobile navigation is `role="dialog"` + `aria-modal`, traps Tab at both ends,
closes on Escape, and returns focus to the button that opened it. Any future drawer or sheet must
do the same.

**Mobile-safe inputs.** Controls are `text-base sm:text-sm` — 16px on phones so iOS does not zoom
the page on focus, 14px from `sm` up so desktop density is unchanged. Never drop a bare `text-sm`
onto an input.

**Button groups are radiogroups.** A group of buttons conveying a choice needs
`role="radiogroup"` + `role="radio"` + `aria-checked`, not colour alone.

## Patterns added in the pilot UX closure phase

**Fields rendered from data, never from a screen.** `VerticalFieldInput` is the only component that
renders a vertical's question. Its `type` decides keyboard, autocomplete, validation and hint, so a
new kind of question is a switch arm, not a new screen. No component in `apps/web` branches on a
vertical name.

**A step boundary is a save point.** Long flows persist to the server when a step is left, not on
every keystroke, and show `saving / saved / could not save · retry`. Typing stays in local state on
a failure, so a retry costs nothing.

**No spinner without an exit.** A load that can fail renders an error card with what happened, a
reassurance about what was kept, and a retry button. `OnboardingWizard`'s `loadFailed` branch is
the reference: an endless "Loading your setup…" is a dead end, not a loading state.

**One question, one answer, one component.** A number the product cannot stand behind is not
printed. `MetricGrid` shows "—" with a `ProvenanceBadge` where reach was never measured, and prints
the tracked figures beside it under "Counted by GrowthOS". `SimulatedDataNotice` carries the
sentence explaining which is which.

**Permissions come from `can()`.** No screen writes `["OWNER","ADMIN"].includes(role)`. A unit test
(`permission-parity.test.ts`) fails the build if one does, because a form that looks editable and
cannot be saved is worse than no form.

**Provider claims come from the factory.** A status badge asks the thing that does the work
(`getEmailProvider`, `s3Configured`) rather than re-reading environment variable names. Two
derivations of the same truth is one derivation that will eventually lie.

## Public site vs product (added in the frontend phase)

Three experiences, three visual registers, one vocabulary. They must not blur into each other.

| | Public site | Customer app | Operator |
|---|---|---|---|
| Chrome | `SiteHeader` / `SiteFooter`, four nav items | `AppShell`, grouped sidebar | Same shell, admin routes |
| Rhythm | `Section` — `py-16 sm:py-20 lg:py-24`, `max-w-6xl` | Page header + cards, `p-5`/`p-6` | Dense tables |
| Register | Persuade | Orient and act | Inform |
| Polish priority | Highest | High | Functional |

**Sections are components, not a page.** `apps/web/src/components/site/sections.tsx` exports
`Hero`-adjacent pieces — `ProductLoop`, `Differentiation`, `Outcomes`, `UseCases`, `SalonJourney`,
`Trust`, `Faq`, `ClosingCta` — plus `Section` and `SectionHeading` for rhythm. `/` and
`/how-it-works` compose from the same set, so a copy fix lands in both.

## Typography

Two families, loaded once, self-hosted by `next/font` at build time.

| Role | Family |
|---|---|
| Everything | Inter (`--font-inter`) |
| Devanagari glyphs | Noto Sans Devanagari (`--font-devanagari`) |

Devanagari sits in the `--font-sans` stack **after** Inter rather than behind a language class, so
a Hinglish string resolves glyph by glyph without anyone tagging its language. `system-ui` was
doing this work before, which meant the product looked like a different product on every device an
Indian owner actually uses.

| Use | Class |
|---|---|
| Page title (app) | `text-2xl font-semibold tracking-tight` |
| Marketing h1 | `text-[2.6rem] sm:text-6xl font-semibold leading-[1.05] tracking-tight` |
| Marketing h2 | `text-3xl sm:text-4xl font-semibold tracking-tight` |
| Card title | `text-[15px] font-semibold` |
| Body | `text-sm leading-relaxed`, `text-muted-foreground` for secondary |
| Marketing body | `text-base sm:text-lg leading-relaxed` |
| Eyebrow | `text-xs font-semibold uppercase tracking-wider text-primary` |
| Metric | `text-2xl font-semibold tabular-nums` |

`text-pretty` on every marketing heading and lead paragraph: it stops a two-word orphan on the last
line, which is most of the difference between "designed" and "generated" at a glance.

Always `tabular-nums` on figures that change — a metric that shifts width as it updates reads as a
glitch.

## Composition rules learned in this phase

- **A hero needs something to look at.** The old one was text with an empty right half at 1440.
  `LoopVisual` is the argument drawn, not decoration, and it carries its own "Illustrative example.
  Not a customer result." line because a composition with rupee figures in it will be screenshotted.
- **Vertical rhythm beats card count.** The homepage alternates `border-t` sections against
  `bg-muted/40` rather than stacking equal cards. Eight identical cards is the shape of a template.
- **One accent, used sparingly.** Purple marks the primary action, the eyebrow and the recommended
  thing. A full-height purple slab (the old auth layout) is a different product.
- **Numbers get a judgement first.** "Strong fit for you" above, "40% evidence" behind a
  disclosure. See `SignalChip` in the ideas screen.
- **Cap a number before it becomes unbelievable.** "17190%" was arithmetically true and read as a
  bug; "100×+" is the same fact in a form someone can hold.

## Responsive data lists

**One strategy, in the primitive.** `<Table layout="cards">` is a real `<table>` above `md`, where
density helps, and below `md` the same elements restyle into stacked cards — header row hidden,
each row a card, each cell showing its `data-label` beside its value.

The conversion is CSS in `globals.css`, not a branch in each page, and the markup does not change.
That is the point: semantics, screen-reader behaviour and row-based selectors all survive the
breakpoint. A page that hand-rolls its own mobile list will drift from this one and be the version
nobody tests.

Give every cell a `data-label` except the row's headline, which stays full-width and left-aligned.
Desktop-only width clamps need an `md:` prefix or they clip mid-word inside a card.

`layout="scroll"` remains for the rare grid whose columns only mean something read against each
other. The scroll wrapper is present in both modes — a dense table still needs somewhere to go on a
narrow laptop, which is a defect this rule introduced once already.

## Content-creation components

Three components own the states the generation pipeline can be in. Do not build a second visual
language for any of them — see [CONTENT_CREATION_UX.md](CONTENT_CREATION_UX.md).

| Component | Owns |
|---|---|
| `Storyboard` | The planned reel: segments, sources, premium seconds, on-screen text |
| `ReelPlayer` | The 9:16 frame and all six media states, including "unavailable" |
| `GenerationProgress` | Step-based progress, STILL_RUNNING, failure, completion |

**Never a percentage the backend cannot measure.** A stepper is honest; "73%" from a four-state job
machine is not.

## Overlays

`useFocusTrap` (`lib/use-focus-trap.ts`) is the single implementation — Escape closes, Tab wraps at
both ends, focus returns to the opener. Both the app shell's drawer and the public mobile nav use
it. Any new drawer, sheet or modal uses it too; a second copy will drift and the drifted one will
be the accessible-in-name-only version.

## Known gaps

Honest list; these are real and unfixed. Full detail in [UX_AUDIT.md](UX_AUDIT.md).

- **Touch.** Inputs are fixed (16px on phones), but tooltips are still the only explanation
  mechanism in several places and never fire on touch.
- **Dialogs** have no max-height or scroll containment, so a long form on a phone is unreachable.
- **Four parallel badge implementations** and five status-colour vocabularies have grown up
  alongside each other and should converge.
- **No responsive table pattern.** Wide tables (Leads is 9 columns) are unusable on a phone; they
  need a card layout below `sm`, not horizontal scroll.
- **No documented type or spacing scale.** Sizes are chosen ad hoc at each call site.
- **The compact provenance badge** degrades to a 12px unlabelled icon, so simulated revenue and
  real revenue look identical on a phone.
- **Form labels** are fixed in the booking/payment flow; the rest of the app still has many
  controls without an associated label.


## Creator Mode surfaces

No new tokens, components or patterns. Creator surfaces are built from the same `Card`,
`StatCard`, `Table layout="cards"`, `Badge` and `ProvenanceBadge` primitives as the business
surfaces, at the same breakpoints (390 / 430 / 768 / 1024 / 1440).

Two conventions are worth stating because they are honesty rules wearing visual clothes:

- **`ProvenanceBadge` appears wherever a creator metric appears.** Manual entries badge as
  *Entered by you*; demo data badges as *Simulated*. A creator metric with no badge is a bug.
- **Empty state, never a zero row.** A published post with no numbers renders "No numbers yet"
  spanning the metric columns. Rendering `0` there would be a claim that the post failed.

Onboarding controls are plain buttons and inputs with large targets and a single column — the mode
picker and niche grid are the first screens a creator sees, and most will see them on a phone.
