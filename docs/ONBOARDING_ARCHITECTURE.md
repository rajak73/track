# Onboarding architecture

How GrowthOS asks a new business the questions it needs, why none of those questions are
hardcoded to a salon, and what has to change to support a vertical that does not exist yet.

Related: [VERTICAL_REGISTRY.md](VERTICAL_REGISTRY.md), [VERTICAL_ARCHITECTURE.md](VERTICAL_ARCHITECTURE.md),
[CUSTOMER_JOURNEY.md](CUSTOMER_JOURNEY.md).

---

## 1. The problem it solves

Setup is the only screen every customer sees and the only one they see before they trust us. It
has to do three things at once:

1. Ask **exactly** the questions this kind of business must answer — a salon needs a booking
   WhatsApp number, a D2C brand needs a store URL, and neither should be asked the other's.
2. Never lose an answer. An owner setting up on a phone between clients will close the tab.
3. Never claim a business is ready to publish when the answers that make attribution possible
   are still missing.

The previous implementation failed all three: the steps were a fixed salon script, progress lived
in React state and vanished on refresh, and "ready" was decided independently on three screens.

## 2. Shape

```
packages/shared/src/verticals/     the vocabulary   — what a kind of business is asked
packages/core/src/onboarding.ts    the engine       — steps, validation, draft, completion
apps/web/src/app/onboarding/       the surface      — wizard.tsx + steps.tsx
apps/web/src/app/api/onboarding/   the transport    — draft (GET/PATCH), complete (POST)
```

The rule that keeps this honest: **the engine knows about steps, never about salons.** There is
no `if (vertical === "SALON")` anywhere in `onboarding.ts`, the wizard, or the API routes. Adding
a vertical is a data change in `packages/shared/src/verticals/packs.ts`.

## 3. The step ladder

`ONBOARDING_STEPS` is the full ordered ladder:

| Step | Asks | Source of the questions |
| --- | --- | --- |
| `vertical` | what kind of business | `verticalRegistry.selectable()` |
| `basics` | name, description, language | fixed — every business has these |
| `location` | the area customers know them by | **only if** the vertical declares a `location` field |
| `offerings` | the things they sell, with prices | `offeringLabel`, `offeringCategories` |
| `audience` | who the content should talk to | fixed, optional |
| `conversion` | how a customer reaches them | `conversionFieldsFor(vertical)` |
| `style` | tone of voice | fixed, optional |
| `assets` | photos and videos | `keyAssetTypes` |
| `review` | what is still missing | `missingForReadiness()` |

`stepsFor(vertical)` filters the ladder. Today only `location` is conditional — a D2C brand ships
nationwide and is never asked for a locality — but the mechanism generalises: a step becomes
conditional by adding one line to `stepsFor`.

`conversionFieldsFor(vertical)` returns every field the vertical declares that a dedicated step
does not already own (`FIELDS_OWNED_BY_STEPS`). That is what stops the conversion step asking for
offerings or location a second time.

### What each vertical actually gets asked

| Vertical | Steps dropped | Conversion questions |
| --- | --- | --- |
| SALON | — | Booking WhatsApp number, locality |
| RESTAURANT | — | Cuisine, ordering/reservation link |
| D2C | `location` | Store URL |
| FITNESS, LOCAL_SERVICE, SAAS, OTHER | per definition | per definition |

This table is a description of the data, not of the code. It changes when `packs.ts` changes.

## 4. Field rendering

`VerticalField.type` (`text | textarea | number | url | phone | list`) drives everything the
input does — keyboard (`inputMode`), autocomplete, placeholder, and validation. `VerticalFieldInput`
in `steps.tsx` is the only component that renders a vertical question, so a new field type is one
switch arm, not a new screen.

Validation is `validateField()` in the engine, shared by the client (immediate, per field) and the
server (authoritative, in `missingForReadiness`). Messages are written for the owner, never for the
developer: "That does not look like an Indian mobile number. Enter 10 digits, for example
9876543210", not "expected string, received undefined".

Two normalisations are deliberate, because they are how people say these things out loud:
`normalizeUrlValue("aurasalon.in")` → `https://aurasalon.in`, and `whatsappPreview("9876543210")`
shows the exact `wa.me` link that will open, before she commits to it.

## 5. The draft: why it is on the server

`OnboardingDraft` is one row per user, created the first time setup is opened.

- **Server-side, not `localStorage`.** Setup must survive a refresh, a closed tab, a different
  phone, and a return the next day. `localStorage` survives none of those reliably.
- **Keyed by user, not by brand or organization.** The draft exists *before* either does.
- **`data` is `Json`, deliberately loose.** Which keys exist is the vertical registry's decision.
  Adding a vertical must not need a migration.
- **`saveDraft` merges, never replaces.** A step only knows its own fields; sending them must not
  wipe the earlier ones.
- **Saved at step boundaries**, not per keystroke — enough to survive a closed tab without a
  request per character. The wizard's `SaveBadge` shows `saving / saved / could not save · retry`
  and never claims success it did not get.

`resumeStep(view)` returns the first step not in `completedSteps`, so a returning owner lands
where she stopped and sees the resume banner rather than step one.

### Adding a second business

The draft is unique per user, so "Add a business" needs an explicit signal:
`getOrCreateDraft(userId, { startFresh: true })`, requested by `/app/brands/new` as
`GET /api/onboarding/draft?fresh=1`.

- If the existing draft is **unfinished**, it is resumed — a refresh halfway through adding the
  second business must not cost the answers.
- If it is **finished** (`completedAt` set), it is cleared and a new one begun. `organizationId`
  is deliberately kept: a second business is not a second account.

Without this, a spent draft was reused and "Add a business" silently renamed the first one.

## 6. Readiness

`missingForReadiness(vertical, data, offeringCount)` is the single authoritative calculation. The
wizard's review screen, the readiness summary and the dashboard's next-best-action all call it.
Nothing else decides what "ready" means.

A business is ready when it has a name, at least one offering, and every field its vertical marks
`required` — which in practice means the fields attribution depends on. A salon without a booking
WhatsApp number is not ready, because there would be nowhere for a tracked customer to land and
no way to tell which content produced which booking.

`completedAt` is set only when `missing` is empty. Finishing setup with gaps is allowed and
honest: the owner lands on the dashboard with the gaps listed as her next action.

## 7. Completion

`completeOnboarding(userId, offerings)` turns the draft into real records. It is **idempotent by
draft**: `organizationId` and `brandId` are written back, so a retry after a dropped connection
updates rather than duplicates.

Order of work:

1. Reuse or create the organization (an existing membership wins over a new org).
2. Reuse or create the brand.
3. Write the offerings.
4. Write the vertical's own answers to `BrandBrain.verticalFields` — normalised on the way in
   (URLs get a scheme, phones are normalised to a WhatsApp number). `resolveDestinations()` reads
   this to work out where a tracked CTA should land.
5. Score the brand's trends. A brand created a second ago has no `TrendBrandScore` rows, so its
   trend feed would open on a wall of "Not yet scored for this brand" — the one thing that page
   exists to tell her. Brand fit is arithmetic over the brain just written, not a model call, so
   it is cheap enough to do inline. It is wrapped in a `try` because an unscored feed is a worse
   feed, not a broken account; the `TREND_SCORING` job catches up.
6. Recompute `missing` and stamp `completedAt`.

## 8. Vertical status is shown, not hidden

Every vertical carries a `status` (`PILOT_READY`, `BETA`, `ARCHITECTURE_READY`, `COMING_SOON`).
The picker shows it, sorts by it, and disables anything not yet selectable. We would rather tell a
restaurant owner "architecture ready" than take her money for a promise. See
[REALITY_MATRIX.md](REALITY_MATRIX.md).

## 9. Failure behaviour

| Failure | What the owner sees |
| --- | --- |
| Draft fetch fails | "We could not open your setup", her answers are safe, **Try again** |
| Step save fails | `could not save · retry` in the save badge; typing stays in local state |
| Completion fails | a toast with the reason; the draft is untouched, so retrying is free |
| Completion half-succeeded | the retry reuses the org and brand the first attempt created |

There is no spinner that can run forever, and no screen that reports success it did not get.

## 10. Adding a vertical

1. Add a `VerticalDefinition` to `packages/shared/src/verticals/packs.ts` — `onboardingFields` is
   the part onboarding reads.
2. Register it in `registry.ts`.
3. Set its `status` honestly.
4. Add a case to `packages/core/src/onboarding.test.ts` proving it is asked the right questions
   and not asked the wrong ones.

No change to `onboarding.ts`, the wizard, the API routes or the database.

## 11. Tests that hold this in place

| File | Guarantees |
| --- | --- |
| `packages/core/src/onboarding.test.ts` | step ladder per vertical, field validation, URL and WhatsApp normalisation, readiness |
| `packages/core/src/onboarding.itest.ts` | draft survives leaving, merges rather than replaces, second business starts clean |
| `e2e/tests/onboarding.spec.ts` | the wizard drives end to end, resume works, readiness blocks honestly |
| `e2e/tests/critical-path.spec.ts` | setup → brand → trends → content → publish on a brand created through the wizard |
