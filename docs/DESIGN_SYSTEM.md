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

## Known gaps

Honest list; these are real and unfixed. Full detail in [UX_AUDIT.md](UX_AUDIT.md).

- **Touch.** Inputs are 14px, so iOS Safari zooms the page on focus. Tooltips are the only
  explanation mechanism and never fire on touch — the product explains itself exclusively to
  people with a mouse.
- **Dialogs** have no max-height or scroll containment, so a long form on a phone is unreachable.
- **Four parallel badge implementations** and five status-colour vocabularies have grown up
  alongside each other and should converge.
- **No responsive table pattern.** Wide tables (Leads is 9 columns) are unusable on a phone; they
  need a card layout below `sm`, not horizontal scroll.
- **No documented type or spacing scale.** Sizes are chosen ad hoc at each call site.
- **The compact provenance badge** degrades to a 12px unlabelled icon, so simulated revenue and
  real revenue look identical on a phone.
