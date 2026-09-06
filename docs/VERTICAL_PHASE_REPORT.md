# Vertical architecture phase — final report

**Question asked:** *Can GrowthOS add a new business vertical without rewriting its core trend,
creative, attribution, revenue and learning engines?*

**Answer: yes, for the engines. No, for going to market.** Adding a vertical is configuration
plus fixtures — proven three times. Making a vertical *pilot ready* is field work that no
refactor can do.

---

## A. What was audited

Every module in `packages/{shared,core,ai,analytics,db}` and `apps/web` was scanned for `salon`,
`booking`, `service`, `stylist`. Each hit was classified as leakage, deliberately vertical-scoped,
or data. Fifteen genuine leaks were fixed; six modules were kept salon-scoped on purpose; six are
data or fixtures. Full detail, in the requested file / assumption / why / desired concept /
refactor / status format: `docs/VERTICAL_ABSTRACTION_AUDIT.md`.

The most consequential finds were not cosmetic:

- `recordSalonBooking` **held the logic**, not just the name — a restaurant could not record an
  order without calling a salon function.
- The claim-safety `SUPERLATIVE` rule matched only salon nouns, so *"Best biryani in Bengaluru"*
  and *"#1 growth platform"* passed unflagged. That was a live safety hole for any new vertical.
- The generic Leads screen called `getSalonProfile`, so a restaurant would have seen an empty
  picker and the word "booking" throughout.

## B. The vertical system

`packages/shared/src/verticals/` — `types.ts` (shared vocabularies), `packs.ts` (seven packs, pure
configuration), `registry.ts` (the single lookup). Core services **read** the registry; none
branches on a vertical name, and there is no switch statement over verticals anywhere in core.
`registry.get()` falls back to `OTHER`, so an unknown key cannot crash a core path.

## C. What became generic

`Brand.vertical` · `Offering` (service / menu item / product / plan) · `Conversion.offeringName` +
`scheduledFor` · `recordBrandConversion` as the single conversion path · `BusinessProfile`
destinations · `MediaAsset.assetType` · creative patterns declared per vertical and filtered by
the assets a brand actually has · platform-wide objectives · vertical-aware UI labels and a
generic `/setup` offerings editor · claim rules that are noun-agnostic with per-vertical
extensions · `ContentPerformanceRecord.vertical` and its CTA / offering / conversion-type columns.

## D. The salon pilot is untouched

Not "should be" — verified. The `salon-pilot` and `pilot-activation` E2E suites were not modified
and still pass in full (13 tests), including the mark-booked → mark-paid flow on a phone-sized
viewport, the `wa.me` redirect with a quotable `GOS-XXXX` reference, and the premium-second
allowance. The salon keeps its own richer setup editor at `/salon`; `recordSalonBooking` still
exists as a wrapper. Existing salon data was migrated by renaming columns, never dropping them.

## E. Restaurant — the proof vertical (BETA)

`pnpm proof:restaurant` runs the entire loop against real services with mock AI providers:

```
VERTICAL    RESTAURANT · BETA
VOCABULARY  offering="Menu" conversion="Orders" cta=ORDER_NOW
REEL        225 KB 1080x1920 · 3s premium of 18s
CONVERSION  Order · Hyderabadi dum biryani · attributed=true
REVENUE     ₹850 USER_SUPPLIED/UNVERIFIED   ROI 710%
DATASET     vertical=RESTAURANT city=Bengaluru language=hinglish format=PRODUCT_REEL
            cta=ORDER_NOW offering=Hyderabadi dum biryani conversionType=ORDER
CLEANUP     proof tenant removed
```

Plus six browser tests (`e2e/tests/multi-vertical.spec.ts`): the restaurant gets its own setup
screen with no salon wording, menu items save through the generic editor, an order is recorded and
attributed with `type=ORDER` and ₹850 of revenue, and the button reads **Mark ordered**.

**BETA means the loop runs, not that a restaurant has used it.** No restaurant has.

## F. D2C and SaaS — architecture fixtures (ARCHITECTURE_READY)

Driven through the same services in `multi-vertical.itest.ts` with `PURCHASE`/`SIGNUP`
conversions, `BUY_NOW`/`START_TRIAL` CTAs and store/signup destinations. The E2E asserts a D2C
tracked click lands on the store URL and **never** on `wa.me`, and that the leads screen says
*Mark purchased*. These are fixtures. Calling them production-ready would be false.

## G. Attribution, revenue and learning stayed generic

Attribution needs a link, a click, an identity hint and an amount — none of which are vertical
concepts. The vertical decides only where the link points and what the outcome is called.
Learning reads `ContentPerformanceRecord`, where vertical is one dimension beside city, language,
format and hook. Cohort priors are static constants we author, keyed by vertical with legacy
industry aliases — never derived from another customer's data.

## H. Two real bugs found by testing, not by reading

1. **Tracking links silently ignored the requested destination.** When a link already existed for
   a post, `createTrackingLinkInternal` returned it regardless of where the caller asked to point.
   A D2C store link came back pointing at the brand's homepage. Fixed: reuse only on an exact
   destination match, otherwise mint a new code — an already-published link must never be
   repointed. Regression test added.
2. **`createBrand` never set `vertical`**, so every new brand defaulted to `OTHER` and rejected
   `BOOKING`. Found because a fixture failed; fixed at the source rather than in the test.

## I. Provider health and legal drafts

`getProviderHealth()` reports one of seven states per capability
(`NOT_CONFIGURED / MOCK / SANDBOX / LIVE / DEGRADED / ERROR / BLOCKED_EXTERNAL`), now surfaced at
`/admin`. Nothing reports LIVE without a configured credential. **No real provider credentials are
present in this environment** — the `.env` entries that looked populated were comment text, which
I verified with `od -c` after reporting it wrongly twice.

Six drafts exist under `legal/`, each opening **"DRAFT — REQUIRES LEGAL REVIEW"** and stating it
is not legal advice. I am not a lawyer and these are not approved. The real-customer gate now
refuses to open until every artefact is recorded as approved by *named counsel*; an operator's own
acknowledgement is explicitly rejected.

## J. Verification

| Gate | Result |
|---|---|
| Prettier | clean |
| ESLint (`--max-warnings=0`) | clean |
| TypeScript (`core`, `web`, `e2e`) | clean |
| Unit + integration | **186 passed / 23 files** |
| Production build | compiled, new `/setup` and `/api/.../offerings` routes present |
| Playwright | **31 passed** (salon 7, pilot activation 6, multi-vertical 6, critical path + auth 12) |
| Console errors across every vertical's pages | none |
| Worker | boots, all scheduled jobs complete, no errors |
| Restaurant proof | end to end, self-cleaning |

## Honest limitations

- Only **salon** is pilot ready. Restaurant is beta; D2C and SaaS are architecture fixtures;
  fitness and local services are declarations.
- All AI providers are mocked here, so generated copy quality is not evidence of anything.
- Cross-vertical learning is *possible* by schema but not implemented, and must not be turned on
  without a data-rights decision (OD-08).
- The pilot cockpit and KPIs remain salon-shaped by design; a second vertical would need its own
  operating definitions before it could be run as a pilot.
