# GrowthOS — UX & productization audit

_Generated from a 21-surface code audit; every P0/P1 that fed the implementation plan was
re-checked by an independent adversarial verifier before being acted on._

**53 P0 · 166 P1 · 85 P2** across 21 surfaces.

## Re-audit status (pilot UX closure phase)

Every one of the 53 P0 findings below was individually reproduced against the code at `aac964b`
by reading the current source — not carried forward on trust. Every verdict that let a finding off
the hook was then adversarially challenged, and **nine were overturned**, which is the reason this
count is believable rather than flattering.

**24 of the original 53 P0s are still real, and 13 of those block the customer journey.** Twenty are genuinely fixed by the phases that landed since the audit was written (provenance on money and trends, the real-customer data gate, the render estimate, media portability, ffmpeg in the bundle, the operator/customer identity split, the dashboard next-best-action, password-reset *mechanics*, the mobile focus trap), and nine were real defects graded far above their true severity. But the audit's original grading was directionally right where it mattered most: the remaining blockers cluster in exactly two places — **onboarding (a bare domain kills brand creation; a partial failure strands her; the Brand Brain is invented and announced as fact)** and **the honesty of what the product shows about publishing (mock Instagram posts with fake "View post" links and invented view counts, unlabelled, feeding the dashboard and Analytics)**. Neither cluster is credential-blocked; both are ours to fix. **Pilot readiness: not yet.** A Mumbai salon owner today can be stopped at the first screen by typing `aurasalon.in`, can be shown services and prices she never entered as confirmed facts, can be shown fabricated reach as her performance, and — in production, the only environment she would ever use — cannot recover a forgotten password by any route that exists in the code. Nothing here needs Meta, a lawyer, or a host; it needs roughly one focused phase.

Note on severities below: where an `ALREADY_FIXED` verdict was overturned to `CONFIRMED`, the severity field was left stale at `NONE`. The severities in these tables are the challenge-corrected ones.

## Closure status (end of the pilot UX closure phase)

The 13 customer-blocking P0s from the re-audit below have all been fixed, along with the
lead-payment ordering regression the re-audit caught and several defects it filed as new. What
follows records what changed, so the next audit can check the claim rather than take it.

| # | Finding | What it is now |
|---|---|---|
| 21 | Bare domain kills brand creation | Setup normalises `aurasalon.in` → `https://aurasalon.in` in one place (`normalizeUrlValue`), validated per field with a message an owner can act on. Covered by `onboarding.test.ts` and `onboarding.spec.ts`. |
| 37 | Partial onboarding failure strands her | The draft is a server row; `completeOnboarding` writes its `organizationId`/`brandId` back and reuses them, so a retry after a dropped connection updates rather than duplicates. |
| 20 | Password reset has no delivery | A real sender exists (`packages/integrations/src/email`, Resend or Postmark over plain HTTPS — no new dependency). `emailDeliveryConfigured` now asks the factory, so a key without `EMAIL_FROM` reports the channel as unconfigured instead of claiming a link was sent. A provider rejection returns `channel: "none"`, never "check your email". |
| 22 / 31 | Brand Brain invented and announced as fact | `BrandBrain.aiSuggestedFields` records every field a model filled in. The editor shows an "AI guess" chip per field and a banner naming them; pressing Save confirms only what she actually touched, never the whole record. |
| 18 / 3 | Mock publications look real | The mock publisher no longer returns an instagram.com URL. `Publication.providerKind` is written at publish time. The Studio card drops "View post", says nothing was posted, and splits measured reach from clicks we count ourselves. `PostMetricSnapshot.sourceClass` and `ContentPerformanceRecord.sourceClass` are written, and the dashboard, Analytics, the timeline and the learning loop all exclude unmeasured reach while keeping clicks, enquiries, bookings and money. |
| 34 | Premium seconds destroyed by a plan change | Purchased seconds are a durable balance (`Organization.premiumSecondsPurchasedUsed`); the plan allowance is spent first; a plan change no longer resets `currentPeriodStart`. |
| 8 | Client gives up before the provider does | `waitForJob` waits 720s — above `VIDEO_TIMEOUT_MS` — backs off to 5s polls, and on giving up says the render is still running and warns against paying twice, with code `STILL_RUNNING` rather than `TIMEOUT`. |
| 30 | "Create opportunity" false success | The route returns `created` and a reason (`AT_LIMIT` / `NO_FIT`); the button reports what happened and does not redirect to an unchanged queue. |
| 32 | EDITOR gets an unsavable form | Every screen asks `can(role, permission)`. `permission-parity.test.ts` fails the build if any screen writes its own role list again. |
| 50 / 10 | "Continue with OAuth" that creates a mock account | The dialog is titled "Add a demo account" and says what actually happens, including when credentials exist but the consent flow does not. |
| 12 | Storage reports LIVE on half-configured S3 | Both the factory and the status board read one predicate, `s3Configured()`. |
| 46 / 47 | Repeat customer's unpaid booking unsettleable | An outstanding conversion now outranks a settled one; the paid badge shows the total and sits beside "Mark paid". |
| 28 | No per-content ROI view | `/app/b/:brand/studio/:content/results` — revenue, cost by kind, net, return, cost per enquiry, and reach only where a platform measured it. The dashboard's top-content rows link here. |

Also fixed, filed by the re-audit as new: the setup wizard's endless "Loading your setup…" on a
failed draft fetch; "Add a business" reusing a spent draft and renaming the first business; the
offerings list surviving only as a count, so a closed tab lost the menu; and a newly created brand
opening its trend feed on a wall of "Not yet scored for this brand".

Still open and external: provider credentials, Meta App Review, an email sender, legal sign-off, a
host. See [PILOT_READINESS.md](PILOT_READINESS.md).

## 2. CONFIRMED and customer-blocking — the phase work list

Ordered by how hard they block the journey: she cannot get in, then she is told untrue things about her business, then money and outcomes are misreported, then surfaces that dead-end a task.

| # | Title | File | Concrete fix | Sev |
|---|---|---|---|---|
| 21 | Bare domain in Website kills brand creation with an undiagnosable "Invalid input" toast | `packages/shared/src/schemas.ts:38` (+ `apps/web/src/app/onboarding/wizard.tsx:223`) | Replace `z.url()` with a shared `websiteSchema` that preprocesses: trim, and prepend `https://` when the value has a dot and no `://`, so `aurasalon.in` / `www.aurasalon.in` / `https://…` all normalise. Then stop the blind toast: the 422 already carries per-issue paths in `error.details` (`api.ts:49`) and `ApiError` already keeps them (`fetcher.ts:36`) — in the wizard catch (95-99) map `path[0]` to field state and render the message under that Input. Add `inputMode="url"`, a "just your domain is fine" hint, a schema unit test, and a bare domain in `critical-path.spec.ts:32`. | P0 |
| 37 | Partial onboarding failure leaves an orphan brand; retry hits an "Upgrade to add more" wall | `apps/web/src/app/onboarding/wizard.tsx:95` | Hold the created brand in state (`setBrandId(b.id)` right after the POST) and skip the create step on retry, so the retry resumes at extraction. In the catch, when a brand id exists, change the CTA to "Continue setting up <brand>" and say "Your brand was saved — we couldn't finish teaching the Brand Brain". Server backstop: in `brand-brain.ts` `createBrand`, return the existing brand instead of throwing when the org is at its cap and a same-named brand exists. Integration test: `createBrand` twice in a FREE org yields one brand, no `ForbiddenError`. | P1 |
| 20 | Password reset has no delivery, and the documented "fix" makes the lockout silent | `packages/core/src/password-reset.ts:92-99`, `:167` | The token machinery is good; the delivery half does not exist. (a) Ship a mailer, or (b) build the operator reset the UI already promises (`forgot-password/form.tsx:29-31` and `provider-health.ts:234` point at a capability with no implementation — recovery today is psql plus a hand-made bcrypt hash). Either way, fix the env divergence first: lines 99 and 167 use raw `env.APP_ENV === "production"`, the only env check in the repo bypassing `currentEnvironment()`; with `APP_ENV` unset or `"Production"` every other guard reads production while this flow prints a working reset link on screen to anyone who types a known email. Route it through `isProductionLike()` and add a boot blocker for unset `APP_ENV`. | P0 |
| 22 | With no website/Instagram/description, the Brand Brain is invented by the LLM and announced as ready | `packages/core/src/brand-brain.ts:275` | Delete the `"(no material — infer sensible defaults for this industry)"` instruction, and when `gathered.length === 0` skip the LLM call entirely and return an error explaining no source was supplied. In the wizard: require at least one source before the submit button enables (`wizard.tsx:273`), or route her to a brain review screen instead of `/opportunities`, and stop firing `toast.success("Your Brand Brain is ready")` (`:92`) when nothing was read. | P0 |
| 31 | No AI-suggested vs owner-confirmed distinction anywhere — invented facts are indistinguishable from confirmed ones | `apps/web/src/app/app/b/[brandId]/brain/editor.tsx:114`, `packages/db/prisma/schema.prisma:311-356` | Add `fieldOrigins Json @default("{}")` to BrandBrain mapping each key to `AI_SUGGESTED | EXTRACTED_FROM_SOURCE | OWNER_CONFIRMED`. Stamp it in `brand-brain.ts:294-321` on the `keep()` merge and flip to confirmed in `updateBrandBrain`. In the editor reuse the existing `ProvenanceBadge` pattern: an amber "We guessed this — confirm it" chip per unconfirmed field, an unconfirmed count with "Confirm all". Prefer suppressing unconfirmed products/USPs from caption and trend-keyword use (`generation.ts:174/188/662/684/709`, `trends/service.ts:304-310`) so a guess cannot reach a published Reel. | P0 |
| 18 | Mock publications render as real Instagram posts — fake "View post" link and invented metrics, no marker in Studio | `apps/web/src/app/.../studio/[contentId]/editor.tsx:771-802` | Add `providerKind` and `publishMode` to the client `Publication` interface (80-97) — the field is already serialized — and pass it through `page.tsx:25-27`. When `providerKind === "MOCK"`: suppress the `View post` anchor entirely (it resolves to nothing), hide or label the metrics grid, and render "Practice post. This was not posted to Instagram, and these numbers are made up." using the existing `SimulatedDataNotice`. Gate the entry point: with no live publisher, hide Schedule / Publish now (988-1003) and leave the honest ExportPanel path. Update `critical-path.spec.ts:124`, which currently *asserts* the misleading link. | P0 |
| 3 | MockPublisher-fabricated views and engagement are rendered as real performance, dashboard-wide | `packages/core/src/content/publishing.ts:207`, `apps/web/src/app/.../analytics/page.tsx:74` | Write the provenance the schema already has: set `sourceClass` on the snapshot (`MOCK` for mock publishers, `USER_SUPPLIED` for EXPORT — better, synthesise no metrics at all for EXPORT). Add `sourceClass` to `ContentPerformanceRecord` and carry it in `performance.ts:97`. In `analytics-service.ts`, split reach the way revenue was split: observed totals plus a `simulatedPublications` count. Label it on Analytics (stat grid, Top content, Top hooks), on the dashboard tile (`page.tsx:149`, `:178`) and in the editor metric grid. Test in the style of `salon-pilot.itest.ts:258`. | P0 |
| 34 | Premium seconds the owner paid for are destroyed by any plan change mid-period | `packages/core/src/credits.ts:159-165` | Make purchased seconds a durable balance instead of a query over `paidAt >= currentPeriodStart`: add `purchasedSecondsBalance` to Subscription, increment it in `fulfilOrder`'s CREDIT_PACK branch (`billing.ts:126-133`), read it in `getPremiumBudget`, draw from plan seconds first. Write a ledger line when a pack grants seconds and when they are spent so Billing can show where they went. Itest: buy PACK_500, assert 30s, change plan, assert the unconsumed 30s survive. | P1 |
| 8 | Client gives up at 180s while the provider is allowed 420s — a successful, already-charged render is reported as failed | `apps/web/src/lib/fetcher.ts:59` | Drop the client deadline for job waits (or raise it past `VIDEO_TIMEOUT_MS` × maxAttempts) and give TIMEOUT its own shape so callers can tell "we stopped watching" from "it failed". In `editor.tsx` `run()`, on a TIMEOUT do not `toast.error` — refresh and show "Still creating your reel — we'll have it here when it's done", move `router.refresh()` into `finally`, and disable the render button while a VIDEO_RENDER job is QUEUED/PROCESSING (credits dedupe by referenceKey; provider USD does not). Same for `wizard.tsx:83`/`:91`. | P1 |
| 30 | "Create opportunity" reports success from an unrelated job and can claim success when nothing was created | `apps/web/src/app/.../trends/[trendId]/create-button.tsx:19` | The route already returns `created` and `ids`; type them and use them. Delete the `waitForJob` gate on the mirrored TREND_SCORING job (it never creates anything and its failure is unrelated to a row already committed). Branch as `blitz.tsx:187-192` already does: `created > 0` → success + redirect; `created === 0` → "No new opportunity from this trend — your deck is full (40 undecided) or this trend is no longer active", and no redirect. Optionally return a `skippedReason`, and hide the button for inactive trends. | P1 |
| 32 | EDITOR gets a fully editable setup form that always fails on save with "Missing permission brand:update" | `apps/web/src/app/app/b/[brandId]/salon/page.tsx:33` | Replace the hardcoded `["OWNER","ADMIN","EDITOR"].includes(ctx.role)` with `can(ctx.role, "brand:update")`; same at `setup/page.tsx:47` (identical bug, same permission). Add a read-only line explaining who can change it. Then decide the product question deliberately — if a salon manager *should* maintain the menu, add `brand:update` (or a narrower `brand:profile:update`) to EDITOR instead. EDITOR is the **default invite role** (`team/actions.tsx:23`), so the first teammate an owner adds lands in this trap. Extend `security.itest.ts` past its VIEWER-only case. | P1 |
| 50 | Integrations page is written for a backend engineer and blocks "connect my Instagram" | `apps/web/src/app/.../integrations/page.tsx:200-219`, `integrations/actions.tsx:60-81` | Make the connect path honest first: `actions.tsx:81` promises "Continue with OAuth" when no OAuth exists and a MOCK account is created — wire real OAuth or drop the branch (see #10). Replace `{providerKind === "MOCK" ? "mock publisher" : "live"}` (`page.tsx:90`) with an outcome sentence and stop showing a green CONNECTED badge on a mock account. Stop rendering the invented `followers: 1200` default (`social-accounts.ts:48`). Rewrite the env-var copy at `:200-219` ("Needs SHOPIFY_API_KEY", "Needs RAZORPAY keys", "/api/webhooks/whatsapp", "type is sniffed server-side", "architected for V1.1") into outcomes. Give `ProviderHealth` a separate owner-facing `detail` so operator prose stops leaking here. | P1 |
| 12 | Storage reports LIVE on a half-configured S3, while every reel is written to container-local disk | `packages/core/src/provider-health.ts:214` | Derive from the factory, not from env: `getStorage(env).name === "s3"` (core already imports `@growthos/integrations`). `provider-health.ts:214` checks driver + bucket; `storage/index.ts:271` requires bucket **and** both keys and otherwise silently returns `LocalStorageDriver`. Align the two other re-derivations (`config.ts:204`, `env-guards.ts:93`) and **correct `env-guards.test.ts:95-106`, which currently asserts the wrong behaviour** (`blockers === []` for production + `STORAGE_DRIVER=s3` with no bucket and no keys). Add the missing `getProviderHealth` test with `resetStorageCache()`. Consequence when it fires: media 404s after the next redeploy, unrecoverable, having said "Connected". | P2 severity, catastrophic impact |

## 3. CONFIRMED but not customer-blocking

Real, unfixed, lower priority. Several are one-line fixes worth folding into the phase above.

| # | Title | File | Concrete fix | Sev |
|---|---|---|---|---|
| 46 / 47 | A repeat customer's unpaid booking shows a stale "Paid ₹X" badge and can never be settled | `apps/web/src/app/.../leads/lead-next-action.tsx:59-67` | The component returns the `paid` badge **before** the `if (unpaid)` branch, so any lead with one prior paid conversion never offers "Mark paid" for a newer booking. `listUnpaidConversions` has no UI caller anywhere. Evaluate `unpaid` first, or render both badge and button. Add an e2e leg that books the same phone twice. Also still missing: a per-row way to *record* a booking (`bookings/route.ts` has no `leadId`), and duplicate leads when phone is omitted or formatted differently (exact-string dedupe, no normalisation anywhere in the repo). | P1 |
| 19 | The render estimate omits provider-side credits, and the server still gates on base credits | `packages/core/src/premium-render.ts:84-86`, `.../content/[contentId]/render/route.ts:13` | The dialog quotes `base + ceil(premiumSeconds*4)`; `generateFinal` then adds `img.credits` (411), `tts.credits` (445) and `gen.credits` (479) before `consumeCredits` (578). A VOICEOVER_REEL is quoted 12 and charged 13 today; with FAL live a GENERATIVE_VIDEO is quoted 92 and charged 112-122 under a dialog headed "Nothing is charged until you confirm." Fold provider credits into the estimate, have `render/route.ts:13` assert the same total instead of `baseCredits`, disable Create when the estimate fetch fails, and add an itest asserting `estimate.totalCredits` equals the ledger delta. | P1 (P0 the day FAL goes live) |
| 10 | "Continue with OAuth" always creates a mock account — no OAuth route exists | `apps/web/src/app/.../integrations/actions.tsx:81` | There is no start route, no callback, no token exchange, and the POST schema cannot even carry `providerKind` (`social-accounts/route.ts:13`), so `connectSocialAccount` always defaults to `MOCK`. Delete the `live` branch until a real flow exists (single honest label + description), drop the `META_APP_ID`/`YOUTUBE_CLIENT_ID` reads at `page.tsx:57-58`, and tighten `critical-path.spec.ts:112`, which tolerates either label. Dormant only because the env vars are empty in every `.env` in the tree. | P1 (P0 the day a credential arrives) |
| 52 | Swipe-to-approve has no in-flight guard — a double swipe (or a tap on the frozen card) charges twice | `apps/web/src/app/.../opportunities/blitz.tsx:200-213` | `busy` gates all four buttons and none of the swipe path. Add `if (!canDecide || busy) return;` in `onPointerDown` and re-check in `onPointerUp`; clear `drag` on approve so a stale `dx > 120` cannot re-fire on a plain tap; animate the card out so she has no reason to fling again. Server backstop: `decideOpportunity` should no-op on an already-decided opportunity, or the route should enqueue SCRIPT_GENERATION only on an actual transition. | P1 |
| 35 | Raw worker/provider exception text is returned by the jobs API and toasted verbatim | `apps/web/src/app/api/jobs/[jobId]/route.ts:27` | `job.error` is the raw `err.message`, shipped as *success data* in a 200, and toasted at six UI sites. Persist an `errorKind` alongside the raw text (`errors.ts:70-101` already computes it and discards it), return `{errorKind, errorMessage, correlationId}` and keep the raw string in logs — the policy `api.ts:74-78` already applies to the synchronous path. Map to recovery copy with money reassurance; pass AppError messages through unchanged. Unit test: the route body never matches `/ffmpeg|api[- ]key|schema validation|fal |sarvam|prisma/i`. | P1 |
| 24 | "Mark exported" after publishing downgrades the publication and drops it out of analytics sync | `packages/core/src/export-publishing.ts:213-215` | The upsert unconditionally writes `status: "EXPORTED"` on a key shared with `markManuallyPublished`. Guard it (the API publish path already does exactly this at `content/publishing.ts:28`): never rewrite a PUBLISHED row. Disable the button when `alreadyPublished` (the flag is already passed and used only to relabel the other button). Consequence: the frozen `ContentPerformanceRecord` shows 0 leads / ₹0 forever in Top content and skews "Best time so far". Regression test beside `pilot-activation.itest.ts:213`. | P1 |
| 38 | Form labels are never associated with their inputs — ~100 of ~130 controls have no accessible name | `apps/web/src/components/ui/label.tsx:6-18` | `Label` is a bare Radix pass-through that generates no `htmlFor`. Cheapest durable fix: a shared `Field` wrapper using `useId` to wire `htmlFor`/`id` automatically — that alone fixes `brain/editor.tsx:33` for every field it renders. Then the journey-order stragglers: Add-a-lead (`leads/actions.tsx:74-110`), Record-revenue (`revenue/actions.tsx:116,126`), offerings editor, salon setup, Studio. Convert placeholder-only controls too. Widen `accessibility.spec.ts:46-70` beyond the booking dialog. Auth, onboarding and the booking dialog are already correct. | P1 |
| 11 | EXPORT placeholder accounts render as a green "CONNECTED · live" Instagram account | `apps/web/src/app/.../integrations/page.tsx:90` | The provider-health rewrite landed; this residual boolean did not. `ensureExportAccount` (`export-publishing.ts:240-255`) creates `SocialAccount` rows with `providerKind: "EXPORT"`, `status: "CONNECTED"`, handle `manual-instagram`, 0 followers, and `listSocialAccounts` does not filter them — so the card reads "@manual-instagram · 0 followers · live · CONNECTED" for an account that can never publish, directly contradicting the "Waiting on approval" row two cards below. Render `providerKind` honestly (EXPORT → "manual upload", MOCK → "demo") or exclude EXPORT rows from that card. | P2 |
| 28 | No per-content ROI; clicking a top post lands on the script editor | `apps/web/src/app/.../studio/[contentId]/editor.tsx:786` | All three "top content" links (dashboard, analytics, revenue) land on Edit/Script/Versions/Publishing with a seven-tile vanity grid and no leads, bookings, cost or attributed revenue — while `ContentPerformanceRecord` carries all of it. Extend `contentInclude` to load the item's performance record and render views → tracked clicks → leads → bookings → attributed revenue → `generationCredits` cost above the tabs, naming the attribution model as the revenue page already does. | P2 |
| 42 | The Playwright-against-standalone switch is four-fifths done | `playwright.config.ts:37-47`, `scripts/free-e2e-port.mjs` | The important half landed (E2E now boots the shipped artefact). Residual, ~10 minutes: add `HOSTNAME: "127.0.0.1"` (the standalone server binds `process.env.HOSTNAME || '0.0.0.0'`, and container CI sets HOSTNAME to the container id — symptom is a silent 240s timeout); set `reuseExistingServer: false`; make the port guard exit non-zero instead of falling through after 15s; add `pnpm db:seed` to `verify-e2e.sh`. Stale prose at `verify-e2e.sh:8` and `README.md:233/241` still describes the `next start` world. | Test infra |

## 4. BLOCKED_EXTERNAL

**Zero.** Not one of the 53 is genuinely waiting on someone outside the team. Three sit next to an external dependency and were each explicitly tested against that excuse and rejected — in every case the code is not ready for the credential, so the approval arriving would change nothing:

| # | External thing pending | Why it is still ours | What changes when it lands |
|---|---|---|---|
| 10, 50 | Meta App Review / `META_APP_ID` + secret | No OAuth start route, no callback, no token exchange, and the social-accounts POST schema cannot carry `providerKind`. Approval tomorrow would still produce a MOCK account behind a button labelled "Continue with OAuth". | It gets **worse**: the false-OAuth branch goes live and #10 becomes P0. Fix before the credential, not after. |
| 3, 18 | Real publisher credentials | Mock publishing is the *default and correct* pilot posture; the defect is that it is unlabelled. Labelling is entirely in our code and is needed regardless. | Nothing. The label logic (`MOCK` vs `REAL` vs `EXPORT`) is what makes the credential's arrival visible. |
| 20 | An email provider key (`RESEND_API_KEY` / `SMTP_URL`) | No mailer exists in the repo at all, and the promised operator-reset fallback is not implemented. | It gets **worse**: `password-reset.ts:92-97` returns `sent: true` after only a `logger.info`, so following the project's own `docs/FOUNDER_ACTIONS_REQUIRED.md` converts an honest lockout into a silent one and removes the on-screen escape hatch. No test covers that branch. |

Genuinely external and correctly parked outside this backlog: retention-period approval (blocks real-customer mode, surfaced honestly at `real-customer-mode.ts:20-22`), the legal artefacts gate, and the absence of a host.

## 5. Verdict counts, and the nine overturns

| Verdict | Count |
|---|---|
| CONFIRMED | 24 (13 customer-blocking, 11 not) |
| ALREADY_FIXED | 20 |
| MISCLASSIFIED (real, but graded far above true severity) | 9 |
| NO_LONGER_REPRODUCIBLE | 0 |
| **Overturned on challenge** | **9** |

Nothing was found to be a phantom — every one of the 53 described a defect that existed in the code at the time. The nine MISCLASSIFIED items (#5, #25, #26, #36, #39, #45, #49, #51, #53) are all still unfixed; what was wrong was the P0 grading, generally because the surface is operator-only (#5, #45, #49), the harm is bounded to demo data (#53), the mechanism cannot reach the stated user or persists nothing wrong (#39), or the money and outcome figures around it were fixed elsewhere (#26).

**The nine overturns — where the first re-read was wrong, stated plainly:**

- **#12 storage badge** — first read `ALREADY_FIXED` because the hand-written boolean row was gone. Wrong: `provider-health.ts:214` still says LIVE on driver + bucket while the factory needs both keys too. Overturned to **CONFIRMED and customer-blocking**. The challenge also found a passing unit test asserting the *wrong* behaviour, which the first read missed entirely.
- **#20 password reset** — first read `ALREADY_FIXED` on the strength of a genuinely well-built token flow. Wrong: there is no mailer anywhere in the repo, the documented human fallback does not exist, and the APP_ENV parsing divergence creates an account-takeover edge. Overturned to **CONFIRMED and customer-blocking**.
- **#11 provider health** — first read `ALREADY_FIXED`. Wrong: the first read asserted "no code path today produces a non-MOCK account", which `ensureExportAccount` disproves. Overturned to **CONFIRMED**.
- **#19 render estimate** — first read `ALREADY_FIXED` on the claim that "the estimate's credit formula is line-for-line the same as the reservation". False: the reservation is not the charge; three provider-side `credits +=` lines follow it. The **original audit had named those exact lines** and the first re-read talked itself past them. Overturned to **CONFIRMED**.
- **#46 / #47 lead payment** — first read `ALREADY_FIXED` / `CONFIRMED-P2` on the new `LeadNextAction`. Both missed the paid-before-unpaid ordering, which makes the fix fail for repeat customers — the salon's most ordinary case. Overturned to **CONFIRMED**, and #47 re-graded P1.
- **#28 per-content ROI** and **#35 raw error text** — first read `MISCLASSIFIED`. Both are accurate, wholly unfixed descriptions; only the severity was overstated, and that is what `customer_blocking` already records. Filing an accurate live defect as an audit error drops it from the queue. Overturned to **CONFIRMED**, severity unchanged.
- **#42 E2E standalone plan** — first read `ALREADY_FIXED` claiming "all five parts are in place". Two named parts are unimplemented and two more partial. Overturned to **CONFIRMED**.

Pattern worth noting: **six of the nine overturns were "a fix landed nearby, so the finding must be closed."** The neighbouring-fix heuristic is the failure mode to watch in the next pass.

## 6. What the re-audit found that the original audit missed or got wrong

### New defects, never filed — file these

1. **`lead-next-action.tsx:59-67` returns the paid badge before checking for an unpaid one.** A repeat customer with a prior settled booking gets a stale "Paid ₹2,500" badge over an outstanding booking, no "Mark paid" button, and no other surface in the product that can settle it. Worse, `next-best-action.ts:55-71` makes "N bookings waiting for payment" the priority-10 top-of-home action linking to /leads — so she is told to collect, lands on a page with nothing to click, and the count can never be cleared.
2. **Premium is double-counted on a *successful* live render.** `generation.ts` charges base + the premium reservation + `gen.credits` — roughly 40 credits where 20 was quoted. Only reachable with `FAL_KEY` set, so invisible today and live the day premium is switched on. Opposite direction from #9 (which is correctly fixed).
3. **`publish-now/route.ts:30` returns only the last enqueued job id** while creating one job per publication, so a partial multi-account publish failure can toast "Published". A genuine "misled about whether it worked" bug.
4. **Analytics filters split the "Leads per post" ratio.** `counts.leads` and `leadTrend` ignore platform/language/format while `published` respects them, so `/analytics?platform=YOUTUBE` divides all leads by only the YouTube posts — a visibly wrong number she would act on.
5. **`admin/pilot/page.tsx:54-55` is a no-op ternary** — "Operator effort" and "Creative quality" ignore the cohort selector entirely and aggregate every pilot brand. This is demo-independent: it misleads our own go/no-go even in a database with zero demo rows.
6. **`pilot-ops.ts:293` and `:442` label unfiltered till revenue as `attributedRevenueInr`** on the operator console — the exact mislabel #15/#27 fixed for customers, surviving internally.
7. **The Studio Format `Select` uses `run()` instead of `runReplacing()`**, so a format change discards unsaved typing and then overwrites it on screen. The mirror image of #17, which is otherwise correctly fixed.
8. **Swipe double-charge is worse than filed:** a plain *tap* on the frozen card re-fires APPROVE (stale `drag.dx`), and the `@@unique([contentItemId, version])` constraint means a concurrent job can throw P2002 *after* its paid LLM call, then retry up to 3× — roughly 3 credits and a false "failed" toast beside a "ready" one.
9. **`operator@growthos.in` carries `DEMO_PASSWORD` and the README publishes both credentials** (`README.md:95-96`), so a seeded public box can be entered by typing them. Higher friction than the original one-click path and limited to seeded data, but credential hygiene worth a ticket. `README.md:146` is also stale, still calling the demo account a super-admin.
10. **`changePlanDirect` resets `premiumSecondsPerPeriod` on downgrade**, so an org that downgrades between preview and render is refused a reel that would have rendered for free. Adjacent to #34, separate ticket.

### Where the original audit was materially wrong

- **Its proposed fix for #51 would have been worse than the bug.** It suggested the settings page say "We keep your business data for as long as your account is open" — but no retention decision exists and nothing enforces deletion, so that line would fabricate a policy claim on the privacy page. Correct fix: delete the internal repo-path citation, move the undecided-retention detail to /admin.
- **#49's premise about rollback was already false before the commit it blames.** `20260906090000_vertical_core` renames two Conversion columns, and a rename breaks an older image exactly as a drop does. `DEPLOYMENT.md:127-129` is doubly wrong, not newly wrong.
- **#53's title overstates.** The compact badge is colour- and icon-differentiated (amber flask vs emerald wifi); the defect is a missing accessible name and unreadable 12px glyph, not indistinguishability — and SYNTHETIC revenue exists only inside demo workspaces.
- **#39's harm clause is unsatisfied.** Its own conditional was "if any of those transitions has side effects or is recorded in an audit trail" — there is no audit row, no history table, no Prisma middleware, no job keyed on lead status. The final keystroke leaves the correct value.
- **The audit's fix for #48 item (4) was never implemented and the docs make it dangerous.** `S3_PUBLIC_URL` routes *all* keys through a public origin including private customer before/after photos, while `docs/LIVE_PROVIDER_ACTIVATION.md:124` lists it in the undifferentiated required-env set with no qualification and `.env.example:49` is a bare blank. An operator following the docs either reproduces the 403 or makes customer photos world-readable.

### Regression pinning gaps (fixes that could vanish silently)

- **`getProviderHealth` has no test at all** — no `provider-health.test.ts`, and the `data-testid` on `ProviderStateBadge` is referenced nowhere. Findings #11, #12 and #13 all rest on it; a re-flattening to a boolean would be caught by nothing.
- **The premium-fallback disclosure card** (`data-testid="premium-fallback"`) appears nowhere under `e2e/` — the backend flags are pinned, the owner-facing warning is not.
- **`next-best-action.ts` has no unit test**; the priority ladder could be silently reordered and `dashboard-action.spec.ts` would still pass.
- **The seed's SYNTHETIC overrides are pinned only by a full seeded Playwright run** — cheap to harden beside `salon-pilot.itest.ts:264`.
- **`playwright.config.ts`'s webServer command is asserted by nothing**, so the standalone switch itself could regress on any config edit.
- **Two comments now actively invite deletion of working code:** `media/[...key]/route.ts:30` still says "With S3/R2 storage… this route is unused" when it *is* the S3 read path, and `provider-health.ts`'s env re-derivations look authoritative while disagreeing with the factory.

### Where the original audit was more right than the first re-read

Worth stating for calibration: on #19 the original audit named the exact `credits += tts.credits` / `credits += gen.credits` lines and its worked example is still literally true of today's code. The first re-read declared the estimate "line-for-line the same as the reservation" and closed it. When an audit line is specific about line numbers, check those lines rather than the surrounding fix.

---

## How to read this

| Severity | Meaning |
|---|---|
| **P0** | Blocks task completion, or is a production / security / data-correctness defect. |
| **P1** | Major friction or confusion for a non-technical owner; wrong or misleading information. |
| **P2** | Polish. |

The audit judged one question throughout: *would a non-technical Indian business owner —
the Mumbai salon owner who is the first pilot customer — understand what to do next?*
Not *does it render*.

---

## Admin/operator vs customer separation, and demo/real-data honesty

`P0 5 · P1 5 · P2 4`

The authorization skeleton is genuinely good: `apps/web/src/app/admin/layout.tsx:8` gates every admin page, every admin API handler re-checks server-side via `requireSuperAdmin` (`packages/core/src/admin.ts:4-6`, `pilot-ops.ts`, `trend-curation.ts:51`), the provenance vocabulary in `packages/shared/src/provenance.ts:28-60` is well written for a non-technical reader, the revenue claim language in `packages/analytics/src/claims.ts:47-57` is honestly hedged, and no provider or model identifier appears anywhere in the Studio. The honesty layer, however, is largely decorative. Synthetic seed revenue is written with `sourceClass: REAL` + `VERIFIED` and shown to the owner behind a green "Real" badge; fabricated MockPublisher view/like counts flow into the dashboard and Analytics with no provenance marker at all; the "Real customer data gate" guards (`assertRealCustomerAllowed`, `assertProviderRealityConsistent`) are never called from any code path, so the pilot page's promise that non-demo orgs "cannot record real customer personal data" is false; and the demo login hands out super-admin. Demo mode is not visually unmistakable: the only signal is a pill derived from AI provider mode, not from demo data, and it is `hidden` below the `sm` breakpoint — invisible on the phone the pilot owner actually uses.

### P0 — Demo login grants full super-admin, and DEMO_MODE defaults to on

`packages/core/src/seed/demo.ts:154`

**What the code does.** The demo seed creates the demo owner with `isSuperAdmin: true` (demo.ts:151-158). `demoLoginAction` in apps/web/src/app/(auth)/actions.ts:79-86 signs that account in with `process.env.DEMO_EMAIL ?? "demo@growthos.in"` / `process.env.DEMO_PASSWORD ?? "demo1234"` whenever `isDemoMode()` is true, and `isDemoMode()` in packages/core/src/context.ts:82-84 is `(process.env.DEMO_MODE ?? "true") !== "false"` — i.e. it defaults to ON when the variable is simply unset. The login button is rendered unconditionally in that state (login-form.tsx:22-31). So on any deployment where DEMO_MODE was not explicitly set to "false" — a preview branch, a demo box shown to a prospect, a staging URL mailed to the Mumbai salon owner — one anonymous click on "Explore the demo agency" yields a session with /admin, /admin/pilot and /admin/real-customer-mode access: every organization's name, plan and credit balance, per-provider and per-brand USD cost, gross margin, the job queue with retry/cancel actions, and feature-flag toggles.

**What the owner experiences.** A prospective customer or anyone with the URL becomes an operator. They see other salons' revenue and your cost/margin per customer, and can flip feature flags or cancel queued jobs for real brands. Even in the intended demo case, the salon owner is silently browsing an operator console labelled "Internal" that was never meant for them.

**Fix.** Two independent changes. (1) Flip the default: `isDemoMode()` should be `env.DEMO_MODE === "true"`, opt-in rather than opt-out, so an unset variable is never demo. (2) Never seed a super-admin: drop `isSuperAdmin: true` at demo.ts:154 and create the operator account through a separate, explicitly-invoked `db:seed:operator` script. The demo persona should be a plain OWNER of the demo agency, with no /admin nav entry and no admin route access.

### P0 — Seeded demo revenue is stored as sourceClass REAL / VERIFIED and shown with a green "Real" badge

`packages/core/src/attribution.ts:427`

**What the code does.** `recordRevenue` defaults provenance from the *transport*, not from whether the money was observed: `sourceClass: input.sourceClass ?? (input.source && input.source !== "MANUAL" ? "REAL" : "USER_SUPPLIED")` and `verificationStatus: ... ? "VERIFIED" : "UNVERIFIED"` (attribution.ts:427-431). The demo seed then calls `recordRevenue(brand.id, { amount: 899 + bi * 900 + index * 250, source: bi % 2 === 0 ? "RAZORPAY" : "MANUAL", externalId: `pay_${randomCode(10)}` ... })` and a second one with `source: "WEBHOOK"` (seed/demo.ts:519-536). Both take the non-MANUAL branch, so invented rupees land in the database as REAL + VERIFIED. apps/web/src/app/app/b/[brandId]/revenue/page.tsx:156-160 renders exactly that field through `<ProvenanceBadge sourceClass={e.sourceClass} verification={e.verificationStatus} compact />`, which paints emerald with a Wi-Fi icon and the tooltip "Fetched from an authorized platform API, live webhook or verified payment event" (shared/src/provenance.ts:29-34).

**What the owner experiences.** The one mechanism built to stop the owner mistaking fake money for real money actively certifies the fake money. A salon owner exploring the demo sees ₹-thousands of "attributed revenue" carrying a verified-payment badge, and the mechanism that should have caught it is what vouches for it. `isClaimSafe()` (shared/src/provenance.ts:67-69), which exists precisely to keep non-observed classes out of customer-facing claims, is never called anywhere in the repo outside its own unit test.

**Fix.** Pass `sourceClass: "SYNTHETIC"` and `verificationStatus: "UNVERIFIED"` explicitly on every `recordRevenue`/`createLead`/`recordConversion` call in seed/demo.ts. Separately, stop inferring REAL from the transport in attribution.ts:427-431: only a webhook whose signature actually verified should be allowed to set REAL/VERIFIED — make `sourceClass` a required argument so no future caller can default into it. Then apply `isClaimSafe()` in `getRevenueAttribution` so non-claim-safe events are summed into a separately labelled bucket rather than the headline figure.

### P0 — MockPublisher-fabricated views and engagement are rendered as real performance with no provenance anywhere

`apps/web/src/app/app/b/[brandId]/analytics/page.tsx:74`

**What the code does.** `MockPublisher.fetchMetrics` (packages/integrations/src/publishers/mock.ts:56-83) invents an entire metric set from a SHA-256 seed and a logistic growth curve — `const base = 800 + s * 12000; const views = Math.round(base * growth * ...)` plus derived likes/comments/shares/saves/profileVisits/linkClicks. `syncPublicationMetrics` (packages/core/src/content/publishing.ts:207-214) writes that straight into `postMetricSnapshot` with no provenance column distinguishing it from a real Instagram pull. Analytics then renders it as fact: StatCards for Views / Watch time / Engagement / Profile visits at analytics/page.tsx:74-79, the Views series in the Timeline chart at :88-95, and the Top-content table's Views column at :192-194. There is no `ProvenanceBadge`, no `SimulatedDataNotice`, and no import of either on this page. The brand dashboard repeats it at apps/web/src/app/app/b/[brandId]/page.tsx:124-136.

**What the owner experiences.** This is the single screen the owner opens to answer "did my Reel work?". With mock publishers — which is the default state until Instagram credentials exist — it reports thousands of views and a watch-time figure that were computed from a hash of the post id. The owner draws conclusions, chooses formats, and decides whether to keep paying, on numbers that never existed. Nothing on the page hints at it; the only clue is the phrase "mock publisher" buried in the Integrations account list (integrations/page.tsx:83).

**Fix.** Add a `sourceClass` column to `PostMetricSnapshot`, set it to MOCK whenever `publisher.kind === "MOCK"` in publishing.ts:207, and propagate it through `getBrandDashboard`. Render a `<SimulatedDataNotice>` at the top of Analytics and the dashboard whenever any snapshot in range is MOCK — "These view and engagement numbers come from a practice connection, not from Instagram. Connect your Instagram account to see real numbers" — and grey the affected StatCards rather than showing them in the normal tone.

### P0 — The real-customer-data gate enforces nothing — both guard functions are dead code, and the pilot page states a guarantee that is false

`packages/core/src/real-customer-mode.ts:271`

**What the code does.** `assertRealCustomerAllowed(organizationId, action)` (real-customer-mode.ts:271-293) and `assertProviderRealityConsistent(organizationId, providerMode)` (:296-313) are exported from `packages/core/src/index.ts:18`. A repo-wide grep for both names returns only their definitions and `packages/core/src/pilot-activation.itest.ts` — no production call site exists. `createLead` (attribution.ts:162-250), `createLeadForUser` (:251-254), `recordRevenue` (:373) and the lead/revenue webhook routes never invoke them. Yet apps/web/src/app/admin/pilot/page.tsx:93-95 tells the operator, in the UI, "Real customer mode is off. Non-demo organizations cannot record real customer personal data yet."

**What the owner experiences.** An operator reads that banner, believes the system is holding the line, and onboards a live salon before counsel has approved the DPDP artefacts — because the gate that the admin/real-customer-mode page ceremonially guards (legal-artefact table, counsel-approval requirement, audit log at :251-259) gates nothing at all. Real customer names, phone numbers and emails flow into `Lead` the moment a webhook fires or someone taps Add lead. The compliance story is theatre.

**Fix.** Call `assertRealCustomerAllowed(brand.organizationId, "recording a lead")` at the top of `createLead` in attribution.ts:162 and inside the `/api/webhooks/leads/[brandId]` and `/revenue/[brandId]` handlers, and call `assertProviderRealityConsistent` in the generation entrypoint. Add an integration test that asserts a non-demo org's lead creation throws REAL_CUSTOMER_MODE_OFF, so the guard cannot silently become dead code again. Until the guards are wired, change the pilot banner copy from "cannot record" to "has not been signed off — do not onboard a live salon yet".

### P0 — The pilot cockpit and go/no-go KPIs mix a seeded demo salon with real pilot salons, with no demo marker

`apps/web/src/app/admin/pilot/page.tsx:65`

**What the code does.** seed/demo.ts:558-573 creates a real `PilotCohort` ("Hyderabad founding pilot") and calls `enrollBrandInPilot` for the demo salon brand, which was created with `isDemo: true` (demo.ts:216-226); demo.ts:592-604 then stamps fabricated `supportIntensity` and `verdict` values on its content. `getPilotCockpit` (packages/core/src/pilot-ops.ts:255-261) queries `prisma.pilotMembership.findMany` with no `isDemo` filter, and `scopedBrands` in packages/core/src/pilot-kpi.ts:34-57 — the input to `computePilotKpis`, `computeSupportIntensity` and `computeCreativeQuality` — has no `isDemo` filter either. The cockpit table (pilot/page.tsx:138-208) renders Clicks / Leads / Paid / Revenue / COGS per salon with no demo column, under a header that reads "Every number is computed from stored rows — nothing is estimated" (:65), and the hypotheses grid is captioned "BRD §14 targets" (:218-220).

**What the owner experiences.** This is the screen the pilot go/no-go decision is made on. Seeded revenue, seeded leads and hand-written verdicts from a fictional Hyderabad salon are averaged into the same KPI tiles as the real Mumbai salon's outcomes, and the page explicitly assures the reader nothing is estimated. Notice that `/admin/page.tsx:178` already renders a "· demo" suffix per organization, so the flag is available and simply not used here.

**Fix.** Add `brand: { organization: { isDemo: false } }` to the `pilotMembership` queries in pilot-ops.ts:257 and pilot-kpi.ts:47 by default, with an explicit `includeDemo` opt-in. If demo rows are ever shown, add an `isDemo` badge column to the cockpit table and exclude them from `computePilotKpis` totals. Best of all, stop enrolling a demo brand in a pilot cohort at demo.ts:569 — seed a clearly-named "DEMO cohort" instead.

### P1 — The only demo indicator is hidden on phones and is derived from AI provider mode, not from whether the data is demo data

`apps/web/src/components/app/shell.tsx:311`

**What the code does.** The single global honesty signal is the header pill at shell.tsx:308-322. Its class list starts `"hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:flex"` — `hidden` by default, `flex` only at ≥640px, so it does not render at all on a 390-430px phone. Its text is chosen by `ai.mode === "mock" ? "Demo mode" : ai.mode === "live" ? "Live AI" : "Partial AI"` (:320) — i.e. from `describeAIServices` counting mock providers (packages/ai/src/registry.ts:57-66), which is independent of `DEMO_MODE` and independent of `organization.isDemo`. The customer layout (apps/web/src/app/app/layout.tsx:15-21) never passes `isDemo` for the org at all, and `isDemo` appears in exactly one customer-side file in the whole app (grep: only admin/page.tsx:178).

**What the owner experiences.** On the device the pilot owner actually uses, there is zero indication they are in a demo. And even on desktop the pill answers the wrong question: run the demo seed with real Anthropic/fal keys configured and it renders a green "Live AI" chip over an entirely fabricated workspace; conversely a genuine paying customer whose Instagram credentials are pending sees an amber "Demo mode" chip over their real business data and reasonably concludes their own revenue figures are fake.

**Fix.** Separate the two concepts. Pass `isDemo` from `getWorkspaceContext` through `AppLayout` into `AppShell`, and when the active org is a demo org render a full-width, non-dismissible bar above `<main>` (shell.tsx:344) at every breakpoint: "Demo workspace — every number on this screen is made up." Keep the AI-provider pill as separate, desktop-only operator detail, and rename it from "Demo mode" to something about the connection state so it stops being read as a data-honesty claim.

### P1 — Compact provenance badges are an icon with no label, and the explanation is a hover-only tooltip that never opens on touch

`apps/web/src/components/app/provenance-badge.tsx:70`

**What the code does.** `ProvenanceBadge` renders `{compact ? null : p.label}` at provenance-badge.tsx:70 — in compact mode the entire output is a 12px lucide icon inside a coloured chip. The description text ("Generated for illustration. Not observed on any platform…") lives only in the `Hint` wrapper at :60, and `Hint` is a Radix `Tooltip` (apps/web/src/components/ui/tooltip.tsx:27-34), which opens on pointer hover and keyboard focus and does not open on tap. The revenue table — the surface where confusing fake money for real money matters most — uses exactly this compact form: `<ProvenanceBadge sourceClass={e.sourceClass} verification={e.verificationStatus} compact />` at revenue/page.tsx:156-160. Note also that SYNTHETIC and MOCK share an identical amber tone and identical FlaskConical icon (provenance-badge.tsx:15-16, 23-24), so in compact mode they are visually indistinguishable from each other.

**What the owner experiences.** On a phone, the whole provenance system collapses to a small coloured dot next to a rupee amount, with no way to learn what it means. The owner scanning their revenue list has no signal at all separating verified payments from simulated ones.

**Fix.** Drop `compact` from the revenue table so the word "Simulated" / "Demo data" / "You supplied" is actually printed next to the amount, or keep compact only at `sm:` and up. Independently, make the explanation reachable without hover: render it as a `<Popover>` on tap, or attach it via `aria-label` plus a visible `title` row under the badge on small screens.

### P1 — The customer's Studio shows job retry attempts and the raw internal exception message

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:712`

**What the code does.** The Publishing tab prints `· attempts {p.attempts}` next to every publication (editor.tsx:708-713), and renders the stored error verbatim at :725-727 — `{p.lastError}` in destructive red. That field is the raw thrown message: packages/core/src/content/publishing.ts:135-136 does `const message = err instanceof Error ? err.message : String(err)` and writes it unfiltered at :141 and :151. Any exception from the Instagram/YouTube adapter, a token decrypt failure, or a Prisma error surfaces to the salon owner as-is. The card description above it (:694-696) reads "Each account gets its own idempotent publication with retries and metrics."

**What the owner experiences.** "attempts 2/3", "idempotent publication" and a raw stack-trace message are operator vocabulary. The owner cannot act on any of it — they cannot tell whether the post went out, whether it will retry itself, or whether they must do something. The one thing they need ("we're retrying automatically, check back in 15 minutes" vs "Instagram rejected this, here's what to change") is exactly what the raw string does not tell them.

**Fix.** Map `lastError` through a small dictionary of owner-readable causes keyed on the `PublishError` type (token expired → "Reconnect your Instagram account"; policy rejection → "Instagram declined this post"; anything unrecognised → "Something went wrong on our side — we're on it"). Replace "attempts 2/3" with "Retrying automatically — next try around {time}" derived from `scheduledFor`, and keep the raw message behind the existing admin Jobs table (admin/page.tsx:360-365), which already shows exactly this for operators.

### P1 — Pilot ops ignores the selected cohort for the Operator-effort and Creative-quality panels

`apps/web/src/app/admin/pilot/page.tsx:54`

**What the code does.** `computeSupportIntensity(cohortId ? {} : {})` at pilot/page.tsx:54 — both branches of the ternary are the same empty object, so the resolved `cohortId` from :50 is discarded and the call is always unscoped. Line 55 is `computeCreativeQuality({})`, also unscoped. `computeSupportIntensity(scope: KpiScope = {})` and `computeCreativeQuality(scope: KpiScope = {})` (packages/core/src/pilot-kpi.ts:799, 827) both pass `scope` to `scopedBrands`, which honours `scope.cohortId` at pilot-kpi.ts:47-48. Meanwhile `getPilotCockpit(user.id, cohortId)` and `computePilotKpis({ cohortId })` on the same lines (:52-53) are correctly scoped.

**What the owner experiences.** The operator picks a cohort, the table and hypothesis tiles change, and the "Operator effort" and "Creative quality" cards silently keep showing every pilot brand across all cohorts — including the seeded demo salon's fabricated verdicts. Since "Operator-touched share" is the scalability signal ("If most content needs an operator, the SaaS is not scalable yet", :260-262), reading it against the wrong population directly misinforms the go/no-go call.

**Fix.** Change lines 54-55 to `computeSupportIntensity({ cohortId })` and `computeCreativeQuality({ cohortId })`. The `cohortId ? {} : {}` pattern reads like an unfinished edit — worth grepping for the same shape elsewhere.

### P1 — A super-admin silently gets OWNER rights in every customer workspace, with no banner and no audit distinction

`packages/core/src/tenancy.ts:36`

**What the code does.** `getOrgContext` returns membership role if one exists, then falls through to `if (await isSuperAdmin(userId)) return { organizationId, role: "OWNER", isSuperAdmin: true }` (tenancy.ts:35-37). Every customer route flows through this via `authorizeBrand` (:52-63), so an operator opening the cockpit's brand link (`<Link href={`/app/b/${r.brandId}`}>` at admin/pilot/page.tsx:141) lands inside the salon's workspace with full OWNER permissions — approve, edit, publish, record revenue, export data. The returned `isSuperAdmin: true` flag is never consumed: grep across packages/core and apps/web finds no read of `ctx.isSuperAdmin` anywhere. `AppShell` receives no such flag (apps/web/src/app/app/layout.tsx:13-33), so no banner renders, and audit rows carry only `userId`.

**What the owner experiences.** An operator can edit or publish content in the pilot salon's account and it appears to the owner as their own work. When the owner later asks "who changed my caption?", there is no answer in the system. It also silently corrupts the pilot's own honesty metric: `supportIntensity` — the field behind "Operator-touched share" — is written only by the seed (demo.ts:598) and by the customer-facing verdict endpoint (api/brands/[brandId]/content/[contentId]/verdict/route.ts:38), never derived from actual super-admin activity, so operator effort is self-declared rather than observed.

**Fix.** Surface the flag: pass `isSuperAdmin` from `authorizeBrand` into `AppShell` and render a persistent bar — "You are viewing {brand} as GrowthOS staff" — on every customer page reached that way. Write an `AuditLog` row tagged `via: "super_admin"` for any mutation where `ctx.isSuperAdmin` is true, and set `supportIntensity` automatically from those rows instead of trusting a manually-set enum.

### P2 — The AI provider identifier is exposed to the customer in the header tooltip

`apps/web/src/components/app/shell.tsx:309`

**What the code does.** The pill's `Hint` label is `` `AI providers: ${...} · LLM: ${ai.llm}` `` (shell.tsx:308-310). `ai.llm` is the raw provider name from `describeAIServices` (packages/ai/src/registry.ts:57-64), whose values are the provider `name` constants: "anthropic" (providers/anthropic-llm.ts:10), "openai" (openai-llm.ts:6), "sarvam" (sarvam.ts:28), "fal" (fal.ts:13) or "mock". This tooltip is rendered from the customer layout at apps/web/src/app/app/layout.tsx:32.

**What the owner experiences.** The spec says the customer must never see provider identifiers. It also invites the wrong conversation with a pilot customer ("why are you using X?") and leaks your vendor stack to anyone you demo to.

**Fix.** Change the tooltip to describe capability and state, not vendor: "AI writing and video are connected" / "Practice mode — AI output is placeholder". Keep the provider names on the admin Provider health table (admin/page.tsx:113), where they belong.

### P2 — Dashboard insights print a raw enum and a bare confidence percentage

`apps/web/src/app/app/b/[brandId]/page.tsx:155`

**What the code does.** `{i.kind} · {i.sampleSize} posts · {Math.round(i.confidence * 100)}% confidence` (page.tsx:155). `kind` is the raw uppercase enum stored as a bare string — schema.prisma:1197 documents it as `FORMAT | HOOK | LANGUAGE | TIMING | TREND | COHORT` — and it is printed unprocessed even though `labelize` is already imported on line 22 of the same file. The confidence figure is a naked number, unlike everywhere else in the app where confidence goes through `ConfidenceBadge` (provenance-badge.tsx:77-104), which converts it to a plain band label ("High", "Moderate") with an explanatory tooltip.

**What the owner experiences.** "TIMING · 6 posts · 62% confidence" tells the salon owner nothing she can act on, and a raw 62% invites her to treat a weak signal as precise. It is the one card on the dashboard titled "What the data says", so it should be the most readable, not the least.

**Fix.** Wrap the kind in the already-imported `labelize()`, and replace the raw percentage with `<ConfidenceBadge confidence={i.confidence} />` so it matches the vocabulary used on Trends and carries its explanation.

### P2 — Unauthenticated /api/health returns provider names and the job driver

`apps/web/src/app/api/health/route.ts:14`

**What the code does.** `GET` has no auth wrapper and returns `{ ok, db, jobDriver: jobDriver(), ai: aiStatus(), time }` (health/route.ts:6-16). `aiStatus()` is the full `{ llm, image, video, speech, translation, mode }` object of provider names (packages/ai/src/registry.ts:57-66). The middleware matcher only covers `/app`, `/admin` and `/onboarding` (apps/web/src/middleware.ts:7), so this is world-readable. Dedicated probe endpoints already exist at /api/health/live and /api/health/ready.

**What the owner experiences.** Anyone can enumerate your AI vendor stack and infrastructure mode from the public internet, and can tell at a glance whether a given deployment is running on mocks — useful reconnaissance, and embarrassing if a customer or competitor finds it.

**Fix.** Reduce the public payload to `{ ok, time }` and move `jobDriver` and `ai` behind `requireSuperAdmin`, or serve them only from the existing /api/health/ready probe restricted to internal callers.

### P2 — Integrations page speaks to the owner in implementation terms

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:83`

**What the code does.** Three examples on one page: `{a.providerKind === "MOCK" ? "mock publisher" : "live"}` in the account subtitle (:83); "Inbound webhook: /api/webhooks/whatsapp" in a card description (:112); and "Facebook and LinkedIn publishers are architected for V1.1" (:63-64). Nearby, revenue/actions.tsx:81-83 shows the owner "Sign the raw body with HMAC-SHA256 using WEBHOOK_SHARED_SECRET (configured)".

**What the owner experiences.** "mock publisher" is the closest thing the owner gets to being told her view counts are fabricated (see the P0 above), and it is phrased so that she will not understand it. "Architected for V1.1" and a raw webhook path are roadmap and integration-guide language in a screen the salon owner opens to connect her Instagram.

**Fix.** Replace "mock publisher" with "Practice connection — posts and numbers are not real" and "live" with "Connected to Instagram". Move the webhook path and HMAC instructions behind a "For your developer" disclosure. Drop the V1.1 roadmap sentence or restate it as "Instagram and YouTube today; Facebook and LinkedIn coming."

---

## Preview and generation UX

`P0 4 · P1 7 · P2 1`

The two-stage economics are real in the backend — generatePreview only spends LLM credits, generateFinal gates on credits, premium seconds and a provider spend cap, and a fully-built pre-flight estimator (packages/core/src/premium-render.ts) exists that reports credits, ₹ cost, remaining premium seconds and blockers. Almost none of that reaches the owner in Studio. The editor's storyboard tab shows five undifferentiated "Scene N" boxes with no segment role, media source or premium marker (the exact segment breakdown IS rendered on the opportunities screen at blitz.tsx:417-468 and is simply not carried across), the render button quotes only base credits so it can understate the real charge by up to 120 credits (~₹600), the estimate endpoint has zero callers, and the whole render is a single spinning icon on a button with no progress states. On failure the owner gets a raw provider or ffmpeg exception in a toast, the page is not refreshed, and a client timeout of 180s fires well before the provider's own 300s+120s budget — so a render that actually succeeded and charged credits is reported to the owner as failed. Strengths worth keeping: versioning never destroys work, generatePreview rolls the opportunity back on failure so it stays retryable, the "Origin" card explains why the piece exists, and the preview→final split is genuinely enforced in code.

### P0 — The render button quotes base credits only — the real charge can be 3x higher

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:894`

**What the code does.** The only price the owner ever sees is `Approve preview & render final ({CONTENT_FORMAT_META[item.format]?.baseCredits} cr)` (editor.tsx:894-895). What is actually charged is computed in packages/core/src/content/generation.ts:358 as `const required = meta.baseCredits + Math.ceil(premiumSeconds * 4);`, then `let credits = required;` (line 377) plus TTS/image credits (lines 406-407, 441-442), and consumed at line 565-571. For GENERATIVE_VIDEO (baseCredits 60, packages/shared/src/constants.ts:133) with a 30s premium plan, the button says '60 cr' and the ledger is debited 180 — ₹900 instead of ₹300 at CREDIT_TO_INR = 5 (constants.ts:138). The version row already stores the number needed (`premiumSeconds`, written at generation.ts:226) and getContentItem returns the whole version (packages/core/src/content/service.ts:28-30); the editor just never reads it.

**What the owner experiences.** The owner presses a button labelled with one price and is billed another. For a Mumbai salon owner running on a small credit pack, one Reel can silently eat three times the budget she agreed to, and she only discovers it on the billing page later. This is the single most damaging trust failure on a paid-generation surface.

**Fix.** Add `premiumSeconds` / `estimatedCredits` / `reelPlan` to the `Version` interface (editor.tsx:51-69) and label the button with the true total: baseCredits + Math.ceil(premiumSeconds*4), shown as both credits and ₹ (credits * CREDIT_TO_INR). Better: fetch GET /api/brands/{brandId}/content/{contentId}/estimate on mount and label the button from `totalCredits` so the UI and the charge come from one source.

### P0 — The pre-flight cost estimate API is fully built and has no caller

`apps/web/src/app/api/brands/[brandId]/content/[contentId]/estimate/route.ts:5`

**What the code does.** `/** Pre-flight premium cost estimate shown before any spend (BRD §4). */ export const GET = withAuth(... estimatePremiumRender(...))`. packages/core/src/premium-render.ts:40-114 returns premiumSeconds, provider, `live`, estimatedPremiumCostUsd, estimatedPremiumCostInr, baseCredits, premiumCredits, totalCredits, creditBalance, premiumSecondsRemaining, planKey, `allowed` and a human `blockers[]` array ('Needs 180 credits but only 40 remain.', 'Needs 7s of premium footage but only 2s remain on the Starter plan this period.'). `grep -rn estimatePremiumRender apps packages` returns only the route itself, two itests and three CLI scripts — no UI file calls /estimate. Meanwhile the render route only checks base credits: `await assertCredits(ctx.organizationId, CONTENT_FORMAT_META[item.format]?.baseCredits ?? 4)` (render/route.ts:13), so a render that cannot possibly afford its premium seconds is accepted, queued, and fails later inside generateFinal at generation.ts:357-359.

**What the owner experiences.** The owner cannot see what a render will cost or why it might be refused before committing. Instead of a calm 'this needs 180 credits, you have 40' screen, she waits through a spinner and then gets a mid-job failure toast. The information she needs already exists and is one fetch away.

**Fix.** In editor.tsx, useEffect-fetch `/api/brands/${brandId}/content/${item.id}/estimate` whenever a PREVIEW version is current, and render it above the render button: total credits + ₹, premium seconds vs remaining, live-vs-deterministic, and each `blockers[]` string as a plain sentence. Disable the render button when `allowed === false` and show the blocker instead of letting the job fail.

### P0 — Client gives up after 180s while the provider is allowed 420s — a successful, already-charged render is reported as failed

`apps/web/src/lib/fetcher.ts:59`

**What the code does.** waitForJob defaults to `opts.timeoutMs ?? 180_000` and throws `new ApiError("Job timed out", "TIMEOUT", 504)`. The editor calls it with no options: `const done = await waitForJob(job.id);` (editor.tsx:204). The live premium provider alone budgets 300s for generation (`signal: AbortSignal.timeout(300000)`, packages/ai/src/providers/fal-video.ts:132) plus 120s to download the result (line 142), before TTS, six 1080x1920 sharp compositions and the ffmpeg encode in generateFinal. Worse, editor.tsx:185-196 `run()` only calls `router.refresh()` inside the try block (line 190); the catch (191-193) just toasts, so the page keeps showing stale 'no final render' state.

**What the owner experiences.** On any live premium render the owner is told 'Job timed out', sees no video, and sees no change on the page — while the job completes, consumes her credits and burns premium seconds. She will assume it failed and click render again, paying twice for one Reel.

**Fix.** Pass a timeout that exceeds the server-side worst case (e.g. `waitForJob(job.id, { timeoutMs: 600_000 })`) or, better, stop treating a slow job as an error: on timeout keep polling in the background and show 'Still rendering — this can take a few minutes, you can leave this page'. Call `router.refresh()` in the catch branch of `run()` as well so the UI reflects whatever actually happened.

### P0 — Premium credits and premium seconds are charged even when no premium footage was generated, and the fallback is never disclosed

`packages/core/src/content/generation.ts:476`

**What the code does.** `if (!gen.placeholder && gen.bytes) { videoBytes = gen.bytes; generativeVideoUsed = true; }` — when the video service is the mock (packages/ai/src/registry.ts:51 falls back to MockVideoProvider whenever FAL_KEY is absent, and mock-media.ts:88 returns `placeholder: true`), the code silently renders a deterministic ffmpeg slideshow instead (generation.ts:481-497). But `credits` was already seeded with the premium charge (`let credits = required;`, line 377, where required = base + ceil(premiumSeconds*4), line 358) and is consumed unconditionally at line 565-571. Premium seconds are metered from the *planned* number: packages/core/src/credits.ts:166-174 aggregates `contentVersion.premiumSeconds` for stage FINAL, not the delivered duration — even though content-cost.ts:102 already knows the actual (`Math.max(out.premiumSeconds, g.actualDurationSec)`). The truth is recorded in provenance (`renderer: generativeVideoUsed ? "generative+ffmpeg" : "sharp+ffmpeg"`, line 582) and is never shown: the editor prints a fixed string, `Labelled "AI-assisted content". Provenance stored on the item.` (editor.tsx:860-864).

**What the owner experiences.** The owner pays the premium price for a template slideshow and is told nothing. In the pilot, where FAL_KEY is very likely unset, every 'premium' Reel is billed as premium and delivered as a slideshow. That is a billing-correctness defect, and it also silently drains the monthly premium-second allowance she thinks she still has.

**Fix.** Only add the premium credits (`Math.ceil(premiumSeconds*4)`) and only persist `premiumSeconds` on the FINAL version when `generativeVideoUsed === true`; keep asserting the budget up front but reconcile after. Then surface the outcome in the editor next to the player: 'Premium footage wasn't available this time — we built your Reel from your photos and templates instead, and you were not charged for premium seconds.'

### P1 — The entire render is one spinning icon — no progress states anywhere in the stack

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:891`

**What the code does.** `loading={busy === "render"}` on the render button; apps/web/src/components/ui/button.tsx:55 renders that as `{loading ? <Loader2 className="animate-spin" /> : null}` beside the unchanged label. There is nothing else to show: the Job model has no progress or step column (packages/db/prisma/schema.prisma:1292-1316 — type, payload, result, status, attempts, error, timestamps only), the job API returns only `{id, type, status, attempts, error, result, createdAt, finishedAt}` (apps/web/src/app/api/jobs/[jobId]/route.ts:22-31), and waitForJob exposes only status (fetcher.ts:42-47). generateFinal meanwhile runs TTS, an optional generative call, six full-size compositions and an ffmpeg encode (generation.ts:436-559) with no reporting.

**What the owner experiences.** The owner watches a spinner for one to several minutes with no idea whether anything is happening, whether it is safe to leave, or how long is left. On a phone she will assume it has hung and reload, which loses the poll entirely (see the duplicate-render finding).

**Fix.** Add a `progress Json?` (or `step String?`) column to Job, have generateFinal write step markers ('Preparing script', 'Creating premium hook', 'Rendering', 'Finalizing') at generation.ts:437, 466, 481 and 561, return it from the job route, and have waitForJob surface it via an `onProgress` callback so the editor can replace the spinner with a named step plus an elapsed timer.

### P1 — Raw provider and infrastructure exceptions are dumped into the owner's toast

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:205`

**What the code does.** `if (done.status !== "SUCCESS") throw new Error(done.error ?? "Job failed");` (editor.tsx:205), caught at editor.tsx:191-192 as `toast.error(e instanceof Error ? e.message : "Failed")`. `job.error` is the raw exception string (packages/jobs/src/service.ts:114, 124-131). Real messages that reach the owner verbatim: `"ffmpeg is not available; install ffmpeg-static or set FFMPEG_PATH"` (generation.ts:483), `` `fal video failed: ${res.status} ${(await res.text()).slice(0,300)}` `` (fal-video.ts:135) — i.e. 300 characters of raw provider JSON — and `"Could not download generated video: 502"` (fal-video.ts:143). packages/ai/src/errors.ts classifies failures into RATE_LIMIT/TIMEOUT/AUTH/REFUSAL/... and formats them as `${err.kind}: ${err.message}` (router.ts:152), but a grep for userMessage/friendlyMessage across apps and packages returns nothing — no owner-facing mapping layer exists.

**What the owner experiences.** A salon owner is shown a sysadmin instruction about installing ffmpeg, or a chunk of provider JSON, and has no idea whether it is her fault, whether she was charged, or whether to try again. It reads as a broken product rather than a temporary hiccup.

**Fix.** Map by `ApiError.code` / ProviderErrorKind to plain sentences before toasting — INSUFFICIENT_CREDITS → 'You need N more credits (₹X). Top up to render.', PREMIUM_SECONDS_EXHAUSTED → already has good copy in credits.ts:197, RATE_LIMIT/TIMEOUT/SERVER → 'Our video partner is busy. Nothing was charged — try again in a minute.', everything else → 'Something went wrong on our side. Nothing was charged.' Log the raw string; never render it. Always state whether credits were spent.

### P1 — No segment-by-segment preview in Studio, although the reel plan is stored on the version and already rendered elsewhere

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:477`

**What the code does.** The 'Script & storyboard' tab (editor.tsx:477-565) renders each scene as a thumbnail plus duration, on-screen text, voiceover and visual-direction inputs — no segment role, no media source, no premium marker. The data exists: planReel produces PlannedSegment[] with role (HOOK/PROBLEM/DEMO/PROOF/BENEFITS/CTA), chosenSource, premiumSeconds and a human `reason` (packages/shared/src/reel-architecture.ts:94-100, 191-269); generatePreview persists it on the version as `reelPlan` and `premiumSeconds` (generation.ts:225-226); getContentItem returns the full version row (packages/core/src/content/service.ts:28-30). The identical breakdown — coloured duration bar, per-segment role/duration/source, 'Ns premium' badges and the line 'A 30-second Reel is not 30 seconds of AI video' — is already implemented for the opportunity card at opportunities/blitz.tsx:417-468. The editor's `Version` interface (editor.tsx:51-69) simply omits reelPlan, premiumSeconds and estimatedCredits, and `describeReelPlan` (reel-architecture.ts:280, commented 'Human summary used on preview cards and approval dialogs') has no callers.

**What the owner experiences.** Studio is where the owner actually approves the expensive step, and it is the one place where she cannot see how her Reel is built or which three seconds cost premium money. The economic model is explained on the screen where nothing is spent and hidden on the screen where everything is.

**Fix.** Extend the Version interface with reelPlan/premiumSeconds/estimatedCredits and lift the blitz.tsx:417-468 block into a shared <ReelPlanCard/> rendered in the storyboard tab and above the render button — per segment: role, duration, source in plain words ('your photo', 'AI video', 'branded template'), the `reason` string, and premium seconds, with the totals (premium seconds, credits, ₹) as the footer.

### P1 — Preview frames are not what the final render looks like, but the copy says the only difference is resolution

`packages/core/src/content/generation.ts:297`

**What the code does.** Preview frames are composed from `frameSpecs(scenes, cta, format)` (generation.ts:297), and frameSpecs hard-codes `backgroundBytes: null` (generation.ts:93) — every preview frame is a bare template. The final render overrides exactly that: `const specs = frameSpecs(...).map((s, i) => ({ ...s, backgroundBytes: backgrounds[i % ...] ?? null }))` using the brand's uploaded photos (generation.ts:382-388), and for IMAGE/CAROUSEL it may additionally generate a brand-new AI image (generation.ts:396-409). The UI nevertheless tells the owner the difference is size: 'Showing cheap preview frames. Final render produces a 1080×1920 MP4' (editor.tsx:842-845) and 'Preview frames are low-res; final render uses 1080×1920' (editor.tsx:482-484). Scene count and plan segments are also unrelated — 5 scenes for video (generation.ts:157-162) against a 6-segment blueprint (reel-architecture.ts:33-82).

**What the owner experiences.** The owner approves a spend on the strength of a preview that does not contain her salon photos, then gets back something visually different. Either she is disappointed by the preview and re-rolls (spending LLM credits) or she is surprised by the final — both undermine the whole point of a cheap approval stage.

**Fix.** Pass the same `backgroundBytes` into renderPreviewFrames that generateFinal will use (the brand asset lookup at generation.ts:383-384 is cheap and already scoped to the item), so the preview is the final at lower resolution. If a segment's real source cannot be shown, label that frame with what it will be ('AI video — 3s premium') instead of implying a resolution-only difference.

### P1 — Everything on the spending surface is priced in 'cr', never in rupees, and the balance is invisible on a phone

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:228`

**What the code does.** The header shows `{item.generationCredits} credits used` (editor.tsx:228); the template select shows `({t.credits} cr)` (editor.tsx:397); the format select shows `· {CONTENT_FORMAT_META[f]?.baseCredits} cr` (editor.tsx:419); the render button shows `({...baseCredits} cr)` (editor.tsx:895). A grep for premium/₹/INR/cost across editor.tsx returns only line 1065 (localization copy) — `generationCostUsd` is declared in the ContentView type (editor.tsx:112) and never rendered. `CREDIT_TO_INR = 5` exists in packages/shared/src/constants.ts:138 and estimatePremiumRender already returns `estimatedPremiumCostInr` (premium-render.ts:104). The credit balance is rendered only in the desktop sidebar — `<aside className="... hidden w-64 ... lg:flex">` (shell.tsx:252) with the credits block at shell.tsx:263-274 — and the mobile drawer (shell.tsx:280-289) contains the brand switcher and nav only, so on a phone there is no balance anywhere.

**What the owner experiences.** The owner has no way to answer 'what will this cost me' in the only unit she thinks in. On the phone, which is her main device, she authorises a spend without being able to see how much she has left, and 'credits' is an abstraction she never asked for.

**Fix.** Show ₹ as the primary unit with credits secondary everywhere on this surface: '₹40 (8 credits)'. Render the estimate's `estimatedPremiumCostInr` and remaining balance next to the render button, and add the credits block to the mobile drawer in shell.tsx:280-289 (or into the sticky header) so the balance is visible on a phone.

### P1 — Regenerate stays clickable during a render, and a mid-render regenerate orphans the render the owner just paid for

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:456`

**What the code does.** Every button binds only its own key — `loading={busy === "all"}` on Regenerate all (editor.tsx:467), `loading={busy === "script"}` on Regenerate script (601), `loading={busy === "save"}` on Save (448) — so all of them stay enabled while `busy === "render"`. generateFinal captures `const version = item.currentVersion;` at start (generation.ts:345) and at the end writes `finalAssetIds` and `stage: "FINAL"` onto *that* version (generation.ts:561-563), while regeneratePart concurrently repoints `currentVersionId` to a fresh PREVIEW version (generation.ts:730-737). Nothing serialises the two. The editor then reads `const v = item.currentVersion` (editor.tsx:153) and `finals = assetsOf(v.finalAssetIds)` (179) — the new current version has none, so the finished MP4 is invisible and the render button reappears (condition at editor.tsx:879).

**What the owner experiences.** The owner gets bored during the unexplained spinner, hits 'Regenerate all', and the Reel she paid for disappears — status flips to APPROVED with no video shown, credits gone, and the only visible option is to render again and pay again.

**Fix.** Disable every mutating action while `busy` is non-null (`disabled={Boolean(busy)}` on the regenerate/save/format/localize buttons), and defensively make generateFinal re-check at generation.ts:561 that `contentItem.currentVersionId` still equals the version it rendered — if not, still attach the assets and tell the user which version they belong to instead of silently orphaning them.

### P1 — A render in flight is invisible after a reload, so the owner can queue and pay for a second one

`apps/web/src/app/api/brands/[brandId]/content/[contentId]/render/route.ts:14`

**What the code does.** The route enqueues unconditionally: `const job = await enqueueJob("VIDEO_RENDER", { contentItemId: params.contentId, userId: user.id }, ...)` — no check for an existing QUEUED/PROCESSING VIDEO_RENDER for the same item. The content item keeps `status: "NEEDS_APPROVAL"` throughout (set at generation.ts:257 and only changed to APPROVED at the very end, generation.ts:572-575), and the version stays stage PREVIEW until line 561-563, so on reload editor.tsx:879 re-renders the 'Approve preview & render final' button as if nothing were happening — the in-flight job exists only in the client's dead `waitForJob` promise. The credit ledger dedupes on `referenceKey: \`render:${version.id}\`` (generation.ts:570, credits.ts:36-41), but the provider calls at generation.ts:439 (TTS) and 466 (generateVideo) run again and spend real money twice.

**What the owner experiences.** The natural reaction to a stalled spinner on a phone — pull to refresh, tap the button again — silently starts a second paid render. The owner sees no 'rendering now' state, so there is nothing telling her to wait.

**Fix.** Before enqueuing, look for an unfinished VIDEO_RENDER job for the same contentItemId and return that job id instead of creating a new one. Add a RENDERING content status (or read the live job in the page loader) so a reload shows 'Rendering your Reel — started 2 minutes ago' with the button disabled, and reattach the poll to that job id.

### P2 — On a phone the video preview and the primary action sit below the entire tab stack

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:298`

**What the code does.** `<div className="grid gap-6 lg:grid-cols-[1fr_360px]">` — the two-column layout only applies at lg. The first child (editor.tsx:299-807) is the full Tabs block: the Edit tab alone stacks hook input, a 6-row caption textarea, four more fields and three buttons. The second child (editor.tsx:809-1016) holds the 9:16 player, the ExportPanel and the 'Next step' card with the render/schedule/publish buttons. On a phone the owner must scroll past the whole edit form to reach the preview she is judging and the button she needs to press.

**What the owner experiences.** The owner's primary job on this screen — look at the preview, decide, press the button — is the last thing she reaches on the device she uses most, behind a form she usually does not need to touch.

**Fix.** Order-swap for small screens (`order-first lg:order-none` on the right-hand column, or `flex flex-col-reverse lg:grid`) so the player and 'Next step' card come first on mobile, or pin the primary action in a sticky bottom bar below lg.

---

## Integrations page and provider state presentation

`P0 4 · P1 7 · P2 2`

`packages/core/src/provider-health.ts` is a genuinely good model: seven honest states, a per-provider `capability` string, a plain-English `detail`, and a `needsExternalApproval` flag — and `apps/web/src/app/admin/page.tsx:102-121` renders it properly as the operator view. The problem is that the owner-facing integrations page never imports it. `integrations/page.tsx:163-187` reimplements provider status from scratch as a boolean `live` derived from raw `process.env` reads, then labels each row with a technical capability name ("LLM", "Instagram Graph", "YouTube Data API") and a raw vendor slug as the badge value ("mock", "meta", "s3/r2", "sharp + ffmpeg"). A salon owner gets eleven jargon rows with green/amber pills, zero statement of business impact, no "Advanced details" disclosure anywhere in the app, and — worse — several of those booleans are looser than the real availability checks, so the page shows green for capabilities that are actually mocked, sandboxed, or blocked on Meta App Review. The most consequential case is "Connect account", whose button reads "Continue with OAuth" but always creates a MOCK-backed account because no OAuth route exists in the codebase.

### P0 — "Continue with OAuth" always creates a mock account — no OAuth route exists in the app

`apps/web/src/app/app/b/[brandId]/integrations/actions.tsx:81`

**What the code does.** actions.tsx:47 `const live = f.platform === "INSTAGRAM" ? metaLive : youtubeLive;` then :81 renders `{live ? "Continue with OAuth" : "Connect (mock)"}` and :59-61 promises "OAuth flow available for this platform." But `connect()` at :34-46 only POSTs `{platform, handle}`. The route at apps/web/src/app/api/brands/[brandId]/social-accounts/route.ts:13 validates `z.object({ platform, handle })` — `providerKind` is not even an accepted field — and packages/core/src/social-accounts.ts:35 and :45 hard-default `providerKind: input.providerKind ?? "MOCK"`. `grep -rn oauth` across apps/web/src returns only these two string literals: there is no OAuth start route, no callback route, and no token exchange anywhere in the repo.

**What the owner experiences.** The salon owner types @herhandle, clicks a button that says "Continue with OAuth", and gets a green CONNECTED badge. She believes Instagram is wired up and her Reels will post themselves. Nothing will ever publish to her real account. She discovers this only after a week of scheduled posts silently going nowhere — the single most damaging failure mode for a pilot.

**Fix.** Until a real OAuth route exists, never render the word OAuth. Gate the button on actual publisher availability (`InstagramGraphPublisher.isAvailable()`, which needs META_APP_ID *and* META_APP_SECRET) rather than on `META_APP_ID` alone, and when it is unavailable label the button "Add account for export-first publishing" with body copy: "We'll prepare each Reel and send it to your phone to post. Automatic posting to Instagram needs Meta's approval, which we're applying for." When a real OAuth flow lands, have the button hit a `/api/brands/[brandId]/social-accounts/oauth/[platform]` redirect and have the callback pass `providerKind: "META"`.

### P0 — Owner-facing page ignores getProviderHealth entirely and collapses seven states into a live/mock boolean

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:163`

**What the code does.** page.tsx has no import of `getProviderHealth`; line 9 imports only `listSocialAccounts, authorizeBrand, aiStatus, withMediaUrls`. Lines 163-187 build an inline array of `[label, name, live]` triples where `live` is a boolean (`ai.llm !== "mock"`, `meta`, `yt`, `wa === "cloud"`, `billing === "RAZORPAY"`), rendered as `<Badge variant={live ? "success" : "warning"}>{name}</Badge>` at :185. The only consumers of `getProviderHealth` are packages/core/src/alerts.ts:97, packages/core/src/scripts/doctor.ts:130, and apps/web/src/app/admin/page.tsx:33. Because the shape is a boolean, SANDBOX, DEGRADED, ERROR and BLOCKED_EXTERNAL are structurally unrepresentable on this page.

**What the owner experiences.** Every state that means "this looks on but is not really on" — sandbox, degraded, blocked pending Meta approval — renders as a green success pill identical to genuinely live. The owner has no way to tell a working capability from a half-working one, and the carefully written `detail` sentences in provider-health.ts ("Media does not survive a container restart", "Live publishing on accounts you do not own still needs App Review") never reach her.

**Fix.** Delete the inline array at page.tsx:163-179 and render `getProviderHealth()` instead. Map each `ProviderHealth` to a customer-facing row: headline = `p.capability` phrased as an outcome, state pill from a customer label map (LIVE→"On", SANDBOX→"Test mode", MOCK→"Demo mode", DEGRADED→"Needs attention", BLOCKED_EXTERNAL→"Waiting on approval", NOT_CONFIGURED→"Not connected", ERROR→"Not working"), with `p.detail`, `p.activeProvider`, `p.state` and `p.requires` tucked into a `<details>` "Advanced details" element (the admin table at admin/page.tsx:102-121 already proves the data renders cleanly).

### P0 — Storage shows a green "s3/r2" badge when the app is actually writing to local disk

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:175`

**What the code does.** page.tsx:174-177 decides storage state on `process.env.STORAGE_DRIVER === "s3"` alone. The actual driver factory at packages/integrations/src/storage/index.ts:259 requires all four: `env.STORAGE_DRIVER === "s3" && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY` — otherwise it silently falls back to `new LocalStorageDriver(...)` at :269. provider-health.ts:207-212 gets this right (state DEGRADED, detail "Local disk. Media does not survive a container restart and will not scale past one instance."). So with STORAGE_DRIVER=s3 and a missing bucket or key, this page shows a green "s3/r2" pill while every rendered Reel is written to a container-local folder.

**What the owner experiences.** The owner's uploaded salon photos and every rendered Reel vanish on the next deploy or restart, while the integrations page asserted her media was in cloud storage. Broken thumbnails on the Studio and Calendar pages with no explanation, and no warning beforehand that this could happen.

**Fix.** Replace the inline storage check with the `storage` entry from `getProviderHealth()`, which already ANDs S3_BUCKET. Render DEGRADED as an amber "Needs attention" row reading "Your photos and Reels are stored on this server only — they may be lost if the app restarts. Ask your GrowthOS contact to turn on cloud storage."

### P0 — Instagram publishing shows green when only META_APP_ID is set, hiding the App Review block

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:169`

**What the code does.** page.tsx:50 `const meta = Boolean(process.env.META_APP_ID);` and :169 `["Instagram Graph", meta ? "meta" : "mock", meta]` → green success pill labelled "meta". The real publisher gate is packages/integrations/src/publishers/instagram.ts:21-23 `Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET)` — the secret is not checked here. And provider-health.ts:141-147 is explicit that even with the app id set the state is only SANDBOX, needsExternalApproval: true, detail "App configured. Live publishing on accounts you do not own still needs App Review." — never LIVE. Same defect on YouTube: page.tsx:51 checks only YOUTUBE_CLIENT_ID while publishers/youtube.ts:16 requires CLIENT_ID and CLIENT_SECRET.

**What the owner experiences.** The one thing the salon owner most needs to know — "can this thing actually post to my Instagram, or do I still have to post it myself?" — is answered with a green pill that says yes when the honest answer is "not yet, we're waiting on Meta." She will not open the app to post manually, and her content calendar quietly stops producing posts.

**Fix.** Use the `publishing_instagram` / `publishing_youtube` entries from `getProviderHealth()`. Render BLOCKED_EXTERNAL as amber "Waiting on Instagram's approval" with the impact line "Your Reels are ready to post — we send each one to your WhatsApp and you tap once to upload. Automatic posting turns on when Meta approves us," and SANDBOX as "Test mode — works on your own account only."

### P1 — Page header is developer documentation shown to the business owner

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:56`

**What the code does.** page.tsx:54-57 `<PageHeader title="Integrations" description="Everything works in mock mode without credentials. Add keys in .env to switch a provider to live — same interface, same state machine." />`. This is the first and largest explanatory text on the page. "mock mode", "credentials", ".env", "provider", "state machine" are all engineer vocabulary. The Providers card subtitle at :160 is the same register: "Adapter status from environment configuration."

**What the owner experiences.** The Mumbai salon owner reads the top of the page and learns nothing she can act on. Worse, "Everything works in mock mode" reads to a layperson as reassurance that everything is working, which is the opposite of what it means.

**Fix.** Rewrite as owner copy: title "Connections", description "What GrowthOS is connected to today, and what each connection does for your salon. Anything marked Needs attention is worth a quick chat with your GrowthOS contact." Move the .env/state-machine sentence into the admin page or a collapsed "Advanced details" block.

### P1 — Connected account rows say "mock publisher" next to a green CONNECTED badge

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:83`

**What the code does.** page.tsx:81-85 renders `{a.followers.toLocaleString("en-IN")} followers · {a.providerKind === "MOCK" ? "mock publisher" : "live"} · synced {a.lastSyncAt ? ... : "never"}` in 12px muted grey, while :89 renders `<StatusBadge status={a.status} />` which for CONNECTED resolves to `bg-emerald-100 text-emerald-800` via apps/web/src/lib/format.ts:60. Since the connect route always writes MOCK (social-accounts.ts:35/45), every account in a pilot today shows green CONNECTED + "mock publisher" + "synced never".

**What the owner experiences.** Two contradictory signals, and the loud one (a green CONNECTED pill) is the wrong one. "mock publisher" is not English an owner can decode; she will read past it. "synced never" is the only true tell and it is the least prominent text on the row.

**Fix.** Make the badge reflect the publishing reality, not the DB row: when `providerKind === "MOCK"`, show an amber "Demo — not posting yet" pill and a one-line impact string "We can't post to this account yet. Reels will come to your WhatsApp to post yourself." Reserve the green CONNECTED pill for `providerKind !== "MOCK"` with a real `lastSyncAt`.

### P1 — No "Needs attention" state for accounts: EXPIRED/ERROR render as neutral grey with no action and no reason

`apps/web/src/lib/format.ts:31`

**What the code does.** packages/db/prisma/schema.prisma:313-318 defines `SocialAccountStatus { CONNECTED DISCONNECTED EXPIRED ERROR }` and SocialAccount carries `lastError` / `lastErrorAt` (schema.prisma:335-336). But `STATUS_TONE` in apps/web/src/lib/format.ts:31-62 maps only CONNECTED and DISCONNECTED — EXPIRED and ERROR fall through to `bg-muted text-muted-foreground` (status-badge.tsx:16), i.e. the same neutral grey as a deliberately disconnected account. `listSocialAccounts` (packages/core/src/social-accounts.ts:66-77) does not select `lastError` or `lastErrorAt`, so the reason can never be shown. And page.tsx:90 renders any action at all only when `a.status === "CONNECTED"`, so an expired account has no Reconnect button and no Disconnect button — zero affordances.

**What the owner experiences.** A real expired Instagram token (inevitable once OAuth is live — Meta long-lived tokens expire in 60 days) produces a grey "Expired" chip that looks like an off switch she flipped herself, with nothing to click. Publishing stops and the page offers no route back.

**Fix.** Add `EXPIRED` and `ERROR` to STATUS_TONE with the amber/red tones, add `lastError`/`lastErrorAt` to the `select` in social-accounts.ts:66-77, and in page.tsx render a primary "Reconnect" button for EXPIRED/ERROR alongside the reason in plain words ("Instagram signed us out on 3 Sep. Reconnect to keep posting.").

### P1 — Razorpay test keys are shown as green "razorpay" with no Test mode distinction

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:172`

**What the code does.** page.tsx:172 `["Billing", billing.toLowerCase(), billing === "RAZORPAY"]` → a green pill reading "razorpay" whenever `getBillingProvider()` returns the Razorpay adapter (packages/integrations/src/billing/index.ts:105-108, which only calls `rz.isAvailable()`). provider-health.ts:189-194 draws the distinction the page throws away: `envSet("RAZORPAY_KEY_ID") && RAZORPAY_KEY_ID.startsWith("rzp_test") ? "SANDBOX" : "LIVE"`. The spec explicitly calls out Test mode / Live as required states, and this is the money path.

**What the owner experiences.** With test keys configured the owner sees a green "razorpay" pill and reasonably concludes that customer payments are being taken and that revenue figures elsewhere in the app are real money. provider-health.ts:198-199 notes revenue provenance hangs off this ("VERIFIED" vs "USER_SUPPLIED"), so a wrong read here propagates into her revenue reporting.

**Fix.** Use the `billing` entry from `getProviderHealth()` and render SANDBOX as an amber "Test mode" pill: "Payments are in test mode — no real money moves yet, and revenue shown here is not verified." Show green "Live" only for the LIVE branch.

### P1 — Rendering row is hardcoded to green even though ffmpeg availability is checkable and can be false

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:178`

**What the code does.** page.tsx:178 `["Rendering", "sharp + ffmpeg", true]` — the third tuple element is a literal `true`, so the pill is unconditionally green. packages/rendering/src/ffmpeg.ts:43 exports `ffmpegAvailable(): Promise<boolean>` and ffmpeg.ts:10 documents the resolution chain "FFMPEG_PATH → ffmpeg-static → system ffmpeg. Returns null when unavailable", with ffmpeg.ts:68 throwing `"ffmpeg not available"`. There is also no `rendering` entry in getProviderHealth() at all.

**What the owner experiences.** Video rendering is the core of the product. If ffmpeg is missing on the host, every Reel render throws, and the one page that claims to tell the owner what is working still shows a confident green badge — sending her to support with "the app says everything is fine but nothing renders."

**Fix.** Add a `rendering` provider to getProviderHealth() backed by `await ffmpegAvailable()` (state LIVE / ERROR), give it capability "Turning your photos into a finished Reel", and render it like every other row. Remove the hardcoded `true`.

### P1 — Commerce & lead sources card is four inert tiles naming environment variables

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:199`

**What the code does.** page.tsx:199-225 renders four tiles whose descriptions are: "Orders → revenue events (order.paid). Needs SHOPIFY_API_KEY.", "Orders → revenue events. Needs WOOCOMMERCE_KEY.", "payment.captured → revenue + billing. Needs RAZORPAY keys.", "Signed JSON to /api/webhooks/leads and /revenue. Works now." The tiles are plain `<div>`s (:219) — no button, no link, no click handler. The card subtitle at :195 is "Adapters ready; connect when credentials are available."

**What the owner experiences.** A salon owner has no Shopify store and cannot supply a SHOPIFY_API_KEY, but three of the four tiles are addressed to whoever can. There is nothing to click, so the card is pure noise on the page that is supposed to answer "what should I do now". The one that matters to her — how bookings and payments get counted as revenue — is described as "Signed JSON to /api/webhooks/leads".

**Fix.** For a salon-type brand, replace the Shopify/Woo tiles with the two connections she actually has: WhatsApp click-to-chat (already LIVE per provider-health.ts:162-171) and manual revenue entry. Rewrite each tile as outcome + action: "Track bookings from WhatsApp — on. Every Reel gets its own booking link so you can see which Reel brought each customer." Move env var names into Advanced details.

### P1 — The pilot-critical WhatsApp click attribution is absent from the page; the WhatsApp card only shows the Cloud API

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:104`

**What the code does.** provider-health.ts:162-171 defines `whatsapp_click` — capability "Tracked click-to-chat with a quotable reference", state hardcoded LIVE, `requires: []`, with the source comment at :165 "This is the pilot-critical path and it needs no credentials at all." The integrations page never mentions it. Its only WhatsApp surface is the card at page.tsx:102-129, titled "WhatsApp approvals", badged `wa === "cloud" ? "Cloud API" : "Mock"` at :106-108, described as "Daily digest of opportunities; owners reply \"approve 1\" or tap buttons. Inbound webhook: /api/webhooks/whatsapp" (:110-113) — i.e. the `whatsapp_cloud` provider, which is MOCK in the pilot (provider-health.ts:176).

**What the owner experiences.** The owner's read of the page is "WhatsApp: Mock" — the amber pill on the one channel her entire lead flow runs through. In fact her booking links work perfectly and need no credentials. She is told the working thing is broken and never told the working thing exists.

**Fix.** Add a WhatsApp bookings row driven by the `whatsapp_click` health entry, above the Cloud API card: green "On — every Reel gets a booking link, and each click shows up in Leads." Retitle the existing card "Daily WhatsApp digest" so the amber Mock badge is scoped to the digest feature, and reword "Mock" to "Preview only — we can show you the digest here, but it won't reach your phone yet."

### P2 — Social accounts and Brand assets cards render blank bodies when empty

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:68`

**What the code does.** page.tsx:68-98: `{accounts.map(...)}` followed by `{canManage ? <ConnectAccount .../> : null}` — no empty branch. A brand with no accounts and a non-OWNER/ADMIN viewer (`canManage` at :46 is `["OWNER","ADMIN"].includes(ctx.role)`) sees a card titled "Social accounts" with a completely empty body. Same at :140-153 for assets: an empty `<div className="mb-3 grid grid-cols-4 ...">` then a conditional uploader. The WhatsApp panel by contrast does handle it — actions.tsx:159-160 renders "No messages yet."

**What the owner experiences.** On first login — exactly when the owner most needs direction — the two cards that should be driving her first action are blank boxes. She cannot tell whether the app is broken, still loading, or waiting on her.

**Fix.** Add empty states matching the WhatsApp panel's pattern: "No accounts connected yet. Connect Instagram so we know where your Reels are going." and "No photos yet. Upload 5-10 salon photos — we use your real photos before generating anything."

### P2 — Digest button is disabled with the fix named in the label but no link to it

`apps/web/src/app/app/b/[brandId]/integrations/actions.tsx:186`

**What the code does.** actions.tsx:182-192: `<Button ... disabled={!number} ...><Send /> Send today's digest{number ? ` to ${number}` : " (set WhatsApp number in Brand Brain)"}</Button>`. The instruction lives inside the label of a disabled control, so it is rendered at reduced opacity, is not a link, and Brand Brain is a separate page at `/app/b/[brandId]/brain` (shell.tsx BRAND_NAV). The "Simulate reply" button at :199-206 is disabled on the same condition with no explanation at all.

**What the owner experiences.** The owner sees a greyed-out button whose text runs long on a phone and has to work out that "Brand Brain" is a nav item she must visit, then find the WhatsApp field there, then come back.

**Fix.** Keep the button label short and put the remedy in helper text below it as a real link: "Add your WhatsApp number in Brand Brain to turn on daily digests" linking to `/app/b/${brandId}/brain`.

---

## Home / brand dashboard

`P0 3 · P1 7 · P2 4`

Today the brand dashboard is a 30-day analytics report, not an action surface. It opens with five ratio cards (approval rate, approved→published, leads/post, revenue/post, ROI %), then a three-series chart, then four reference cards. Every count the spec asks for — opportunities ready, awaiting approval, scheduled, new leads, bookings, attributed revenue — is either absent, buried in a hint string, or demoted to non-clickable caption text; there is no next-best-action anywhere in the codebase (grep for nextBestAction returns nothing). Worse, three of the headline numbers are wrong or overclaimed: the revenue hint says "attributed" while summing every revenue event including explicitly-unattributed ones, the approval-rate hint names a denominator different from the one actually divided by, and the chart's Leads series silently drops lead counts. A brand-new salon would land on a wall of 0% / ₹0 / — with no empty state, even though EmptyState exists and is used on Studio, Leads and Revenue.

### P0 — The home surface has no next best action and no TODAY/THIS WEEK counts — it opens with five efficiency ratios

`apps/web/src/app/app/b/[brandId]/page.tsx:84`

**What the code does.** Lines 84-117 render the hero row as five StatCards, all of which are ratios or rates: "Content approval rate" (percent), "Approved → published" (percent), "Leads / published post" (n.leadsPerPublished.toFixed(2)), "Revenue / published post", "Content ROI" (percent). Not one is a count of something waiting for the owner. The counts the spec names live elsewhere: `proposed` appears only inside button text at line 56 (`${proposed} ideas waiting`); `needsApproval` appears only as CardDescription prose at lines 199-201; scheduled items are a 4-row list at lines 210-225; new leads exist only inside a hint string at line 100 (`${c.leads} leads · ${c.qualifiedLeads} qualified`); bookings/conversions are computed in the loader (packages/core/src/analytics-service.ts:75, returned at :160) and never rendered on this page at all. A repo-wide grep for `nextBestAction|next best action|NextAction` across apps/web/src, packages/core/src and packages/analytics/src returns zero matches.

**What the owner experiences.** A salon owner opens the app on her phone between clients and gets "Content approval rate 67%" as the largest thing on screen. She has no way to learn that 3 drafts are blocking her posting schedule and 2 WhatsApp leads came in overnight — those facts are in 11px grey caption text or nowhere. The one thing she needs (what do I touch first?) requires her to read five ratios, interpret them, and then guess a destination from a 12-item sidebar.

**Fix.** Replace the five-ratio hero with a single NEXT BEST ACTION block plus a compact TODAY strip. Pick the action by a deterministic priority ladder in a helper (e.g. packages/core/src/next-action.ts): unreplied NEW leads > items in NEEDS_APPROVAL > zero scheduled posts for the next 3 days > proposed opportunities > readiness gaps > nothing to do. Render it as a full-width card with one primary button that deep-links (Studio already accepts ?status=NEEDS_APPROVAL — see apps/web/src/app/app/b/[brandId]/studio/page.tsx:29-31). Under it put six small counts with links: ideas ready, awaiting approval, scheduled, new leads, bookings, attributed revenue. Demote the five ratios to Analytics, which already shows them (apps/web/src/app/app/b/[brandId]/analytics/page.tsx:63-78).

### P0 — "₹X attributed" on the dashboard actually sums unattributed revenue too, and bypasses the repo's own revenueClaim() honesty helper

`apps/web/src/app/app/b/[brandId]/page.tsx:107`

**What the code does.** Line 104-110 renders `label="Revenue / published post"`, `value={formatInr(n.revenuePerPublished)}`, `hint={`${formatInr(c.revenue)} attributed`}`. But `c.revenue` comes from packages/core/src/analytics-service.ts:76-79, `prisma.revenueEvent.aggregate({ where: { brandId, occurredAt: range }, _sum: { amount: true } })` — no contentItemId filter, and RevenueEvent.contentItemId is nullable (packages/db/prisma/schema.prisma:1093). getRevenueAttribution in the same file explicitly tracks the opposite (analytics-service.ts:234-243 accumulates `unattributed` for events with no contentItem), and the Revenue page correctly shows `rev.total - rev.unattributed` and wraps it in `revenueClaim(...)` (apps/web/src/app/app/b/[brandId]/revenue/page.tsx:53-60). packages/analytics/src/claims.ts:22-56 exists precisely to gate this: MIN_CONVERSIONS_FOR_REVENUE_CLAIM = 3, and revenueClaim() downgrades to "indicative only, too few data points" below that. The dashboard imports none of it.

**What the owner experiences.** The owner records a ₹15,000 walk-in booking manually with no content touch. The dashboard's home screen tells her that ₹15K is "attributed" to her Reels and that each published post is worth ₹15K. She scales her content spend on a number that the Revenue page, two clicks away, would have labelled unattributed. This is the exact overclaim the codebase's own honesty rules (claims.ts header cites RULE-06, BR-022, BR-025) were written to prevent, on the single most-viewed screen.

**Fix.** Have getBrandDashboard return attributed revenue separately (add `contentItemId: { not: null }` to a second aggregate, or reuse the unattributed split from getRevenueAttribution). On the card, show attributed revenue as the value, and generate the hint with `revenueClaim(label, { sampleSize: c.published, conversions: c.conversions, model: "LAST_TOUCH" })` so it degrades to "indicative only" below 3 conversions. Drop "Revenue / published post" from the hero entirely, or gate it behind claimStrength() !== "INDICATIVE".

### P0 — The Leads series on the main chart silently drops lead counts, and all three series are plotted against post publish date rather than event date

`packages/core/src/analytics-service.ts:140`

**What the code does.** Lines 140-144: `for (const l of leadTrend) { const d = l.createdAt.toISOString().slice(0,10); const e = daily.get(d) ?? {date:d, views:0, leads:0, revenue:0, published:0}; daily.set(d, e); }` — `l._count` is fetched (line 93) but never added to `e.leads`. The loop only ever inserts a zero-filled bucket. Separately, the groupBy at line 93 is `by: ["createdAt"]` on a full DateTime, so it yields one row per lead regardless. The only leads that reach the chart come from lines 131-138, which bucket `r.leads` and `r.revenue` by `r.publishedAt` — the post's publish date, not the date the lead or the rupee arrived. This feeds apps/web/src/app/app/b/[brandId]/page.tsx:129-136 under the title "Views, leads and revenue" (line 122) on a date x-axis.

**What the owner experiences.** A day on which the salon got 6 WhatsApp leads but published nothing shows a flat zero on the Leads line. And a Reel published on the 3rd that produced revenue on the 20th puts that revenue spike on the 3rd. The owner reads the chart as "leads and money per day", sees a dead line, and concludes the system isn't working — or attributes a revenue spike to the wrong day and posts the wrong thing next.

**Fix.** Fix the aggregation: group leads by day in SQL (or map/reduce in JS over `createdAt.toISOString().slice(0,10)`) and do `e.leads += count`. Decide one semantic and label it: either bucket by event date (lead createdAt, revenueEvent occurredAt) and title the card "Leads and revenue by day", or keep publish-date bucketing and retitle to "Results by post publish date". Also bucket in the brand timezone — ctx.brand.timezone is already available and used at page.tsx:219 — since toISOString() puts a 1am IST lead on the previous day.

### P1 — "Content approval rate" divides by a different denominator than the one its own hint displays, and is unclamped

`apps/web/src/app/app/b/[brandId]/page.tsx:88`

**What the code does.** Lines 85-90: value is `percent(n.approvalRate)`, hint is `${c.approved} approved of ${c.decided} decided`. But n.approvalRate = roi.approvalRate = `div(i.approved, i.created)` (packages/analytics/src/attribution.ts:53) where `created` is `prisma.contentItem.count(...)` (analytics-service.ts:47-54) and `approved` is `prisma.contentOpportunity.count(...)` (analytics-service.ts:55-61). `decided` (analytics-service.ts:62-70) is a third, unused-in-the-math opportunity count. So the fraction shown to the user is approved/decided while the percentage is approved/created — two different populations (opportunities vs content items). `percent()` (packages/shared/src/utils.ts:44-46) does no clamping.

**What the owner experiences.** The owner does the arithmetic in her head — "4 approved of 5 decided" should read 80% — and the card says 133%, or 40%. Either she stops trusting the numbers, or she trusts the wrong one. If she ever drafts content directly in Studio without going through Blitz, `created` grows and her "approval rate" falls for no reason she can perceive.

**Fix.** Make the numerator and denominator the same population. Either compute approvalRate as approved/decided in computeRoi (both opportunity counts), or keep approved/created and change the hint to `${c.approved} of ${c.created} pieces made it through`. Given the audience, prefer dropping this card from the home surface entirely — it measures the recommender, not the business.

### P1 — "3 item(s) need approval in Studio" is unclickable caption text, and the card body contradicts it

`apps/web/src/app/app/b/[brandId]/page.tsx:198`

**What the code does.** Lines 195-209: the Upcoming card's CardDescription is `needsApproval > 0 ? `${needsApproval} item(s) need approval in Studio` : "Scheduled publications"`. The card body (lines 204-225) lists only items with status SCHEDULED or PUBLISHING (query at lines 35-40), so when nothing is scheduled it also renders "Nothing scheduled. Approve an idea in Blitz to get started." (lines 205-209). Neither the description nor the empty-state sentence is a link. Studio already supports the deep link this needs: `searchParams: { status?: string }` filtered against CONTENT_STATUSES at apps/web/src/app/app/b/[brandId]/studio/page.tsx:22-31.

**What the owner experiences.** The most time-critical state in the whole product — drafts sitting unapproved, blocking every downstream post — is rendered as grey subtitle text the owner's eye skips, in a card whose body simultaneously tells her she has nothing and should go somewhere else ("Blitz"). She is told two contradictory things and given zero tappable targets. On a phone this is the difference between approving in one tap and never finding it.

**Fix.** Split into a proper action row: when needsApproval > 0, render a primary Button linking to `${base}/studio?status=NEEDS_APPROVAL` reading "Approve 3 drafts" — and put it above the fold, not in a third-row card description. Fix the plural ("1 draft" / "3 drafts", not "item(s)"). Make the empty-state sentence a link to `${base}/opportunities`.

### P1 — A brand-new brand gets a wall of 0% / 0.00 / ₹0 / — with no empty state, though EmptyState exists and is used everywhere else

`apps/web/src/app/app/b/[brandId]/page.tsx:84`

**What the code does.** There is no branch anywhere in page.tsx for c.published === 0. On day one the page renders: five StatCards showing "0%", "0%", "0.00", "₹0", "—" (lines 85-116; contentRoi is null when generationCostInr is 0 per attribution.ts:50, so the ROI card shows a bare em-dash), a chart reading "No data in this range" (charts.tsx:30-35), "Publish a few posts and insights will appear here." (line 146), "No published content in range." (line 170), "Nothing scheduled…" (line 206), and "No data yet" (line 239). Six separate empty messages. apps/web/src/components/app/empty-state.tsx is never imported by this file (imports, lines 1-23), yet Studio (studio/page.tsx:57-67), Leads and Revenue (revenue/page.tsx:75-78) all use it.

**What the owner experiences.** First impression for the pilot salon owner is six flavours of nothing plus five zeros, which reads as "this product is broken" rather than "you haven't started yet". Nothing on the screen tells her the one thing that is true: she needs to generate her first ideas. The single CTA that would help is a small outline-ish button in the header (line 54-58).

**Fix.** Add an early branch: if `c.published === 0 && proposed === 0 && needsApproval === 0`, render a full-width EmptyState — icon Sparkles, title "Let's get your first Reel out", description naming her salon and city, action = Button to `${base}/opportunities` — and suppress the five ratio cards and the chart entirely until there is at least one published post.

### P1 — Salon readiness — the actual gates on attribution working — never appears on home; only Brand Brain completeness does

`apps/web/src/app/app/b/[brandId]/page.tsx:62`

**What the code does.** Lines 62-82 render a single amber card driven by `ctx.brand.brain?.completeness ?? 0` when completeness < 60. Meanwhile packages/core/src/salon-profile.ts:121-170 (getSalonReadiness) computes a six-item checklist with `required: true` on "Service menu with prices", "Booking WhatsApp number" (hint: "Every tracked CTA sends customers here — attribution needs it."), "Photos or before/after proof", and "Brand voice and city set". That function is only ever called from apps/web/src/app/app/b/[brandId]/salon/page.tsx:20 — a setup page the owner has no reason to revisit. The dashboard never calls it.

**What the owner experiences.** Without a booking WhatsApp number there is no tracked CTA, so leads and revenue can never be attributed — every number on this dashboard stays zero forever. The owner sees ₹0 attributed and blames the AI, when the real cause is one missing field that the system already knows about and can name. Brand Brain completeness at 62% would even suppress the only warning card she does get.

**Fix.** Call getSalonReadiness (or a vertical-generic equivalent) in the dashboard's Promise.all and render a blocking banner above the fold whenever `!readiness.ready`, listing the failing required items with their existing `hint` copy and a button to the setup route. Merge Brand Brain completeness into the same checklist rather than giving it its own card — the owner should see one "finish setup" surface, not two competing ones.

### P1 — Owner-facing copy is written in product-team language: "north-star metrics", "vanity metrics", "Blitz", "COHORT · 1 posts · 40% confidence"

`apps/web/src/app/app/b/[brandId]/page.tsx:52`

**What the code does.** Line 52: `description="Last 30 days. North-star metrics first; vanity metrics second."`. Line 154-156 renders each insight's footer as `{i.kind} · {i.sampleSize} posts · {Math.round(i.confidence * 100)}% confidence` — i.kind is a raw enum ("COHORT", "FORMAT", "TIMING") and the confidence values it multiplies are hardcoded heuristics, not statistics: packages/analytics/src/insights.ts:24 sets `confidence: 0.4`, :52 sets `0.6`, and :41 uses `Math.min(0.9, 0.5 + sample * 0.08)`. Line 208 and line 142 ship "Blitz" and "performance dataset" to the owner; "Blitz" is the sidebar label for /opportunities (components/app/shell.tsx:66).

**What the owner experiences.** "North-star vs vanity metrics" is internal framing that tells a salon owner nothing about her salon. "COHORT · 1 posts · 40% confidence" presents an arbitrary constant as a statistical measure — fake precision that either misleads her or, more likely, makes her ignore the insights panel entirely. "Approve an idea in Blitz" sends her hunting for a word that means nothing outside this team.

**Fix.** Rewrite line 52 to something dated and concrete, e.g. "What happened in the last 30 days, and what to do next." Replace the insight footer with plain language driven by claimStrength() from packages/analytics/src/claims.ts — "Based on 4 posts — early signal" / "too few posts to be sure yet" — and drop the raw kind enum and the percentage. Either rename the Blitz nav item to "Today's ideas" or always refer to it by that phrase in body copy.

### P1 — The hero chart plots views, leads and rupees on one shared Y axis with no legend at all

`apps/web/src/components/app/charts.tsx:37`

**What the code does.** TimelineChart (charts.tsx:23-74) imports Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis from recharts — no Legend, and none is rendered. A single `<YAxis tickFormatter={(v) => formatNumber(v)} />` at lines 54-58 serves every series. The dashboard passes three series onto it (page.tsx:129-136): views, leads, and "Revenue ₹". Series names reach the user only via the hover Tooltip (line 59).

**What the owner experiences.** Views are in the thousands, leads in single digits. On a shared axis the Leads area is a flat line pinned to zero — invisible — while revenue in rupees is drawn as if it were comparable to a view count. With no legend, and on a phone where there is no hover, the owner cannot tell which coloured band is money and which is views. The card title says "Views, leads and revenue" and then refuses to say which is which.

**Fix.** Add a `<Legend />` (or a small static colour key above the chart), give revenue and leads their own right-hand `<YAxis yAxisId="right" />`, and format the revenue axis and tooltip as ₹ rather than through formatNumber. Better for this audience: split into two stacked mini-charts — "Leads and bookings" on top, "Views" below and visually secondary — so revenue is the hero and views are clearly the supporting metric.

### P1 — "Content ROI" renders an unbounded percentage against credit cost only, producing figures like 29,900%

`apps/web/src/app/app/b/[brandId]/page.tsx:113`

**What the code does.** Line 111-116: `value={n.contentRoi == null ? "—" : `${Math.round(n.contentRoi * 100)}%`}`, hint `${c.creditsUsed} credits ≈ ${formatInr(c.generationCostInr)}`. roi = `(revenue - generationCostInr) / generationCostInr` (packages/analytics/src/attribution.ts:50), and CREDIT_TO_INR = 5 (packages/shared/src/constants.ts:138). Ten credits of generation is ₹50; against ₹15,000 of recorded revenue that renders "29900%". When no credits have been spent, roi is null and the card shows a bare "—" with no explanation.

**What the owner experiences.** A number like 29,900% is not information — it is either dismissed as a bug or believed and acted on. It also defines "cost" as generation credits alone, ignoring the owner's time, her staff, and the fact that the revenue numerator (see the attribution finding above) includes walk-ins the Reels never touched. And when she is brand new, the card's answer to "what will this cost me?" is a dash.

**Fix.** Replace the percentage with a multiple the owner can say out loud — "₹12 back for every ₹1 of generation" — capped and gated on claimStrength() >= EMERGING. Show the cost side explicitly on home (credits used this month, credits remaining, approximate ₹) since the sidebar credit balance at components/app/shell.tsx:269 is inside an `<aside>` that is `hidden … lg:flex` (shell.tsx:252) and therefore invisible on a phone. When contentRoi is null, say "No generation cost yet" instead of "—".

### P2 — On a phone the owner scrolls past five ratio cards and a chart before reaching anything actionable

`apps/web/src/app/app/b/[brandId]/page.tsx:84`

**What the code does.** Line 84: `grid gap-3 *:min-w-0 sm:grid-cols-2 xl:grid-cols-5` — below the 640px sm breakpoint this is a single column, so the five StatCards stack vertically. Each StatCard is `p-4` with a text-2xl value and two text-xs lines (components/app/stat-card.tsx:21-37), roughly 100px tall. Below them sits a 220px-tall chart (charts.tsx:37) in a lg:grid-cols-3 block that also collapses to one column at line 119, then three more full-width cards at line 163. The Upcoming card — the only place scheduled work and the approval count appear — is roughly the eighth block down.

**What the owner experiences.** The pilot owner uses her phone. She has to scroll through five stacked percentage cards and a chart she can't read before reaching the one card that mentions work waiting for her, and there is no bottom nav or sticky action to shortcut it. In practice she will open the app, see percentages, and close it.

**Fix.** After introducing the next-best-action block, put it first in DOM order and render the six counts as a two-column compact grid of small tiles (not 100px StatCards) directly beneath it. Move the chart and the three reference cards below a "See the numbers" boundary, or behind a collapsed section, on small screens.

### P2 — The "Languages" list has no empty guard while "Formats" directly above it does, leaving a dangling heading

`apps/web/src/app/app/b/[brandId]/page.tsx:255`

**What the code does.** Lines 238-249 guard formats: `dash.top.formats.length === 0 ? <p>No data yet</p> : dash.top.formats.map(...)`. Lines 251-263 do not: the "LANGUAGES" heading renders unconditionally and is followed by `dash.top.languages.map(...)` with no length check, so with no performance rows it renders a label with nothing under it.

**What the owner experiences.** Minor, but on a new brand the card reads "Formats — No data yet" then "Languages" followed by blank space, which looks like a rendering failure rather than an empty result.

**Fix.** Mirror the formats guard for languages, or extract a small `<AvgList label items />` used by both.

### P2 — The brand error boundary prints the raw error message to the owner with no support path

`apps/web/src/app/app/b/[brandId]/error.tsx:25`

**What the code does.** Lines 22-26 render `{notFound ? "This brand doesn't exist…" : error.message}` — the raw Error.message, with `notFound` decided by a regex on that same message (line 16). Recovery offers only "Back to app" and "Try again" (lines 28-32). There is no loading.tsx under apps/web/src/app/app/b/[brandId]/ either (only apps/web/src/app/app/loading.tsx exists), so the dashboard's four parallel queries block the whole route with no skeleton.

**What the owner experiences.** When something breaks, the salon owner sees developer text she cannot act on and has no way to report it. And because the route has no loading boundary, a slow analytics query leaves her on a blank screen with no indication anything is happening — on a patchy mobile connection she will assume it's frozen.

**Fix.** Show a fixed, plain-language message plus the `error.digest` as a short reference code and a WhatsApp/support link; keep error.message behind a details toggle. Add a loading.tsx for the brand route rendering the dashboard's card skeletons.

### P2 — The dashboard authorizes the brand three times and loads every content item id to compute credit spend

`apps/web/src/app/app/b/[brandId]/page.tsx:31`

**What the code does.** Line 30 calls `requireBrand(user.id, brandId)` (cached wrapper around authorizeBrand with "brand:read", apps/web/src/lib/session.ts:51-60), line 31 calls `authorizeBrand(user.id, brandId, "analytics:read")` uncached, and getBrandDashboard calls `authorizeBrand(userId, brandId, "analytics:read")` again at packages/core/src/analytics-service.ts:19 — each doing a `brand.findUnique` plus an org-context lookup. The layout at layout.tsx:16 adds a fourth (deduped by the cache). Separately, analytics-service.ts:80-91 computes credit spend by first running `prisma.contentItem.findMany({ where: { brandId }, select: { id: true } })` with no limit and no date bound, then passing every id into a `contentItemId: { in: [...] }` clause.

**What the owner experiences.** This is the most-loaded page in the product. The redundant auth round-trips add latency on every open, and the unbounded id list turns into a multi-thousand-element IN clause for any brand with real history — slow, and eventually a query-size failure. The owner experiences it as a dashboard that takes several seconds to appear, with no skeleton.

**Fix.** Pass the already-resolved BrandContext into getBrandDashboard instead of re-authorizing (or wrap authorizeBrand in React `cache` the way requireBrand is), and drop the duplicate call at page.tsx:31. Replace the id-list credit query with a join or a direct `where: { contentItem: { brandId } }` filter on creditLedgerEntry.

---

## Content Studio

`P0 3 · P1 9 · P2 5`

The Studio editor is a 4-tab workspace (Edit / Script & storyboard / Versions / Publishing) with a right rail holding the preview, the export panel and a "Next step" card. The bones are genuinely good: every edit creates a new version and nothing is destroyed (`service.ts:93`), the Versions tab gives a real undo via "Use this", the "Next step" card is a rare and welcome bit of next-action design, and the ExportPanel is the most owner-friendly thing in the app — download, copy caption, mark published. But the editor never re-reads server state into its form, so the AI buttons a salon owner is most likely to press (Regenerate hook, Regenerate caption, Localize) visibly do nothing and can silently overwrite the AI's work; the Publishing tab presents mock-published posts with fabricated view counts and a dead "View post" link as if they were real Instagram posts; and the one credit number shown before spending is the wrong one — the pre-flight `/estimate` endpoint that computes the real ₹ cost and the blockers exists but is never called from the UI. On a phone, the preview and every primary action sit below the entire edit form.

### P0 — Form state never re-syncs after a server action, so Regenerate/Localize appear to do nothing — and the next Save overwrites the AI's output with stale text

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:154`

**What the code does.** `const [form, setForm] = useState({ hook: v?.hook ?? "", caption: v?.caption ?? "", ... })` (154-161) initialises from props exactly once. Every mutation goes through `run()` (185-196), which finishes with `router.refresh()`. `router.refresh()` re-renders the server component and hands down new props but explicitly preserves client React state, and there is no `useEffect` resync, no `key` on `<ContentEditor>` in `page.tsx:22`, and `setForm` is called only from `onChange` handlers. So after "Regenerate hook" (325-337) the toast says "New hook generated" while the Hook input still shows the old hook. Worse, `dirty` (168-175) compares stale `form` against the NEW `v`, so it flips to true, enabling "Save as new version" (447), whose PATCH body sends the stale `hook`/`caption`/`script` (432-442) — `updateVersion` writes them as a new current version (`packages/core/src/content/service.ts:114`).

**What the owner experiences.** The salon owner taps the refresh icon next to Hook. A green toast says a new hook was generated and credits are spent, but the text on screen is unchanged. She taps it three or four more times, burning credits each time, concludes the feature is broken, and gives up. If she instead taps the now-enabled "Save as new version", she silently discards every regeneration and every localization and writes her original English text back as the current version — while believing she just saved the new one. Same failure for Localize (1069-1082) and for "Use this" on an old version (666-683).

**Fix.** Derive the editable fields from the current version instead of freezing them: track only a `draft` overlay plus the version id it was based on, and reset it whenever `item.currentVersionId` changes (`useEffect(() => setForm(fromVersion(v)), [item.currentVersionId])`), or pass `key={item.currentVersionId}` to `<ContentEditor>` in `page.tsx:22` so a new version remounts the editor. If the owner has unsaved local edits when a regeneration lands, show an explicit "Keep my text / Use the new version" choice rather than silently picking one.

### P0 — Mock publications render as real Instagram posts — fake "View post" link and invented view/like counts with no demo marker anywhere in the Studio

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:714`

**What the code does.** The Publishing tab renders `p.externalUrl` as a "View post" link (714-723) and `p.metrics[0]` as a 7-cell grid of views/likes/comments/shares/saves/clicks/whatsapp (728-744), with no indication of provenance. `getPublisher` falls back to `MockPublisher` whenever credentials are missing (`packages/integrations/src/publishers/index.ts:23-28`); `MockPublisher.publish` fabricates `https://instagram.com/p/<sha1>` (`mock.ts:46-50`) and `fetchMetrics` fabricates a logistic view curve, `views = 800 + s*12000` scaled by post age (`mock.ts:56-82`). `listSocialAccounts` does select `providerKind` (`packages/core/src/social-accounts.ts:73`), but `studio/[contentId]/page.tsx:25-27` drops it when building the `accounts` prop, so the editor cannot tell mock from live even if it wanted to. The only warning is one line of dialog description text — "Mock publishers are used until Meta/YouTube credentials are configured" (1024-1026) — that appears after the owner has already decided to publish.

**What the owner experiences.** The owner clicks Publish now, gets a "Published" toast, and within a day the Studio shows her 4,200 views, 260 likes and 31 WhatsApp clicks on a post that does not exist on Instagram. She will tell customers about it, may report the numbers to whoever is funding the pilot, and will only discover the truth when someone opens the dead instagram.com/p/ link. For a product whose entire promise is "did it make money", inventing the numbers that answer that question is the single most damaging thing this screen can do.

**Fix.** Pass `providerKind` through `page.tsx:25-27`, and in the Publishing tab wrap any publication whose account is MOCK in an unmissable banner — "Demo publish. This was not posted to Instagram and these numbers are simulated." Suppress the "View post" link and grey out or hide the metrics grid entirely for mock publications. Better still for the pilot: when no live publisher is configured, hide "Schedule"/"Publish now" from the Next step card and leave only the ExportPanel path, which is honest and already works.

### P0 — The render button quotes only base credits, not the real charge, and the pre-flight cost/blocker estimate that exists for exactly this is never called

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:894`

**What the code does.** The button reads `Approve preview & render final ({CONTENT_FORMAT_META[item.format]?.baseCredits} cr)` (894-895). The actual charge in `renderFinal` is `required = meta.baseCredits + Math.ceil(premiumSeconds * 4)` (`packages/core/src/content/generation.ts:358`), then further `credits += tts.credits` (441) and `credits += gen.credits` (475) before `consumeCredits({ credits })` (566). The render route only pre-checks `baseCredits` (`render/route.ts:13`), so the job is enqueued and the real credit check fails later, inside the worker. Meanwhile `estimatePremiumRender` returns `estimatedPremiumCostInr`, `totalCredits`, `creditBalance`, `allowed`, `blockers` and notes such as "FAL_KEY is not configured, so premium segments render deterministically. This is not real generated footage." (`packages/core/src/premium-render.ts:17-79`), exposed at `GET .../content/[contentId]/estimate` and documented as "Pre-flight premium cost estimate shown before any spend (BRD §4)" — and `grep` finds zero callers in `apps/web/src/app/app`. The dashboard already knows how to talk about money properly: `apps/web/src/app/app/b/[brandId]/page.tsx:114` renders `${c.creditsUsed} credits ≈ ${formatInr(...)}`.

**What the owner experiences.** A salon owner does not know what a credit is worth. She is shown "8 cr", approves, waits, and is charged 8 + 24 premium + voiceover credits — or the render dies mid-way with an insufficient-credits error after two minutes of waiting. She has no way to know in advance that this particular reel is the expensive kind, and no way to see the honest note that the premium footage is not actually AI-generated. "What will it cost" is one of the five questions this product exists to answer, and this is the exact moment it is asked.

**Fix.** Fetch `/estimate` when the Next step card mounts and render the real numbers on the button and beneath it: "Make the final video — 32 credits (about ₹X). You have Y left." Show `blockers` as a disabled state with the plain-language reason instead of letting the job fail in the worker, and surface `notes` (including the not-real-footage note) above the button.

### P1 — Client-side job polling times out at 180s while a render is budgeted 120-170s and retried up to 3 times — the owner is told the render failed when it is still running

`apps/web/src/lib/fetcher.ts:59`

**What the code does.** `waitForJob` throws `ApiError("Job timed out", "TIMEOUT", 504)` after `opts.timeoutMs ?? 180_000` (59-60), and the editor calls it with no options (`editor.tsx:204`). Jobs default to `maxAttempts: 3` (`packages/jobs/src/service.ts:51`). The project's own e2e test comments say the render pipeline is "allowed 120-170s on its own" and "a render that needs a retry costs twice over", which is why that test sets a 600s timeout (`e2e/tests/critical-path.spec.ts:75-79`). On timeout, `run()` (191-195) hits the catch branch, toasts the raw message, and never calls `router.refresh()` — so the page keeps showing "No preview yet" even after the render lands.

**What the owner experiences.** The owner taps "Approve preview & render final", waits three minutes staring at a spinner with no progress indication, and gets a red toast reading "Job timed out". Her video is in fact rendering successfully in the background. She has no way to tell, so she either abandons the reel or taps render again. The credit ledger is idempotent per version (`consumeCredits` referenceKey at `generation.ts:570`), so she is not double-charged — but she waits another three minutes for nothing.

**Fix.** Raise the render timeout to cover the retry budget (`waitForJob(job.id, { timeoutMs: 600_000 })`), and on timeout show a neutral message rather than an error: "Still rendering — this can take a few minutes. We'll update this page when it's ready." Poll `router.refresh()` on an interval instead of only after success, and render a progress state (Queued / Making frames / Adding voiceover / Encoding) from the job status rather than a bare spinner.

### P1 — On a phone the video preview and every primary action sit below the entire edit form

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:298`

**What the code does.** `<div className="grid gap-6 lg:grid-cols-[1fr_360px]">` — the two-column split only applies at `lg` (1024px). Below that it is a single column in DOM order: the tab bar and the whole Edit card (hook, 6-row caption textarea, CTA, hashtags, template select, format select, three action buttons — roughly 309-474) come first, and only then the preview card (810-866), the ExportPanel (868-874) and the "Next step" card holding "Approve preview & render final", "Schedule" and "Publish now" (876-1000). No `order-first`, no sticky action bar.

**What the owner experiences.** The owner uses a phone. She opens a reel and sees a wall of text fields, with no picture of what she is making and no button telling her what to do next until she scrolls past a full screen of form. The one design element on this page that answers "what should I do now" — the Next step card — is the last thing she reaches.

**Fix.** Put the preview and the Next step card first on small screens (`order-first lg:order-none` on the right rail, or move the preview above the Tabs in the mobile layout), and pin the single primary action from the Next step card to a sticky bottom bar below `lg` so "Make the final video" / "Schedule" is always one tap away.

### P1 — Scenes can be added but never removed or reordered

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:566`

**What the code does.** The storyboard action row offers only "Add scene" (568-588), "Regenerate script" (589-604) and a conditional "Save" (605-624). Each scene block (487-565) renders four inputs and no delete or move control. `form.script` is only ever appended to.

**What the owner experiences.** The owner taps "Add scene" out of curiosity, gets an empty 3-second scene, and cannot get rid of it. Her only escape routes are to regenerate the whole script (losing her edits) or to go to the Versions tab and activate an earlier version — neither of which is discoverable from where she is standing. If she saves and renders, she pays for a reel with three seconds of blank footage in it.

**Fix.** Add a remove control per scene (with the array reindexed so `index` stays 0..n-1, which `updateVersionSchema` requires) and up/down move buttons. Disable removal at one scene. While there, an inline "total length: 18s" readout would tell her when she has built something too long for a Reel.

### P1 — Changing the Format dropdown immediately fires an irreversible server action that creates a version and resets the template — no confirmation

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:404`

**What the code does.** `<Select value={item.format} onChange={(e) => run("format", async () => { await post("/format", { format: e.target.value }); }, "Format changed — new version created")}>` (404-422). `changeFormat` (`packages/core/src/content/service.ts:174-192`) updates the item, forces `status: "NEEDS_APPROVAL"`, overwrites `templateKey` with `templatesForFormat(format)[0]`, and delegates to `updateVersion`, which creates a new version and re-renders all preview frames. The option labels expose the pricing tier as `Reel · 8 cr` (417-421).

**What the owner experiences.** On a phone, a select is a scrolling wheel — a stray thumb turns a Template Reel into a Carousel. The owner instantly loses her chosen template, her approved status resets, and a new version appears. Nothing warned her and nothing offers to undo it; the "Format changed" toast arrives after the fact. Combined with the stale-form bug above, the Template dropdown next to it (388-401) then keeps showing the old, now-invalid template.

**Fix.** Confirm before switching: "Change this from a Reel to a Carousel? Your current template and preview will be replaced." Better, move Format out of the Edit form entirely — it is a structural decision made once at generation time, not a routine edit alongside hook and caption — and if it stays, at minimum stop resetting the template silently.

### P1 — Unsaved edits are destroyed without warning by Regenerate all, Localize, or leaving the page

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:456`

**What the code does.** "Regenerate all" (456-470) and "Localize" (453-455) are placed directly beside "Save as new version" (427-452) and call the server with no reference to the local `form` state and no check on `dirty` (168-175). There is no `beforeunload` handler and no route-change guard anywhere in the component. `regeneratePart` builds the new version from the stored `v`, not from what is on screen (`packages/core/src/content/generation.ts:616-631`).

**What the owner experiences.** The owner spends five minutes rewriting the caption in her own words, then taps the ✨ "Regenerate all" button sitting inches away to see what else the AI suggests. Her rewrite is gone — it was never sent to the server — and because of the state bug it is still sitting in the textarea, so she may not even realise until much later. Same when she taps back to Studio without saving.

**Fix.** Disable (or confirm through) Regenerate all and Localize while `dirty` is true — "You have unsaved changes. Save them first, or discard?" — and add a `beforeunload` / route-change guard. Given that every save creates a version anyway and nothing is destructive server-side, the simplest fix is to autosave a version on blur and drop the manual Save button entirely.

### P1 — Every validation failure reaches the owner as the single word "Invalid input", and the scene-duration field can trivially produce one

`apps/web/src/lib/api.ts:41`

**What the code does.** `fail()` maps any `ZodError` to `message: "Invalid input"` with the real detail in `details` (41-52). `api()` throws with `body.error?.message` only (`fetcher.ts:33-38`) and `run()` toasts `e.message` (192). Nothing in the editor reads `details`. Meanwhile `updateVersionSchema` enforces `durationSec: z.number().min(0.5).max(60)`, `hook: max(400)`, `caption: max(4000)`, `hashtags: max(30)` (`packages/shared/src/schemas.ts:102-117`), and the duration input does `Number(e.target.value)` (516) — clearing the field yields `Number("") === 0`, which fails `min(0.5)`. There are no character counters or client-side limits on hook, caption or hashtags.

**What the owner experiences.** The owner clears a scene's duration box to retype it, taps Save, and gets a red toast saying "Invalid input". It does not say which field, which scene, or what a valid value is. She has no way to find the problem and no way to save her work. The same dead end greets anyone who pastes a long caption or adds a 31st hashtag.

**Fix.** Surface the zod `details` field paths in the toast or, better, inline on the offending input. Guard the duration input client-side (clamp to 0.5-60 on blur, never store 0) and disable Save with an inline message when a field is out of range. Add live counters to Hook and Caption against the 400/4000 limits.

### P1 — Two overlapping status vocabularies are shown side by side as raw uppercase enums, and "Draft" means two different things

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:220`

**What the code does.** The page header stacks `<StatusBadge status={item.status} />` (DRAFT | NEEDS_APPROVAL | APPROVED | SCHEDULED | PUBLISHING | PUBLISHED | FAILED) next to `v{v.version} · {v.stage}` (DRAFT | PREVIEW | FINAL) at 220-227. `v.stage` is interpolated raw, unlike item status which goes through `labelize` (`components/app/status-badge.tsx:20`), so it renders as bare `PREVIEW`. The Versions tab repeats the raw stage (656-658). The only explanation of the stage machine anywhere is a passing side-rail line, "Showing cheap preview frames. Final render produces a 1080×1920 MP4" (842-845), and a storyboard subtitle, "Preview frames are low-res; final render uses 1080×1920" (482-484). DRAFT appears in both enums meaning unrelated things.

**What the owner experiences.** The owner sees `NEEDS APPROVAL` and `v3 · PREVIEW` together and cannot tell what she is looking at or what the difference is between the two. Is the reel done? Is "PREVIEW" something she has to fix? The distinction that actually matters to her — "these are rough sketch frames, the real video hasn't been made yet, making it costs money" — is never stated in those terms.

**Fix.** Collapse to one owner-facing state line: "Rough draft — the real video hasn't been made yet" / "Video ready — not posted" / "Scheduled for Tue 7pm" / "Posted". Run `v.stage` through `labelize` at minimum, and put a one-sentence explainer directly above the render button: "What you see now is a rough sketch. Making the real video costs N credits and takes about 2 minutes."

### P1 — The owner's priority edits are half-missing — no offer, no way to pick or upload the photos, no music/voice, no logo control — while scene-level timeline editing gets a top-level tab

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:371`

**What the code does.** The Edit tab offers exactly Hook, Caption, CTA, Hashtags, Template, Format (311-424). Language is only reachable by opening the Localize dialog (1060-1084), which creates a whole new version. There is no offer field, no asset picker, no music selection, no voice selection and no logo control anywhere in the editor. An upload endpoint exists (`apps/web/src/app/api/brands/[brandId]/assets/route.ts:8`) but is wired only into the Integrations page (`integrations/actions.tsx:240`). The photos that actually appear in her reel are chosen by `item.brand.assets.filter(x => x.kind === "IMAGE").slice(0, scenes.length)` with no `orderBy` and then assigned round-robin as `backgrounds[i % ...]` (`packages/core/src/content/generation.ts:383-387`). Meanwhile "Script & storyboard" is tab 2 of 4, with per-scene duration steppers and a "Visual direction" free-text field (549-562) that has no effect on the background image when brand assets exist.

**What the owner experiences.** A salon owner's real edits are "use my photo of the keratin treatment, not that one", "put my logo on it", "the offer is ₹1,499 not ₹1,999", "use the Hindi version". None of those are possible here. What is prominently possible is adjusting scene durations to the half-second and writing visual direction notes that quietly do nothing — which is exactly the video-editing knowledge she is not supposed to need. She also cannot understand why a random photo from her library ended up in scene 2.

**Fix.** Restructure the Edit tab around the owner's decisions: Hook, Caption, CTA + offer, Language (an inline switcher across existing localized versions, with Localize as the create-new action), and a scene-by-scene photo picker/upload backed by the existing `/assets` endpoint. Demote "Script & storyboard" to an "Advanced" tab or a collapsible section, and either wire "Visual direction" to background selection or drop the field for formats where it is ignored.

### P1 — Published content silently greys out every field with no explanation of why or what to do instead

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:183`

**What the code does.** `const locked = item.status === "PUBLISHED" || item.status === "PUBLISHING";` (183) is threaded into `disabled={!canEdit || locked}` on every input (317, 348, 377, 385, 393, 406, 511, 526, 539, 552) and hides the save/regenerate row entirely (425). Nothing renders a reason. The core layer has the right sentence — "Published content cannot be edited; duplicate it instead" (`packages/core/src/content/service.ts:108`) — but it only surfaces if an API call is made, which the disabled UI prevents. The Duplicate button that is the actual escape hatch is far away in the page header (252-270) and is not connected to the locked state in any visible way.

**What the owner experiences.** The owner opens a published reel to fix a typo in the caption and finds every box dead. Nothing tells her the content is locked because it is live, and nothing points her at Duplicate. She assumes the app is broken or that she has lost permission.

**Fix.** When `locked`, render a banner at the top of the Edit tab: "This reel is already posted, so it can't be changed. Make a copy to edit and post again." with the Duplicate action inline in that banner. Do the same for `!canEdit`: "You have view-only access to this brand."

### P2 — Engineer-facing copy shipped to the owner: "idempotent publication", "cheap preview frames", "Provenance stored on the item", "Mock publishers"

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:694`

**What the code does.** "Each account gets its own idempotent publication with retries and metrics." (694-696); "Showing cheap preview frames. Final render produces a 1080×1920 MP4." (842-845); "Labelled \"AI-assisted content\". Provenance stored on the item." (860-864); "Mock publishers are used until Meta/YouTube credentials are configured." (1024-1026); and raw `attempts {p.attempts}` on each publication row (712).

**What the owner experiences.** None of these sentences mean anything to a salon owner, and two of them (idempotent, provenance) are the kind of jargon that makes a non-technical user feel the software is not for her. "attempts 2" reads like an error even when the post succeeded.

**Fix.** Rewrite as outcomes: "Posted to each connected account separately, with automatic retries if a post fails."; "These are rough sketch frames. The real video will be full quality (1080×1920)."; "This post is marked as AI-assisted, as required." Hide `attempts` unless it is greater than 1, and then say "retried once".

### P2 — "Schedule" and "Publish now" are two different-looking buttons that open the same dialog

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:920`

**What the code does.** `<Button className="w-full" onClick={() => setScheduleOpen(true)}><CalendarClock /> Schedule</Button>` (920-927) and `<Button variant="secondary" className="w-full" onClick={() => setScheduleOpen(true)}><Send /> Publish now</Button>` (928-935) have identical handlers. Both open the "Schedule or publish" dialog, whose date field is pre-filled to one hour from now (1125-1128) and which then offers a *second* pair of Schedule / Publish now buttons (1161-1179).

**What the owner experiences.** The owner taps "Publish now" expecting it to post, and gets a date-picker dialog defaulted to an hour from now with two more buttons. She has to make the same decision twice, and the pre-filled future time invites her to schedule when she meant to post immediately.

**Fix.** Make "Publish now" post directly after a single confirm listing the accounts, and keep the dialog for "Schedule" only. Or keep one button, "Post this reel", opening one dialog whose default is Now with "schedule for later" as a secondary choice.

### P2 — The datetime picker is read in the browser's timezone but labelled with the brand's

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:1165`

**What the code does.** The field is labelled `Date & time ({timezone})` where `timezone` is the brand timezone from `ctx.brand.timezone` (`page.tsx:29`), but the default is computed from the *browser* offset — `new Date(d.getTime() - d.getTimezoneOffset() * 60000)` (1126-1128) — and confirm sends `new Date(when).toISOString()` (1165), which parses the `datetime-local` string in the browser's zone. Elsewhere the app renders times correctly in the brand zone via `TZDate` (`apps/web/src/lib/format.ts:11`).

**What the owner experiences.** For a Mumbai owner on an IST device the two coincide, so this is latent. But an operator scheduling on her behalf from another timezone, or an owner travelling, will pick "Saturday 7:00 PM" and have the reel go out at a completely different Mumbai hour — and the label will still claim Asia/Kolkata. Posting time is one of the few levers that actually moves reach.

**Fix.** Convert the picked wall-clock value from the brand timezone to UTC before sending (the app already depends on `@date-fns/tz`), and seed the default the same way, so the label and the behaviour agree.

### P2 — The 1269-line component is a maintainability problem, but not a bundle-size one — fix it for the right reason

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:135`

**What the code does.** `ContentEditor` runs 135-1111 and holds all four tab bodies, three dialogs and every mutation handler in one function with six `useState` hooks. It contains verbatim duplicated JSX: the Duplicate button is written twice, at 233-251 and 252-270, differing only by `!locked` vs `locked` in the guard — the two branches are otherwise character-identical. On the performance question specifically, the built client chunk is 33 KB raw / 9.5 KB gzipped (`apps/web/.next/static/chunks/app/app/b/[brandId]/studio/[contentId]/page-79b53393831d4494.js`), and Radix `TabsContent` unmounts inactive panels, so the bundle is not currently a user-visible problem.

**What the owner experiences.** Not felt directly by the owner, but it is why the state-sync bug at line 154 spans the whole file and why the two Duplicate branches drifted into existence — bugs of exactly the class of the P0s above are hard to see in a function this long. Claiming a bundle problem here would be wrong; the chunk is small.

**Fix.** Split by tab into `EditTab`, `StoryboardTab`, `VersionsTab`, `PublishingTab` and `NextStepCard`, and lift the mutation helpers (`run`, `post`, `runJob`) into a small `useContentActions(brandId, contentId)` hook so version-invalidation logic lives in one place. Collapse the two Duplicate blocks at 233-270 into one — the guard is `canEdit` alone.

### P2 — Studio list cards say what a reel is but never what to do with it or what it earned

`apps/web/src/app/app/b/[brandId]/studio/page.tsx:82`

**What the code does.** Each card renders a status badge, a format badge, a language badge, the hook, and a footer of either "Scheduled …" or "Updated 3 days ago" plus platform names (82-99). `listContent` already loads `currentVersion.stage`, `finalAssetIds` and `publications` (`packages/core/src/content/service.ts:64-78`), none of which is used to say what the item needs. Nothing shows leads, clicks or revenue even though the product's premise is attribution.

**What the owner experiences.** The owner opens Studio and sees a grid of cards with badges reading NEEDS APPROVAL, DRAFT, SCHEDULED. She has to open each one to find out which one is waiting on her. And for the published ones, the screen that lists all her content is silent about the only thing she cares about — whether any of it brought customers.

**Fix.** Put the pending action on the card as a verb — "Needs your approval", "Ready to post", "Waiting for Tue 7pm" — and sort those to the top. For published items, replace "Updated 4 days ago" with the outcome already tracked via the tracking links: "3 WhatsApp clicks · 1 lead".

---

## Signup and onboarding

`P0 3 · P1 9 · P2 6`

Signup is a three-field email/password form; onboarding is a two-card wizard (organization, then one big brand form) that ends by firing two blocking background jobs and dumping the owner into "Blitz mode". It is closer to one generic form with a decorative stepper than to a guided flow: the third step it advertises never activates, nothing is persisted so there is no save-and-resume, and the vertical registry's own `onboardingFields` (booking WhatsApp number, service menu, locality — all marked required, all marked "attribution depends on it") are dead config that no screen renders. The per-vertical setup editors downstream (salon and generic offerings) are genuinely good — readiness checklists, starter menus, real examples, correct vertical vocabulary — but onboarding never routes the owner to them and never adopts their language, so a Mumbai salon owner finishes onboarding with a Brand Brain the model invented from nothing and no way for a single rupee to be attributed. Add a forgotten password and the owner is locked out for good.

### P0 — No password reset exists anywhere — a forgotten password locks the owner out permanently

`apps/web/src/app/(auth)/login/login-form.tsx:51`

**What the code does.** The login form renders only email, password and a submit button (lines 51-82); there is no "Forgot password?" link. A search across the whole repo for forgot/reset/password-reset routes or helpers returns nothing: `find apps/web/src/app -ipath "*forgot*" -o -ipath "*reset*"` is empty, and packages/core/src/auth.ts exposes only `signupWithPassword` (line 18) and `authenticateWithPassword` (line 29). There is no email verification and no transactional email path at all.

**What the owner experiences.** The pilot owner signs up on her laptop, comes back three weeks later on her phone, mistypes the password, and gets "Invalid email or password" forever. She cannot re-signup either — signupWithPassword throws ConflictError "An account with this email already exists" (auth.ts:21). Her salon's entire brand brain, service menu, leads and attributed revenue are unreachable, and the only recovery is a database edit by an engineer.

**Fix.** Ship a minimal reset before the pilot: a `/forgot` route that mints a single-use, expiring token, an email send (or, if email is out of scope for the pilot, an owner-initiated WhatsApp/OTP reset since every pilot user already has a verified mobile), and a `/reset/[token]` page. At minimum add a "Forgot password?" link on login-form.tsx that routes to a support contact, so the dead end is visible rather than silent.

### P0 — Typing a bare domain in the Website field kills brand creation with an undiagnosable "Invalid input" toast

`apps/web/src/app/onboarding/wizard.tsx:68`

**What the code does.** The wizard posts `website: brand.website || undefined` (line 68) to /api/brands, which validates against `website: z.url().optional().or(z.literal(""))` (packages/shared/src/schemas.ts:38). I verified against the installed zod 4.5.4: `z.url().safeParse('auralounge.in')` → false, `'www.auralounge.in'` → false, only `'https://auralounge.in'` passes. On failure apps/web/src/lib/api.ts:42-54 returns `message: "Invalid input"` with the field detail buried in `details`, and wizard.tsx:96 renders exactly that message: `toast.error(e instanceof Error ? e.message : "Something went wrong")`. No field is highlighted, and the toast does not name the website field.

**What the owner experiences.** The salon owner types her domain the way she says it aloud — "auralounge.in" — presses "Build my Brand Brain", waits, and gets a red toast reading "Invalid input". Nothing on the screen is marked red. She has no way to learn that one optional field is the problem, and the most likely recovery is to abandon signup. This is the single most common way an Indian SMB writes a URL.

**Fix.** Normalise before sending: in wizard.tsx `createBrandAndTeach`, prepend `https://` when the value has no scheme, and validate inline on blur with a friendly message. Independently, map the 422 in fetcher.ts/api.ts so `details` (the zod issue path) is turned into a per-field error the wizard can render next to the offending input instead of a bare "Invalid input".

### P0 — When website/Instagram/description are skipped, the Brand Brain is invented by the LLM and then announced as "ready"

`apps/web/src/app/onboarding/wizard.tsx:273`

**What the code does.** The submit button is enabled on `brand.name.trim().length >= 2` alone (line 273) — website, Instagram and description are all optional. The wizard then builds `sources` from only the fields that were filled (lines 74-78), so an empty array is legal (the API schema permits it: apps/web/src/app/api/brands/[brandId]/brain/extract/route.ts:7-23). packages/core/src/brand-brain.ts:275 then prompts the model with `Material:\n${pageText || "(no material — infer sensible defaults for this industry)"}` and writes the result — `products`, `priceRange`, `usps`, `targetAudiences`, `personas`, `brandVoice` — straight into BrandBrain (lines 300-341). The wizard finishes with `toast.success("Your Brand Brain is ready")` (line 92) and pushes to /opportunities (line 93). Nothing marks these values as guessed.

**What the owner experiences.** A salon owner who just types "Aura Lounge" and taps the button is told her Brand Brain is ready. It now contains services she does not offer at prices she does not charge, and those invented product names feed trend scoring keywords (packages/core/src/trends/service.ts:304-310) and every generated Reel. She will publish a Reel advertising a ₹6,000 treatment she has never performed and will not understand why the leads are wrong. It also contradicts the project's own provenance/honesty stance.

**Fix.** Either make at least one real source mandatory (website, Instagram handle, or a two-sentence description) before the button enables, or — if the model must fill gaps — persist a provenance flag per field and render an explicit "We guessed these — confirm before your first post" review step, and change the toast from "Your Brand Brain is ready" to "Draft ready — 6 things need your confirmation".

### P1 — Onboarding never collects the booking WhatsApp number, so the owner reaches content generation with attribution structurally impossible

`apps/web/src/app/onboarding/wizard.tsx:93`

**What the code does.** The vertical registry declares exactly what onboarding must ask: packages/shared/src/verticals/packs.ts:83-102 lists `bookingWhatsapp` (required, hint "Every tracked CTA lands here. Attribution depends on it."), `offerings` (required, "At least 3 services") and `location` (required). `onboardingFields` is dead configuration — grepping the entire repo finds it only in packs.ts and types.ts:224, never in any .tsx. The wizard asks for none of them and ends with `router.push(`/app/b/${b.id}/opportunities`)` (line 93), i.e. Blitz mode, not setup. getSalonReadiness (packages/core/src/salon-profile.ts:137-144) flags the same missing number as required.

**What the owner experiences.** The owner is dropped into a swipe-to-approve content queue before the one field that makes revenue attribution possible has been asked for. She approves ideas, generates Reels, posts them — and the product's entire promise ("which content actually generated customers and revenue") silently cannot fire, with no screen telling her why.

**Fix.** Render `verticalRegistry.get(vertical).onboardingFields` as the wizard's third step (the registry already gives the label, hint, type and placeholder for each), making the required ones blocking; or, at minimum, change the final redirect to the vertical's setup page (`/setup`, which redirects salons to `/salon`) so the readiness checklist is the first thing she sees.

### P1 — The progress stepper advertises a third step that never activates, while a job runs for up to 6 minutes with no ETA or cancel

`apps/web/src/app/onboarding/wizard.tsx:105`

**What the code does.** The stepper renders three labels — `["Organization", "Your brand", "Brand Brain"]` (line 105) — but `setStep` is only ever called with 2 (line 50) and initialised to 1 or 2 (line 23). Step 3 is never reachable. Meanwhile `createBrandAndTeach` awaits two `waitForJob` calls (lines 83 and 91), each defaulting to `timeoutMs ?? 180_000` (apps/web/src/lib/fetcher.ts:59) — up to six minutes of blocking. The only feedback is a single line of text (lines 265-269) with no percentage, no elapsed time, no expected duration and no cancel.

**What the owner experiences.** On a phone on 4G, the owner stares at a stepper frozen on step 2 while an unquantified spinner runs for minutes. There is nothing telling her it is normal, how long it takes, or that it is safe to leave. The most likely behaviour is closing the tab, which loses the session's context entirely (see the resume finding).

**Fix.** Advance to step 3 when the brand POST returns and render the Brand Brain build as an actual step with a checklist that ticks off ("Read your website ✓", "Scored 128 Indian trends…"), a plain-language expectation ("about 2 minutes"), and a "Leave this running — we'll WhatsApp you when it's done" escape that navigates to the brand dashboard.

### P1 — No save-and-resume: all wizard state is in-memory, and the Brand.onboardingStep column that exists is never read

`apps/web/src/app/onboarding/wizard.tsx:29`

**What the code does.** The entire brand form lives in `useState` (lines 23-40) with no localStorage, no draft POST and no server persistence until the final submit. The database already has the field for resuming — `onboardingStep Int @default(0)` (packages/db/prisma/schema.prisma:224) — and packages/core/src/brand-brain.ts:345 writes `onboardingStep: Math.max(brand.onboardingStep, 2)`, but grepping the whole repo shows nothing reads it outside the demo seed. /onboarding itself only checks `if (brands.length > 0) redirect(...)` (apps/web/src/app/onboarding/page.tsx:10).

**What the owner experiences.** A phone-first owner is interrupted constantly — a customer walks in, a call comes, iOS discards the backgrounded tab. Every one of those loses the brand name, the description she carefully typed, the Instagram handle and the city, with no warning that the work was unsaved. She has to start over, and second attempts are where people quit.

**Fix.** Persist the step-2 draft on change (localStorage keyed to the user is enough for the pilot; a draft brand row is better) and rehydrate on mount. Read the existing `Brand.onboardingStep` on /onboarding so a half-finished brand resumes at the right step instead of silently redirecting to the dashboard.

### P1 — Retrying after a mid-flow failure either duplicates the brand or dead-ends on "Free plan allows 1 brand(s)"

`apps/web/src/app/onboarding/wizard.tsx:95`

**What the code does.** `createBrandAndTeach` creates the brand first (line 63), then runs extraction and opportunity generation. Any failure after line 63 — a brain-extraction job failure, or `waitForJob` hitting its 180s timeout (fetcher.ts:59-60) — lands in the catch at lines 95-99, which only shows a toast and re-enables the same button. There is no record that the brand already exists. Pressing the button again re-POSTs /api/brands; packages/core/src/brand-brain.ts:67-70 throws `ForbiddenError("Free plan allows 1 brand(s). Upgrade to add more.")` once the count is reached (FREE maxBrands is 1, packages/shared/src/plans.ts:32).

**What the owner experiences.** The owner's connection drops during the six-minute wait, she taps the button again, and is told her free plan does not allow another brand — for a brand she has not finished creating and cannot see. She now believes the product is asking her to pay before she has used it once. On a paid plan she instead gets two duplicate brands with the same name.

**Fix.** Track the created brand id in state and, on retry, skip the create and resume from extraction. Handle the ForbiddenError specially with a "You already have a brand — continue setting it up" link rather than an upgrade wall, and offer a "Continue anyway" that navigates to the brand on job timeout, since the brand does exist.

### P1 — City is a closed 20-city dropdown pre-set to Mumbai, with no "other" option — most Indian SMBs must claim a city they are not in

`apps/web/src/app/onboarding/wizard.tsx:207`

**What the code does.** The select (lines 207-218) maps `INDIAN_CITIES`, which is a hard-coded list of exactly 20 metros (packages/shared/src/constants.ts:20-40 — Mumbai … Patna). There is no free-text field, no "Other" option and no empty first option; state defaults to `city: "Mumbai"` (line 33). City is load-bearing: it feeds `brandCity` in trend fit scoring (packages/core/src/trends/service.ts:325) and `regionForCity` (packages/core/src/brand-brain.ts:41-44), which returns null for anything not in the list.

**What the owner experiences.** A salon in Thane, Nashik, Ludhiana, Vadodara or Mysuru — the actual market for this product — has to pick a city it is not in, and its local trend relevance and 'near you' framing are computed for the wrong place. An owner who never touches the dropdown is silently filed as Mumbai, so wrong-city data looks identical to correct data.

**Fix.** Make the field a combobox that accepts free text (store the typed city, resolve region best-effort and fall back to a region picker), or at minimum add an "Other — type your city" option plus a locality field. Remove the Mumbai default in favour of an unselected placeholder so an unanswered question is visible as unanswered.

### P1 — The vertical picker lets the owner select "Coming soon" businesses and labels others "Architecture ready", with no explanation of either

`apps/web/src/app/onboarding/wizard.tsx:200`

**What the code does.** Lines 200-204 render `verticalRegistry.selectable()` with `{v.label} · {VERTICAL_STATUS_LABELS[v.status]}`. `selectable()` deliberately includes every status including COMING_SOON (packages/shared/src/verticals/registry.ts:43-49), and no option is disabled. The resulting list is: Salon & beauty · Pilot ready, Restaurant & cafe · Beta, D2C & ecommerce · Architecture ready, SaaS & startups · Architecture ready, Fitness & wellness · Coming soon, Local services · Coming soon, Other business · Coming soon (statuses from packs.ts:14, 129, 293, 398, 490, 578, 637; labels from types.ts:35-40). There is no legend, tooltip or per-status explanation anywhere on the screen, and each pack's own `description` field (e.g. packs.ts:12-13) is never shown.

**What the owner experiences.** A gym owner picks "Fitness & wellness · Coming soon", completes onboarding, and gets a working-looking product built on a vertical the team has not validated — the label implies it is not available, yet it plainly is. "Architecture ready" is engineering vocabulary that means nothing to a business owner and, read plainly, sounds more finished than "Beta". The honest signal the registry encodes is destroyed at the point of display.

**Fix.** Render the picker as cards, not a select: show `v.description`, and translate status into consequence — "Salon & beauty — fully supported in the pilot", "Restaurant & cafe — early access, some features are still rough", and for COMING_SOON either disable the option with "Not available yet — join the waitlist" or gate it behind an explicit "I understand this vertical is untested" acknowledgement. Never show the raw string "Architecture ready" to a customer.

### P1 — Choosing "Local services" silently files the business under the industry "Education & Coaching"

`apps/web/src/app/onboarding/wizard.tsx:196`

**What the code does.** On vertical change the wizard sets `industry: v.industryKeys[0] ?? "other"` (line 196). LOCAL_SERVICE's list is `industryKeys: ["education", "realestate", "other"]` (packages/shared/src/verticals/packs.ts:612), so the first entry is "education". `Brand.industry` is not cosmetic: it is the `brandIndustry` input to trend fit scoring (packages/core/src/trends/service.ts:320) and it is what the brands list renders — `{labelize(b.industry)}` (apps/web/src/app/app/brands/page.tsx:53), which prints "Education".

**What the owner experiences.** An electrician or packers-and-movers business that picks "Local services" sees its own card in the app labelled "Education", and gets trends scored for coaching institutes. The owner has no idea why the recommendations are about exam season, and no field anywhere lets her correct it.

**Fix.** Either reorder LOCAL_SERVICE's industryKeys so the representative key is first, or add a dedicated "local_service" entry to INDUSTRIES (packages/shared/src/constants.ts:5-18) and map to it. Longer term, stop deriving the display industry from the legacy key at all and render `verticalRegistry.get(b.vertical).label` on the brands card.

### P1 — The non-salon setup page tells the owner a tracked destination is missing but provides no field to set one

`apps/web/src/app/app/b/[brandId]/setup/offerings-editor.tsx:111`

**What the code does.** Lines 111-122 render `readiness.missing` as a bullet list under "Not ready to publish yet". One of those bullets is `A tracked destination (whatsapp or website)` (packages/core/src/business-profile.ts:136-139). But the editor only edits offerings — there is no destination input anywhere in the file. Destinations are resolved from `brain.verticalFields` (`bookingWhatsapp`, `storeUrl`, `orderUrl`, `reservationUrl`) or `brain.website`/`brain.whatsappLink` (business-profile.ts:56-68), and grepping the repo shows `verticalFields` is written only by packages/core/src/salon-profile.ts:67 and by tests/scripts — no non-salon UI writes it. The one place a restaurant owner can set a website or WhatsApp link is apps/web/src/app/app/b/[brandId]/brain/editor.tsx:161-167, which this page does not link to.

**What the owner experiences.** A cafe owner reads a red-flagged list of what is blocking her first post, sees an item she cannot act on, and has no link, hint or breadcrumb pointing at the Brand Brain page where the field actually lives. She is told she is not ready and given no way to become ready.

**Fix.** Render the vertical's `attributionDestinations`-relevant `onboardingFields` (bookingWhatsapp / storeUrl / orderUrl / reservationUrl) directly in OfferingsEditor and PATCH them into `verticalFields`, exactly as the salon editor does. Until then, make each `readiness.missing` bullet a link to the screen that fixes it.

### P1 — "Add brand" is always offered, and the plan limit only fires after the owner has filled the whole form

`apps/web/src/app/app/brands/page.tsx:22`

**What the code does.** The page header always renders an enabled `Add brand` button (lines 22-27) with no reference to the org's plan, even though the layout already knows it (apps/web/src/app/app/layout.tsx:19 passes `plan` into the shell). /app/brands/new re-uses the full OnboardingWizard (apps/web/src/app/app/brands/new/page.tsx:14). The limit is enforced only server-side at the end: packages/core/src/brand-brain.ts:67-70 throws `"Free plan allows 1 brand(s). Upgrade to add more."` (plans.ts:32).

**What the owner experiences.** A free-plan owner clicks a button the product offered her, fills in a brand name, city, website, Instagram handle and a paragraph of description, taps "Build my Brand Brain", and is rejected by a toast. Everything she typed is discarded (nothing is persisted), and her first experience of pricing is a failure message rather than an offer.

**Fix.** Disable or replace the button when `brands.length >= PLANS[plan].maxBrands`, with copy that states the limit and links to billing before any typing happens. If the wizard is still reachable, check the limit on mount and show the upgrade path at the top of the form, not after submission.

### P2 — Step 1 asks a solo salon owner to name and classify an "organization" before that concept means anything

`apps/web/src/app/onboarding/wizard.tsx:125`

**What the code does.** The first card is titled "Set up your organization" with the subtitle "Agencies manage many client brands; a single business manages its own" (lines 125-128), an org-name input placeholdered "Bharat Growth Collective" (line 136) pre-filled with `${userName.split(" ")[0]}'s team` (lines 25-27), and a BRAND/AGENCY toggle (lines 140-156). packages/core/src/auth.ts:58-70 already exposes `ensureOrganizationForUser`, an idempotent helper that creates this silently.

**What the owner experiences.** The pilot user runs one salon. She is asked to name a company-above-her-company and to choose between two options she has no basis to evaluate, before she has seen a single trend or idea. The default "Priya's team" describes a team of one, and the agency placeholder tells her this product was designed for someone else. It is the first screen after signup and it is pure overhead.

**Fix.** Default the organization silently for the BRAND path (name it after the first brand, via `ensureOrganizationForUser`) and start the owner on "Tell us about your business". Surface the agency choice as a single small link — "I manage brands for clients" — that opens the org step only for the people who need it, and expose renaming later in Settings.

### P2 — Onboarding never uses the vertical's own vocabulary or examples, even though the registry supplies both and /setup already uses them

`apps/web/src/app/onboarding/wizard.tsx:253`

**What the code does.** Step 2's copy is fixed for every vertical: "Add your first brand" / "We'll build a Brand Brain from your website, Instagram and description" (lines 173-177), and the one substantive field is "Describe the business" with the generic placeholder "What you sell, who buys it, what makes you different, price range…" (lines 253-262). The registry carries per-vertical `offeringLabel` (Service / Menu item / Product / Plan, packs.ts:15 and equivalents), `description` (packs.ts:12-13) and `exampleOfferings` (packs.ts:111-116), and the downstream generic editor does use them — `labels.offerings`, `Add {single}` and a working "Examples" seeder (apps/web/src/app/app/b/[brandId]/setup/offerings-editor.tsx:67-79, 127-141). None of that reaches onboarding.

**What the owner experiences.** A restaurant owner is asked to "describe the business" with a placeholder about what she sells, rather than "Which dishes are you known for, and what do they cost?". The description is the single input that determines the quality of the Brand Brain, and the prompt gives her no vertical-specific model of a good answer — so she writes two vague words and the extraction has nothing to work with.

**Fix.** Once a vertical is chosen, swap the step-2 heading, the description placeholder and the helper text to that vertical's vocabulary and a real worked example (e.g. for RESTAURANT: "Butter chicken ₹380, biryani ₹320 — a 20-seat family place in Bandra open since 2011"). All of it is already in the pack; it is a label lookup, not new content.

### P2 — /app/brands/new always says "Add your first brand" and shows a completed step the user never performed

`apps/web/src/app/onboarding/wizard.tsx:173`

**What the code does.** apps/web/src/app/app/brands/new/page.tsx:14 mounts the same OnboardingWizard with `existingOrg` set, so `step` initialises to 2 (wizard.tsx:23). The heading is hard-coded "Add your first brand" (line 173) regardless of how many brands exist, and the stepper still renders "Organization" with a green tick (lines 105-120) for a step the user did not just complete.

**What the owner experiences.** An agency adding its fourth client brand is told it is adding its first, and a three-step progress bar appears for what is really a single form. It reads as a bug and undermines confidence in the rest of the numbers the product shows.

**Fix.** Pass a `mode: "onboarding" | "add-brand"` prop: use "Add a brand" as the heading and hide the stepper entirely when the org already exists.

### P2 — Every input on signup, login and onboarding is 14px in a 36px box — iOS Safari zooms on focus and the targets are under 44px

`apps/web/src/components/ui/input.tsx:9`

**What the code does.** Input (line 9), Textarea (line 25) and Select (line 38) all use `text-sm` (14px) with `h-9` (36px). Mobile Safari auto-zooms the viewport whenever a focused input's font-size is below 16px. These three components are the entirety of signup-form.tsx, login-form.tsx and the onboarding wizard's fields. The wizard also omits mobile input hints: the website field is a plain `type="text"` (wizard.tsx:223-228) and the Instagram handle field has no `autoCapitalize`/`autoCorrect` off (wizard.tsx:234-239).

**What the owner experiences.** On the phone the pilot owner actually uses, every tap into a field jerks the page to a zoomed state she then has to pinch back out of, across five consecutive fields — on the first three screens of the product. The Instagram field also autocapitalises her handle to "@Aurabotanicals".

**Fix.** Set the base input font-size to 16px on small screens (`text-base sm:text-sm`) and raise the control height to `h-11` on mobile. In wizard.tsx add `type="url" inputMode="url"` to the website field and `autoCapitalize="none" autoCorrect="off" spellCheck={false}` to the Instagram handle.

### P2 — Signup asks for a "Work email" and offers no Google option, though Google sign-in is wired up and shown on login

`apps/web/src/app/(auth)/signup/signup-form.tsx:16`

**What the code does.** The signup field is labelled "Work email" with placeholder "priya@brand.in" (lines 16-25). Google is fully implemented — `googleEnabled` (apps/web/src/lib/auth.ts:56) and `googleLoginAction` (apps/web/src/app/(auth)/actions.ts:88-90) — and /login passes and renders it (login/page.tsx:25, login-form.tsx:37-43), but /signup never reads `googleEnabled` and SignupForm has no OAuth button. Signup also has no show-password toggle, and its server-side validation surfaces raw zod text: actions.ts:56 returns `parsed.error.issues[0]?.message`, which for a short password is literally "Too small: expected string to have >=8 characters".

**What the owner experiences.** A Mumbai salon owner does not have a work email; she has a Gmail, and "Work email" makes her hesitate about whether she qualifies. On a phone, typing a new password blind is where signups are abandoned — and the fastest path (Continue with Google) is visible only to people who already have an account.

**Fix.** Relabel to "Email" with placeholder "priya@gmail.com", pass `google={googleEnabled}` into SignupForm and render the same Google button above the email form, and add a show/hide toggle on the password field. Replace the zod passthrough in actions.ts:56 with human copy ("Password must be at least 8 characters").

### P2 — The setup nav item is scissors-iconed for every vertical, is named "Local setup"/"Other setup", and never highlights for the pilot vertical

`apps/web/src/components/app/shell.tsx:65`

**What the code does.** BRAND_NAV pins `icon: Scissors` on the setup entry for every brand (line 65). Its label comes from `verticalLabels(...).setupLabel`, which is `${v.label.split(" ")[0]} setup` (apps/web/src/lib/vertical.ts:41) — producing "Local setup", "Other setup", "D2C setup". And the active check is `pathname.startsWith(href)` against `/setup` (shell.tsx:126-127), while a SALON brand is redirected from /setup to /salon (apps/web/src/app/app/b/[brandId]/setup/page.tsx:22) — so for the pilot vertical the nav item is never highlighted on the page it leads to.

**What the owner experiences.** The salon owner clicks "Salon setup", lands on the salon setup page, and the sidebar shows nothing selected — a small but constant signal that she does not know where she is. A restaurant owner sees a pair of scissors next to "Restaurant setup".

**Fix.** Give each vertical pack an icon key (or map key → lucide icon in vertical.ts) instead of hard-coding Scissors; use the pack's own noun for the label ("Your services" / "Your menu" / "Your products") rather than splitting the label string; and match the salon route in the active check, or drop the /salon redirect and mount the salon editor under /setup.

---

## Export / assisted publishing

`P0 3 · P1 6 · P2 2`

The export panel genuinely is one card with everything on it: download reel, copy caption+link, copy tracking link, cover download, the pasteable caption, the best-posting-time hint, numbered instructions, and a mark-published dialog. Copy feedback is done properly (an inline Check icon for 2s plus a toast, export-panel.tsx:73-82), and the core service is thoughtful — it force-creates a tracking link before anything leaves the app and refuses to export a brand that cannot be attributed. But three things break the pilot in production rather than in dev: the Download Reel link is a plain `<a download>` on a URL that becomes cross-origin (and unauthenticated) the moment S3/R2 is switched on, which the docs say is mandatory before real salons; tapping "Mark exported" after publishing silently downgrades the publication row and drops it out of analytics sync; and the published time the spec asks for is never collected, so every export-first post is stamped with the moment the owner tapped Confirm — which is exactly the number that feeds the "Best time so far" advice the same panel prints back at them. On top of that the framing still reads as an apology ("Post it yourself", "Instagram API publishing needs Meta approval", "Mark exported") while a greyed-out "Publish now" sits directly underneath a heading literally called "Next step".

### P0 — Download Reel breaks the moment S3/R2 storage is enabled — the exact config the pilot requires

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:131`

**What the code does.** export-panel.tsx:131-135 renders `<Button asChild><a href={video.url} download><Download /> Download Reel</a></Button>`. `video.url` comes from `buildExportPackage`, which uses `mediaUrl(a)` (packages/core/src/export-publishing.ts:96 and :170) → `getStorage().publicUrl(key)` (packages/core/src/media-url.ts:29). For the S3 driver that is `https://<bucket>.s3.<region>.amazonaws.com/<key>` with no signature (packages/integrations/src/storage/index.ts:189-191), and apps/web/src/app/media/[...key]/route.ts:30 states "With S3/R2 storage the canonical URL points at the bucket and this route is unused." docs/FOUNDER_ACTIONS_REQUIRED.md:80 and docs/LIVE_PROVIDER_ACTIVATION.md:124 both require `STORAGE_DRIVER=s3` before onboarding real salons. The HTML `download` attribute is honoured only for same-origin URLs, so cross-origin it is ignored and the browser navigates to a `video/mp4` — it plays in a tab instead of saving. If the bucket is private (which media-url.ts:22-26 says customer media is), the link 403s outright. `mediaSignedUrl` exists for precisely this case (media-url.ts:32-40: "Needed when something outside the app must fetch the bytes … or a share link") and is not used here. The e2e (e2e/tests/pilot-activation.spec.ts:44) only asserts the button is visible, and runs on local storage, so this never fails CI.

**What the owner experiences.** The salon owner taps the single most important button on the pilot's most important screen and gets a video playing in a browser tab, or a permission error — not a file in her phone. There is no Reel to upload, so the whole assisted-publishing path stops dead on day one of the live pilot, in a way that works perfectly on the founder's laptop.

**Fix.** In `buildExportPackage`, resolve download URLs with `mediaSignedUrl(asset)` instead of `mediaUrl(asset)` for the `media[]` and `coverImageUrl` fields (keep `mediaUrl` for the in-app <video> preview), and make the signed URL force a save: pass `ResponseContentDisposition: 'attachment; filename="<brand>-<title>.mp4"'` to the S3 `GetObjectCommand` in storage/index.ts:194-199, and add a `?download=1` branch to apps/web/src/app/media/[...key]/route.ts:61 that sets `content-disposition: attachment; filename=...`. That also gives the owner a recognisable filename instead of a storage key.

### P0 — "Mark exported" tapped after publishing downgrades the publication and drops it out of analytics sync

`packages/core/src/export-publishing.ts:212`

**What the code does.** `markExported` builds `key = \`export:${contentItemId}:${item.currentVersionId}:${platform}\`` (export-publishing.ts:212) and upserts with `update: { status: "EXPORTED", exportedAt: new Date() }` (:214). `markManuallyPublished` builds the identical key (:287) and sets `status: "PUBLISHED"`. The panel keeps both buttons live and adjacent forever — "Mark exported" at export-panel.tsx:186-194 is never disabled or hidden once `alreadyPublished` is true (only the neighbouring button's label changes, :200). So one tap on "Mark exported" after publishing flips the row back to EXPORTED while `contentItem.status` stays PUBLISHED. packages/jobs/src/handlers.ts:123-125 selects `where: { status: "PUBLISHED" }` for ANALYTICS_SYNC, so that publication silently stops being synced. The guard pattern exists elsewhere in the codebase — packages/core/src/content/publishing.ts:28 does `if (pub.status === "PUBLISHED" || pub.status === "CANCELLED") return pub;` — but is absent here.

**What the owner experiences.** The owner sees two similar buttons and no explanation of either; tapping the wrong one after she has already posted quietly stops leads/revenue metrics refreshing for that Reel. Nothing in the UI changes, so she has no way to know or undo it, and the post that actually made her money starts looking dead in the dashboard.

**Fix.** Add a status guard at the top of `markExported`: if an existing publication for this idempotency key is already `PUBLISHED`, return it unchanged (mirroring content/publishing.ts:28). Independently, hide "Mark exported" in the panel once `alreadyPublished` is true, and replace it with a static confirmation line ("Downloaded — post it, then confirm below") since firing an API call for "I downloaded this" earns nothing the owner can see.

### P0 — Published time is never collected, so every export post is timestamped when the owner tapped Confirm — and that number is fed back as posting advice

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:89`

**What the code does.** The dialog collects only platform and post URL (export-panel.tsx:58 `useState({ platform: "INSTAGRAM", postUrl: "" })`, :213-233) and posts `{ action, platform: form.platform, postUrl: form.postUrl || undefined }` (:89). The API route already accepts `publishedAt: z.iso.datetime().optional()` (export/route.ts:15,:29), core already honours it and already validates it (`const publishedAt = input.publishedAt ?? new Date()` and a future-time rejection, export-publishing.ts:283-285), and the itest covers it (pilot-activation.itest.ts:241-245). The UI simply never sends it. That `publishedAt` becomes `publishHourLocal: local.getHours()` in packages/core/src/performance.ts:94, which is the exact field `buildExportPackage` reads back to compute the "Best time so far" line rendered at export-panel.tsx:169-177 (export-publishing.ts:138-162), and which recommendation-service.ts:19 and analytics-service.ts:205 also consume.

**What the owner experiences.** An owner posts at 7am before opening the salon and confirms at 9pm after closing. GrowthOS records 9pm, and after a few posts confidently tells her "Best time so far: 9 PM Asia/Kolkata. Based on 6 published posts for this brand." She reschedules her posting around a number that only measures when she remembered to tap a button. The wrong value is also written permanently into the long-term performance dataset.

**Fix.** Add a time field to the dialog, defaulted to now, with phone-friendly presets rather than a raw datetime picker: "Just now" / "Earlier today" (time input) / "Yesterday". Send it as `publishedAt` ISO in the POST body at export-panel.tsx:89. The server-side future-time validation already exists, so surface its message inline under the field.

### P1 — "Update post link" opens with an empty field and confirming wipes the saved Instagram URL

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:58`

**What the code does.** `form` is initialised once as `{ platform: "INSTAGRAM", postUrl: "" }` (export-panel.tsx:58) and the panel never receives the already-stored post URL as a prop (:43-51 takes only brandId, contentId, alreadyPublished). After publishing, the primary button becomes "Update post link" (:200) and opens the same dialog with a blank input. Confirming sends `postUrl: form.postUrl || undefined` (:89) → route.ts:28 passes `postUrl: undefined` → export-publishing.ts:293 `externalUrl: input.postUrl ?? null` overwrites the stored URL with null. The "View post" link that depends on it (editor.tsx:715-724) then disappears.

**What the owner experiences.** The owner taps the big button expecting to see or fix the link she saved, finds it blank, taps Confirm to get out of the dialog, and silently destroys the only connection between the GrowthOS record and her live Instagram Reel.

**Fix.** Pass the current publication's `externalUrl` and `platform` into ExportPanel from editor.tsx:869-873 and seed `form` with them; also change export-publishing.ts:293 to `externalUrl: input.postUrl ?? existing.externalUrl ?? null` so an omitted field means "unchanged", not "erase".

### P1 — A greyed-out "Publish now" sits under a heading called "Next step", directly below the real path

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:876`

**What the code does.** editor.tsx:868-874 renders the ExportPanel, then :876-877 immediately renders a card headed "Next step" whose default-variant primary buttons are `<CalendarClock /> Schedule` (:920-927) and `<Send /> Publish now` (:928-935), both `disabled={accounts.length === 0}`, followed by "Connect a social account in Integrations first." (:936-939). The schedule dialog those buttons open is described as "Mock publishers are used until Meta/YouTube credentials are configured." (:1023-1025). Meanwhile the panel that actually works is headed "Post it yourself" with a "Export-first" badge (export-panel.tsx:121-122).

**What the owner experiences.** The owner reads top to bottom and concludes the opposite of the truth: the thing labelled "Next step" with the real Publish button is locked, and the thing she is supposed to use is a self-service workaround above it. She goes hunting for Integrations to 'unlock' publishing instead of posting the Reel that is ready right now. "Mock publishers" is engineer-speak that reads as "this product is fake".

**Fix.** While no account is connected, don't render the Schedule/Publish-now block at all — make the export panel itself the "Next step" card (heading "Next step: post this Reel") and demote API publishing to a single line of small text ("Auto-publishing arrives once Instagram approves the connection — you'll be offered it then"). Never show a disabled primary button as the apparent main action, and drop "Mock publishers" from user-facing copy.

### P1 — Panel wording apologises for manual posting and leans on jargon ("Export-first", "Mark exported", "attribution", "Meta approval")

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:121`

**What the code does.** export-panel.tsx:121-127: title "Post it yourself", badge "Export-first", body "Instagram API publishing needs Meta approval. Until then this path works today and keeps full attribution — the tracking link does the work, not the integration." Button "Mark exported" (:194) with toast "Marked as exported" (:93) and "Marked as published — attribution is now live" (:94). Dialog body: "Attribution starts from the tracking link, so this works even without a connected account." (:208-211).

**What the owner experiences.** Every sentence explains an engineering constraint the salon owner did not ask about and cannot act on: what a Meta approval is, what an integration is, what attribution means, what 'exported' means as a state of her Reel. The framing 'until then' tells her she is on the inferior path. She has no idea what "Mark exported" does or whether she must tap it.

**Fix.** Rewrite in outcome language: title "Post this Reel" with badge "Ready to post"; body "Download it, paste the caption, post from your phone. The link in the caption tracks every booking back to this Reel — you'll see them under Leads." Replace "Mark exported" with a non-API checklist state or remove it; replace toast text with "Saved — bookings from this Reel will now show up under Leads." Say "bookings you can trace back", never "attribution".

### P1 — On a phone the export panel sits below the entire tabbed editor — the pilot's main action is the last thing on the page

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:298`

**What the code does.** editor.tsx:298 `<div className="grid gap-6 lg:grid-cols-[1fr_360px]">`. Column one (:299-806) is the whole Tabs block — Edit form, Script & storyboard, Versions, Publishing. Column two (:808 onward) holds the video preview card and then the ExportPanel at :868. Below the `lg` breakpoint the grid is a single column, so the export panel renders after all four tabs' worth of editing UI. The panel itself is fine on mobile (`w-full` stacked buttons, `sm:flex-row` action row at export-panel.tsx:185).

**What the owner experiences.** The owner opens the Reel on her phone to post it and lands on a caption textarea, a hashtags field and a storyboard she has no interest in. She must scroll past the whole editor to find Download Reel. The one screen the pilot depends on is the hardest thing to reach on the device she actually uses.

**Fix.** Order the sidebar column before the tabs on small screens — e.g. give the sidebar `order-first lg:order-none` (or move preview+ExportPanel into a mobile-only slot above the Tabs) so on a phone the sequence is preview → post-this-Reel → editing details.

### P1 — "Export not ready" is a dead end — the most likely error tells the owner to do something with no way to get there

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:105`

**What the code does.** export-panel.tsx:105-112 renders a static amber card, "Export not ready" plus the raw server message, with no button, link or retry. The most likely message is export-publishing.ts:119-123: "Add a tracked destination for this brand (whatsapp or website) before exporting — without it this post cannot be attributed." The other two are "Generate the content before exporting it" (:85) and "Render the final creative before exporting" (:87-88).

**What the owner experiences.** The Reel is rendered and ready, and the owner is told to 'add a tracked destination' — words that appear nowhere she can navigate to. There is no link to brand settings, no field to type her WhatsApp number into, and no retry after she fixes it elsewhere. The pilot stalls on a sentence.

**Fix.** Map the error code to a recovery action: for the missing-destination case show "Add your WhatsApp number so bookings can be traced" with an inline number field (or a link to the brand settings page) and a "Try again" button that refetches the package. Do the same for the render/generate cases by linking to the render button already on the page.

### P1 — Copy hashtags is missing even though the server already returns them

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:21`

**What the code does.** The core package returns `hashtags: version.hashtags` in the export package (packages/core/src/export-publishing.ts:49 and :172), but the client-side `ExportPackage` interface at export-panel.tsx:21-37 omits the field entirely and there is no copy button for it (:137-159 has caption+link, tracking link, cover only). Hashtags only exist inside the merged `captionWithLink` blob (export-publishing.ts:128-135). The only place an owner can see them separately is the Edit tab textarea (editor.tsx:383).

**What the owner experiences.** Standard Instagram practice in India is caption in the post, hashtags in the first comment. With only a merged blob the owner either dumps 8 hashtags into her caption or hand-picks them out of a scrolling <pre>, on a phone, character by character.

**Fix.** Add `hashtags: string[]` to the client interface and a third copy button, "Copy hashtags (for the first comment)", using the same `copy()` helper so it gets the identical Check-icon confirmation. Add a matching instruction line: "Paste the hashtags as the first comment."

### P2 — "Book here:" is hard-coded English and hard-coded to booking, whatever the language or vertical

`packages/core/src/export-publishing.ts:131`

**What the code does.** export-publishing.ts:128-135 builds `captionWithLink` as `[version.caption, hashtags, \`Book here: ${url}\`, disclosure]`. `version.language` can be any of the supported LANGUAGES and the generator is prompted in-language (packages/core/src/content/generation.ts:186 "Language: ${opp.language}"), yet this line is always English. The generated, in-language `version.cta` is returned in the package (:174) but never used in the pasteable caption. The same string ships for a D2C store link or a restaurant reservation URL, whose destinations resolve as "Store" / "Reservations" (packages/core/src/business-profile.ts:60-68).

**What the owner experiences.** A Hindi or Marathi caption ends with an English "Book here:" line the owner cannot edit from this panel, which looks like a machine artefact to her customers; a D2C brand's shop link is labelled as a booking.

**Fix.** Derive the link line from the destination kind and the version language — e.g. a small map keyed on `preferred.kind` × `version.language` (WHATSAPP → "Book here / यहाँ बुक करें", STORE → "Shop here", RESERVATION → "Reserve here") — or reuse `version.cta`, which is already generated in the right language.

### P2 — The posting-time hint prints a raw IANA timezone and overstates the sample it is based on

`packages/core/src/export-publishing.ts:155`

**What the code does.** export-publishing.ts:155-160 produces `label: \`${h} ${best.hour >= 12 ? "PM" : "AM"} ${ctx.brand.timezone}\`` → "7 PM Asia/Kolkata", and `basis: \`Based on ${perf.length} published posts for this brand.\`` — `perf.length` is every record for the brand, while the winning hour only needs `best.n >= 2` (:154). It is rendered verbatim at export-panel.tsx:169-177.

**What the owner experiences.** "Asia/Kolkata" is developer text on a screen aimed at a salon owner, and "Based on 9 published posts" implies nine posts支持 the 7 PM claim when as few as two do. Both quietly cost trust in the one piece of advice this screen gives.

**Fix.** Drop the timezone string (all times on this screen are already brand-local) or render it as "IST"; and report the real support: `Based on ${best.n} of your ${perf.length} posts at this hour.`

---

## Performance / analytics / revenue and content-level ROI

`P0 3 · P1 10 · P2 3`

Analytics today opens with four workflow KPIs (approval rate, approved-to-published, leads/post, a percentage "Content ROI"), then a six-card vanity row, a three-series timeline, four unlabelled bar charts, a top-content table and a hooks list; Revenue is a separate screen with a 90-day attributed/unattributed split and an events log. The honest-claims machinery in packages/analytics/src/claims.ts is real and good, but it is wired into exactly one string on the Revenue page — Analytics presents rupee figures with no attribution model stated at all, and the Revenue page header itself makes a causal claim ("which content actually generated rupees") that the project's own causal-language guardrail fails to catch. The bigger problem is arithmetic: "Content ROI", "Revenue / published post" and the dashboard's literal "attributed" hint are all computed from every revenue event in the window, including walk-in revenue the Revenue screen correctly labels unattributed — so the two screens show different, irreconcilable revenue numbers over different windows. Content-level ROI, the thing the spec asks for, does not exist anywhere: clicking a top post lands on the Studio editor's seven-tile views/likes/comments/shares/saves grid with no leads, bookings, cost or attributed revenue.

### P0 — Analytics hero row is workflow metrics; attributed revenue and bookings are not KPIs at all

`apps/web/src/app/app/b/[brandId]/analytics/page.tsx:50`

**What the code does.** Lines 50-72 render the top KPI row as: "Approval rate" (percent(n.approvalRate), hint `${c.approved}/${c.decided} decided ideas`), "Approved → published", "Leads per post", "Content ROI". Attributed revenue never appears as a KPI on this screen — the only rupee figure is buried in a hint string at line 69 and in the "Cost of content" card at lines 104-123, where "Conversions" (bookings) is the last of five text rows (line 120-123). `dash.counts.qualifiedLeads` is computed in packages/core/src/analytics-service.ts:159 and never rendered on this page. Tracked clicks sit in the second-tier vanity row at lines 78-79 alongside views and watch time.

**What the owner experiences.** The spec's hierarchy is attributed revenue → bookings → qualified leads → tracked clicks → views. The salon owner opens Analytics and the first two numbers are internal workflow ratios about how many AI ideas she clicked approve on — a metric about the product, not her business. She cannot answer "did it make money" on the analytics screen without reading a 12px grey hint. Bookings, the number she actually counts, is a text row inside a card titled "Cost of content".

**Fix.** Reorder to: row 1 = Attributed revenue (with model stated), Bookings/conversions, Qualified leads, Return per ₹1 spent. Row 2 = tracked clicks (link + WhatsApp), then views/watch-time/engagement collapsed behind a "Reach details" disclosure. Move approval rate and approved→published to a small "Pipeline health" card at the bottom, or to an internal/admin view — they are not business outcomes.

### P0 — "Content ROI", "Revenue / published post" and the dashboard's "attributed" hint all include unattributed revenue

`packages/core/src/analytics-service.ts:76`

**What the code does.** Lines 76-79 aggregate `prisma.revenueEvent.aggregate({ where: { brandId, occurredAt: range }, _sum: { amount: true } })` — no `contentItemId` filter at all. That total feeds `computeRoi({ revenue: revenueTotal, ... })` at lines 100-108, producing `contentRoi` and `revenuePerPublished`. It is rendered as "Content ROI" with hint "₹X revenue vs ₹Y generation cost" at analytics/page.tsx:66-71, and on the brand dashboard at apps/web/src/app/app/b/[brandId]/page.tsx:104-110 as "Revenue / published post" with the hint literally reading `${formatInr(c.revenue, { compact: true })} attributed`. Meanwhile revenue/page.tsx:52-65 correctly computes attributed revenue as `rev.total - rev.unattributed`, and analytics-service.ts:234-238 shows exactly which events have no content link.

**What the owner experiences.** A salon that takes ₹4,00,000 from walk-ins and ₹8,000 from Reel-driven bookings will see a Content ROI in the thousands of percent and a hint claiming ₹4.08L is "attributed". Two screens in the same product then show two different revenue figures with no explanation. This is the single most load-bearing number in an 'organic revenue engine' and it is inflated by revenue the system itself knows had zero content touch — a false claim the owner may repeat to her accountant or to other salon owners.

**Fix.** Add `contentItemId: { not: null }` to the revenue aggregate in analytics-service.ts (or return `attributedRevenue` and `unattributedRevenue` separately) and drive `computeRoi`, `revenuePerPublished` and every hint from the attributed figure only. Show unattributed as its own explicitly-labelled card on Analytics, matching revenue/page.tsx:62-65.

### P0 — Per-content ROI does not exist; clicking a top post lands on a seven-tile vanity grid

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:729`

**What the code does.** Every content link from the analytics Top-content table (analytics/page.tsx:182-187) and the revenue by-content table (revenue/page.tsx:105-110) points at `/app/b/${brandId}/studio/${id}`. That route (studio/[contentId]/page.tsx:21-32) renders only ContentEditor, whose sole performance display is lines 729-745: a grid of `views, likes, comments, shares, saves, clicks, whatsapp` — no leads, no bookings, no attributed revenue, no cost, no ROI, no explanation. The data exists: packages/db/prisma/schema.prisma:1170-1177 gives every ContentPerformanceRecord `linkClicks`, `whatsappClicks`, `leads`, `qualifiedLeads`, `conversions`, `revenue`, `generationCredits` and `generationCostUsd`.

**What the owner experiences.** The owner sees a post ranked #1 by leads, taps it hoping to learn what to repeat, and gets a script editor topped with a likes-and-saves scoreboard — the exact vanity hierarchy the product promises to replace. There is nowhere in the product to answer "what did this one Reel cost me and what did it bring back", which is the whole pitch.

**Fix.** Add a per-content results panel (rendered above the editor once a publication has metrics, and linked from both tables) with the spec's row: views → tracked clicks → leads → bookings → attributed revenue → content cost (generationCredits × CREDIT_TO_INR) → return per ₹1, plus a one-sentence plain-language "why this worked" built from the record's hook type, format, language and posting hour versus the brand average — the same construction insights.ts:36-55 already does at brand level.

### P1 — Revenue page header makes a causal claim, and the project's own causal-language guardrail cannot catch it

`apps/web/src/app/app/b/[brandId]/revenue/page.tsx:39`

**What the code does.** PageHeader description reads: "Which content actually generated rupees. Last-touch by default; first-touch shown alongside. Multi-touch (linear) is architected for V1.1." The guardrail at packages/analytics/src/claims.ts:75-83 tests `/\bgenerated\s+₹/i` — it requires a rupee sign immediately after "generated", so "generated rupees" passes clean. claims.test.ts:91,127-128 only ever runs `containsCausalClaim` over machine-generated recommendation and insight text (recommendation.ts / insights.ts output); no test or lint applies it to hardcoded UI copy.

**What the owner experiences.** The spec is explicit that the product must never assert causality. The word "actually" makes it worse than a bare causal verb — it tells the owner these rupees are proven, not attributed. She will make spend decisions, and possibly public claims, on a page whose own subtitle overstates what last-touch attribution can support.

**Fix.** Change to "Revenue associated with your content under last-touch attribution." Broaden CAUSAL_PATTERNS to `/\bgenerated\s+(₹|rs\.?|rupees|revenue|bookings)/i` and `/\bactually\s+(generated|made|earned)/i`, and add a test that scans customer-facing page copy (a simple grep over apps/web/src/app/**/page.tsx string literals) through containsCausalClaim.

### P1 — Analytics shows rupee figures without ever naming the attribution model

`apps/web/src/app/app/b/[brandId]/analytics/page.tsx:153`

**What the code does.** The page header (lines 44-47) says only "Filter by date, platform, language and format. North-star metrics stay on top." "Content ROI" (line 66-71), "Revenue per post" (line 113-115) and the Top-content "Revenue" column (lines 168, 196-198) all print rupees with no model disclosure and no sample-size caveat. `revenueClaim()` from packages/analytics/src/claims.ts:47-57, which exists precisely to attach "attributed under last-touch across N posts" / "indicative only", is imported in exactly one place in the app: revenue/page.tsx:18,55.

**What the owner experiences.** The same rupee number is caveated on one screen and bare on another. On Analytics, with two posts published, the owner sees a hard "Content ROI 240%" with no hint that it rests on two data points and a last-touch assumption — and Analytics is the screen with the filters, so it is the one she will spend time on.

**Fix.** Put a one-line model statement in the Analytics PageHeader ("Revenue shown is attributed under last-touch — credited to the last post a customer touched before buying") and wrap every rupee KPI hint on this page in `revenueClaim(...)` with the real sampleSize/conversions, exactly as revenue/page.tsx:55-59 does.

### P1 — Timeline plots views, leads and rupees on one shared linear axis with no legend

`apps/web/src/components/app/charts.tsx:36`

**What the code does.** TimelineChart (lines 36-72) renders a single `<YAxis>` (lines 54-58) and one Area per series (lines 60-70). There is no `<Legend>` — recharts' Legend is not even imported (lines 2-12), so series names exist only inside the `<Tooltip>` (line 59). analytics/page.tsx:88-95 and b/[brandId]/page.tsx:129-136 both pass views, leads and "Revenue ₹" into it. The three Areas are unstacked with 0.35-opacity fills, so they overlay each other.

**What the owner experiences.** Views run in thousands, leads in single digits. The leads series — the one metric in that chart the owner cares about — is pinned flat against zero and invisible. Rupees and view-counts share a y-axis, so the axis numbers mean nothing. And with no legend, three overlapping coloured blobs are unlabelled on screen; identifying them requires a hover, which on the phone she actually uses is a tap-and-hold on a 220px-tall chart.

**Fix.** Split into two charts (leads + bookings on one, attributed revenue on a second) or give leads/revenue a right-hand `<YAxis yAxisId="right">` and drop views from this chart entirely. Add `<Legend>` in charts.tsx regardless, and make the tooltip format rupee series through formatInr rather than formatNumber.

### P1 — Lead-trend loop never adds its counts — it injects all-zero days into the timeline

`packages/core/src/analytics-service.ts:140`

**What the code does.** Lines 140-144: `for (const l of leadTrend) { const d = l.createdAt.toISOString().slice(0,10); const e = daily.get(d) ?? { date: d, views: 0, leads: 0, revenue: 0, published: 0 }; daily.set(d, e); }` — `l._count` is never read. The groupBy at line 93 is `by: ["createdAt"]` on a DateTime column, so each lead is its own group with its own exact timestamp.

**What the owner experiences.** Every day on which a lead arrived but nothing was published gets appended to the timeline as a day with 0 views, 0 leads and ₹0. So the chart the owner reads as "my leads over time" actively shows zero leads on days leads came in, and drags the whole trend line into sawtooth dips. She concludes her content stopped working on days it was working.

**Fix.** Either add the counts (`e.leads += l._count`, after grouping by date, not raw timestamp — group in SQL with a date_trunc or bucket in JS) or delete the leadTrend query and the loop entirely and label the chart series "leads attributed to posts published that day", which is what the perf-derived numbers at lines 131-139 actually are.

### P1 — "Top content" is not ranked the way its own caption says; rupees are added to a lead count

`packages/core/src/analytics-service.ts:176`

**What the code does.** Line 176 sorts by `b.leads * 1000 + b.revenue - (a.leads * 1000 + a.revenue)`. analytics/page.tsx:156 captions the table "Ranked by leads then revenue". With realistic salon tickets, a post with 0 leads and ₹12,000 attributed scores 12000 and outranks a post with 10 leads and ₹0 (score 10000).

**What the owner experiences.** The caption is a factual claim about the ordering and it is wrong whenever revenue exceeds ₹1,000 — i.e. always. Worse, neither ordering matches the product's stated hierarchy (revenue first). The owner uses this list to decide what to make more of, so a silently wrong sort directly misdirects her content spend.

**Fix.** Sort explicitly by attributed revenue desc, then bookings, then leads, and change the caption to match. If a blended score is wanted, normalise the components first instead of relying on a magic 1000 multiplier.

### P1 — Four "best of" bar charts have no minimum sample size and never show n

`packages/core/src/analytics-service.ts:109`

**What the code does.** `topBy` (lines 109-126) buckets by key, computes `avg = value / n`, sorts by avg desc and slices the top 6 — with no floor on `n`. It returns `n` (line 123), but analytics/page.tsx:139-148 maps only `{ k: labelize(r.key), v: r.avg }` into BarsChart, dropping it. The four cards at lines 128-132 are titled "Top formats (leads/post)", "Top languages (leads/post)", "Top trend categories (views/post)" and "Best posting hours (leads/post)". The project's own insight generator does the opposite: insights.ts:29, 59 and 70 all filter `sample >= 2` before claiming anything, and claims.ts:21 sets MIN_POSTS_FOR_PATTERN = 3.

**What the owner experiences.** One post published at 2am that happened to get 4 leads becomes "Best posting hour: 2:00" on a bar chart, with no way to see it rests on a single post. The brand dashboard does show the count — b/[brandId]/page.tsx:245 renders `{f.avg} ({f.n})` — so the screen dedicated to analysis is less honest than the summary screen. "Top trend categories (views/post)" is additionally a chart that exists only because the column exists: views-per-post by trend category drives no decision the owner can act on.

**Fix.** Filter `topBy` results to `n >= 2` (or grey out and label "1 post — too early"), render `n` under each bar or in the tooltip, and drop the trend-categories-by-views chart in favour of trend categories by leads or bookings.

### P1 — "Content ROI" and "Revenue / post" render green regardless of whether the number is a loss

`apps/web/src/components/app/stat-card.tsx:31`

**What the code does.** stat-card.tsx:28-34 applies `tone === "success" && "text-emerald-600"` purely from the prop, never from the value. analytics/page.tsx:66-71 passes `tone="success"` to Content ROI, whose value is `Math.round(n.contentRoi * 100)` and whose source (attribution.ts:51) is `(revenue - cost) / cost` — negative whenever content has cost more than it returned. b/[brandId]/page.tsx:104-110 does the same for "Revenue / published post" (green at ₹0).

**What the owner experiences.** An owner who has spent ₹2,000 in credits and made ₹400 sees "-80%" in the same reassuring green as a winning month. Colour is the fastest signal on a phone glance and here it says "good" while the number says "you are losing money".

**Fix.** Make tone value-derived for signed metrics: pass `tone={n.contentRoi != null && n.contentRoi < 0 ? "warning" : "success"}`, or add a `signedValue` prop to StatCard that picks emerald/amber/red from the sign.

### P1 — Dashboard, Analytics and Revenue show three revenue numbers over three windows, and Revenue's window cannot be changed

`apps/web/src/app/app/b/[brandId]/revenue/page.tsx:52`

**What the code does.** Revenue's window is hardcoded server-side: analytics-service.ts:220 `const from = filters.from ?? new Date(Date.now() - 90 * 864e5)` and revenue/page.tsx:30-33 calls `getRevenueAttribution(user.id, brandId)` with no filters, so the card is fixed at "Attributed revenue (90d)" with no date control anywhere on the page. Analytics defaults to 30 days (analytics/page.tsx:33) with a filter bar (filters.tsx:22-31). The brand dashboard uses the 30-day default (b/[brandId]/page.tsx:33, described as "Last 30 days" at line 52). All three are separate nav entries (components/app/shell.tsx:63, 71, 73) alongside Leads (line 72), which shows its own "Attributed to content" count.

**What the owner experiences.** Four nav destinations show overlapping money and lead numbers computed over different windows with different definitions (total-including-unattributed vs attributed-only). The owner sees ₹52,000 on the dashboard and ₹31,000 on Revenue and has no way to reconcile them — there is not even a shared date control to line them up. This is the fastest way to lose a non-technical user's trust in the whole product.

**Fix.** Merge Analytics and Revenue into one "Results" screen with a single shared date/platform filter (Revenue's byContent table and events log become sections of it), or at minimum thread the same filter bar through Revenue and make every screen label its window and its attributed-vs-total basis identically.

### P1 — The first/last-touch column shows all-time conversion counts, not revenue, so the promised model comparison is impossible

`packages/core/src/analytics-service.ts:247`

**What the code does.** Lines 247-256 query `prisma.lead.groupBy({ by: ["firstTouchContentId"], where: { brandId, status: "CONVERTED", ... }, _count: true })` — no `occurredAt`/`createdAt` bound, unlike the events query at lines 221-228 which is limited to 90 days. revenue/page.tsx:98 heads the column "1st / last touch conv." and lines 118-124 render two `_count` values separated by a slash, inside a table whose Revenue column is 90-day money. The page header (line 39) promises "Last-touch by default; first-touch shown alongside".

**What the owner experiences.** The owner is told she can compare attribution models, but the column gives her two abbreviated counts of all-time converted leads sitting next to a 90-day rupee figure — mixing windows in one row. She cannot see what the revenue would be under first-touch, which is the only comparison that matters. "1st / last touch conv." is also engineer shorthand no salon owner will parse.

**Fix.** Compute attributed revenue under both models (linearAttribution/attributeContent in packages/analytics/src/attribution.ts already exist) over the same window, and render two labelled rupee columns: "If credited to the first post they saw" / "If credited to the last post they saw", with a one-line explainer from ATTRIBUTION_MODEL_DESCRIPTIONS (claims.ts:15-18).

### P1 — A new brand's Analytics screen reads as failure: ten zeros, four empty charts, and an empty card with no heading text

`apps/web/src/app/app/b/[brandId]/analytics/page.tsx:50`

**What the code does.** There is no empty-state branch on this page. With no data, `percent(n.approvalRate)` renders "0%" (utils.ts:44-46 has no null path; computeRoi's `div` returns 0 on a zero denominator, attribution.ts:49), "Leads per post" shows "0.00", and the six vanity cards (lines 74-79) all show 0. The four BarsCharts fall back to "No data yet" (charts.tsx:91-99), the top-content table shows one "No published content in this range" row (lines 172-177), and the Top hooks card at lines 206-223 maps an empty array with no fallback — rendering a card with a title and a completely blank body. There is no CTA anywhere on the page.

**What the owner experiences.** The pilot salon owner's first visit to Analytics tells her, in large numbers, that her approval rate is 0%, her leads per post are 0.00 and her ROI is a dash. Zeros read as "you are failing", not "nothing has been measured yet", and there is no button telling her what to do about it.

**Fix.** Branch on `c.published === 0`: show a single EmptyState (the component already exists and is used at revenue/page.tsx:77-82) saying results appear about 48 hours after the first Reel goes live, with a primary button to /opportunities. Otherwise render "—" instead of 0%/0.00 for undefined ratios, and add a fallback line to the Top hooks card.

### P2 — Roadmap and integration jargon sits in copy aimed at a salon owner

`apps/web/src/app/app/b/[brandId]/revenue/page.tsx:39`

**What the code does.** The page description ends "Multi-touch (linear) is architected for V1.1." The header's other control is a "Webhooks" button (actions.tsx:71-99) whose dialog says "Sign the raw body with HMAC-SHA256 using WEBHOOK_SHARED_SECRET (configured) and send it as X-Webhook-Signature: sha256=…", followed by raw JSON payloads and "Duplicate externalIds are ignored (idempotent)." The empty state (page.tsx:81) likewise says "send order.paid / payment.captured webhooks from Razorpay, Shopify or WooCommerce with the tracking code."

**What the owner experiences.** Two of the three things in the Revenue page header are addressed to a developer. The owner's actual job on this screen — recording a booking that came from a Reel — competes for attention with HMAC instructions, and the roadmap note tells her a feature she cannot use exists.

**Fix.** Drop the V1.1 sentence. Move the webhook dialog to Integrations (it is already in nav at shell.tsx:74) and leave "Record revenue" as the only header action here. Rewrite the empty state as "No payments recorded yet — tap Record revenue after your first booking, or connect Razorpay/Shopify in Integrations to have them recorded automatically."

### P2 — ROI is shown as a raw net-return percentage that can read in the thousands, and cost is shown in credits

`apps/web/src/app/app/b/[brandId]/analytics/page.tsx:68`

**What the code does.** Line 68: `${Math.round(n.contentRoi * 100)}%` where contentRoi is `(revenue - cost) / cost` (attribution.ts:51). With credits at ₹5 each (shared/src/constants.ts:138), a month of ~100 credits costs ₹500; ₹20,000 of revenue yields "3900%". The Cost-of-content card leads with "Credits used: 87" (lines 104-107) before showing the rupee equivalent.

**What the owner experiences.** "3900%" does not read as a credible business number to a shop owner — it reads like marketing. And "credits" is an internal billing unit; she thinks in rupees.

**Fix.** Render it as "₹40 back for every ₹1 spent on content" (revenue ÷ cost, one decimal), keeping the percentage in a tooltip if needed. Lead the cost card with the rupee figure and show credits as the secondary line.

### P2 — The days query param is unvalidated; a bad value produces an Invalid Date and a raw error message on screen

`apps/web/src/app/app/b/[brandId]/analytics/page.tsx:33`

**What the code does.** Line 33-35: `const days = Number(sp.days ?? 30); const dash = await getBrandDashboard(user.id, brandId, { from: new Date(Date.now() - days * 864e5), ... })`. `Number("abc")` is NaN, so `from` is an Invalid Date passed straight into the Prisma `publishedAt: { gte: from, lte: to }` filter (analytics-service.ts:22-29), which throws. The nearest boundary, app/b/[brandId]/error.tsx:22-26, prints `error.message` verbatim to the user.

**What the owner experiences.** A mistyped or truncated shared link ("…/analytics?days=") drops the owner onto a screen showing a Prisma error string. Low frequency, but the failure is total and the message is meaningless to her.

**Fix.** Clamp to the allowed set: `const days = [7,30,90,365].includes(Number(sp.days)) ? Number(sp.days) : 30;`. Separately, have error.tsx show a generic message plus the digest instead of raw `error.message`.

---

## Cross-cutting empty, error, loading and success states

`P0 3 · P1 6 · P2 5`

Cross-cutting state handling in apps/web is a mix of one genuinely good layer and several sharp gaps. The HTTP layer is disciplined — `lib/api.ts:60-83` logs stacks server-side and returns only \"Something went wrong\" plus a correlation id — but the *job* path routes around it entirely: `api/jobs/[jobId]/route.ts:27` ships raw worker exceptions to the browser and three UI sites toast them verbatim, while `editor.tsx:726` prints raw Meta/YouTube publisher errors on the content page. Empty states are inconsistent: seven use the good `EmptyState` component with real copy, but filtered lists reuse first-run wording (\"No leads yet\" under a \"Total leads 12\" stat card) and a dozen secondary panels are terse dead ends (\"No data yet\", \"No extraction yet.\", \"Sync to compute insights.\"). Loading is the thinnest surface: exactly two `loading.tsx` files exist, both identical 4-stat-card skeletons, covering fifteen brand routes whose layouts mostly do not look like that; a three-minute credit-spending render has no progress beyond a button spinner. Success confirmations, by contrast, are well done — specific, non-spammy, with follow-up actions (blitz.tsx:133-161) — and the auth error handling is exemplary.

### P0 — Raw worker/provider exception text is returned by the jobs API and toasted verbatim to the owner

`/Users/rajakumar/track/apps/web/src/app/api/jobs/[jobId]/route.ts:27`

**What the code does.** `api/jobs/[jobId]/route.ts:27` returns `error: job.error` to the browser. `packages/jobs/src/service.ts:120,134` writes that field as `const message = err instanceof Error ? err.message : String(err)` … `error: message.slice(0, 2000)` — i.e. the raw thrown exception, up to 2000 characters. Three call sites render it directly: `app/app/b/[brandId]/opportunities/blitz.tsx:162` `else toast.error(job.error ?? "Preview generation failed")`; `app/app/b/[brandId]/studio/[contentId]/editor.tsx:205` `throw new Error(done.error ?? "Job failed")` caught at :192 `toast.error(e instanceof Error ? e.message : "Failed")`; `app/app/b/[brandId]/trends/toolbar.tsx:48` `toast.error(done.error ?? "Refresh failed")`. Note the deliberate contrast: the HTTP layer at `apps/web/src/lib/api.ts:60-83` is careful — it logs the stack server-side and returns only `message: "Something went wrong"` plus a correlationId. The job path bypasses that entirely.

**What the owner experiences.** When a Reel render or idea generation fails, the salon owner gets a 4-second red toast containing an LLM/ffmpeg/S3/Prisma exception string — e.g. an Anthropic SDK error body or `Invalid \`prisma.contentVersion.update()\` invocation`. She cannot read it, cannot act on it, and it leaks internal infrastructure detail. It also violates the project's own stated rule (api.ts:76-77) that unexpected failures must not leak internals.

**Fix.** Stop returning `job.error` from the public jobs endpoint. Return a `failureCode` (an enum the worker sets deliberately: `INSUFFICIENT_CREDITS`, `PROVIDER_UNAVAILABLE`, `RENDER_FAILED`, `SOURCE_UNREACHABLE`, …) plus the job's correlationId, and keep the raw string in the row for `/admin` only (which already renders it at `admin/page.tsx:362-364`). Add a `jobFailureMessage(code)` map in `apps/web/src/lib/format.ts` returning owner-language copy with a next action, and use it at blitz.tsx:162, editor.tsx:205 and toolbar.tsx:48.

### P0 — Meta/YouTube publisher exceptions are rendered verbatim on the content page

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:726`

**What the code does.** `{p.lastError ? (<p className="text-destructive mt-1 text-xs">{p.lastError}</p>) : null}`. `lastError` is written in `packages/core/src/content/publishing.ts:130` as `const message = err instanceof Error ? err.message : String(err)` and stored at :141 and :151 — the raw provider exception. `studio/[contentId]/page.tsx:20` does `JSON.parse(JSON.stringify(item))` and hands the whole record to the client, so the field ships to the browser untouched.

**What the owner experiences.** A failed Instagram publish shows the owner something like `(#100) The parameter video_url is required` or an expired-OAuth error, in 12px red text, with no explanation of whether the post went out, whether it will retry itself, or that the actual fix is reconnecting the account in Integrations. She has no idea if her Reel is live.

**Fix.** Map `PublishError` to a small set of owner-facing causes at the point it is raised in publishing.ts, store both `failureCode` and the raw string, and render only the mapped copy at editor.tsx:726 — e.g. "Instagram rejected this post because the account connection expired. Nothing was published. Reconnect the account, then press Retry now." Keep the retry button (already at :746-763) adjacent, and state explicitly whether an automatic retry is already scheduled (the RETRYING branch at publishing.ts:139-142 knows `scheduledFor`, but the UI never says so).

### P0 — A partial onboarding failure leaves an orphan brand and the retry button silently creates a duplicate

`/Users/rajakumar/track/apps/web/src/app/onboarding/wizard.tsx:95`

**What the code does.** `createBrandAndTeach` creates the brand at :63 (`POST /api/brands`), then awaits `waitForJob` at :83 (brain extraction) and :91 (opportunity generation). The catch at :95-99 does `toast.error(...); setBusy(false); setProgress(null)` and leaves the user on step 2 with the same button (:270-278 `onClick={createBrandAndTeach}`). `apps/web/src/app/api/brands/route.ts:9-36` has no idempotency key and no duplicate-name guard — it calls `createBrand` and enqueues TREND_SCORING unconditionally. `apps/web/src/lib/fetcher.ts:59-60` throws after 180s, and this chain runs an LLM extraction plus trend scoring, so a timeout on a slow Indian mobile connection is realistic.

**What the owner experiences.** The owner's very first action in the product can end with a toast she cannot parse, no statement of what was created, and a button that looks like it never ran. Pressing it again gives her two identical brands — duplicated credits consumption, split analytics, and a permanently confusing brand switcher in the shell. She has no way to know or undo it.

**Fix.** Store the created brand id in state at :63 and skip re-creating it on retry (`if (!createdBrandId) { … }`). On failure, replace the raw toast with an explicit recovery card: "Your brand '<name>' was created. Only the Brand Brain step didn't finish — nothing was charged. Continue to the brand and teach it manually / Try again." plus a link to `/app/b/{id}/brain`. Independently, make `POST /api/brands` reject a same-name brand in the same organization within a short window, or accept a client-supplied idempotency key.

### P1 — Error boundaries print error.message, which in production is Next's redaction paragraph — and carry no support reference

`/Users/rajakumar/track/apps/web/src/app/app/error.tsx:22`

**What the code does.** `app/app/error.tsx:22` `<p …>{error.message}</p>`; `app/error.tsx:18` identical; `app/app/b/[brandId]/error.tsx:25` falls through to `error.message` too. In a production build Next redacts server-component errors, so `error.message` is the boilerplate sentence "An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details. A digest property is included on this error instance…". None of the three boundaries renders `error.digest`, even though `lib/api.ts:27-28,97` goes to real trouble to mint and propagate a correlation id for support. Consequence at `app/app/b/[brandId]/error.tsx:16`: `const notFound = /not found|forbidden|missing permission/i.test(error.message)` can never match in production, so the friendly "Brand not found or no access" branch (:20-24) is dead code there.

**What the owner experiences.** When anything breaks, the salon owner reads a paragraph about "Server Components render" and "digest property". She has nothing to quote to support, and the friendly brand-access wording the team wrote is exactly the one she will never see.

**Fix.** Never render `error.message` in these three files. Show fixed copy — "Something went wrong on our side. Your data is safe and nothing was lost. Try again, or send us this code: <digest>" — and render `error.digest` in a selectable monospace span. Replace the message regex at [brandId]/error.tsx:16 with a check on `error.digest == null` or, better, rely on the `notFound()` the brand layout already calls (`app/app/b/[brandId]/layout.tsx:18`) and delete the branch.

### P1 — A 3-minute render can time out or fail with no persistent record and no word on whether credits were spent

`/Users/rajakumar/track/apps/web/src/lib/fetcher.ts:60`

**What the code does.** `waitForJob` gives up at 180s and throws `new ApiError("Job timed out", "TIMEOUT", 504)`. `editor.tsx:883-891` wires "Approve preview & render final ({baseCredits} cr)" through `run("render", …)`, whose only feedback is the button spinner (`loading={busy === "render"}`) and whose catch at :192 toasts the message — literally the words "Job timed out". The job usually keeps running server-side. Afterwards the item's status is FAILED, and grepping editor.tsx for FAILED shows the only handling is :746 (publication retry) and :899 (button gating) — the "Next step" card at :990-998 has copy for PUBLISHED and PUBLISHING only, so a failed render leaves a red badge and no reason anywhere on the page.

**What the owner experiences.** Rendering is the one action that costs the owner real money (credits). She waits three minutes staring at a spinner, gets a toast that disappears in four seconds, and is left not knowing: did it fail or is it still going? were my credits taken? do I press the button again and pay twice? Nothing on the page answers any of that, and nothing records what happened.

**Fix.** (a) Replace the bare spinner with an inline progress card stating the expected wait and the credit cost, matching the pattern already used well in `onboarding/wizard.tsx:265-269`. (b) On timeout, do not say "Job timed out" — say "Still rendering. This can take a few minutes — leave this page open or come back later; you will not be charged twice." and keep polling or refresh on return. (c) Persist the failure: render a dismissible card in the "Next step" block when `item.status === "FAILED"` giving the mapped cause, whether credits were refunded, and a Retry button.

### P1 — Filtered-empty lists reuse the first-run copy, contradicting the totals shown directly above

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/leads/page.tsx:90`

**What the code does.** `leads` is the status-filtered list (:41) while `all` is unfiltered (:43). Line 70 renders `<StatCard label="Total leads" value={all.length} />`, then :89 renders `<LeadFilters …>`, then :90-95 renders `<EmptyState title="No leads yet" description="Leads arrive via tracking links, … lead-form webhooks, or manual entry." />` whenever the *filtered* list is empty. Same defect at `studio/page.tsx:61-73`: `items` is filtered by `StudioFilters` (status/format/language, filters.tsx:22-55) but the empty state says "No content yet — Approve an opportunity in Blitz to generate your first preview" with a "Go to Blitz" button. Neither empty state offers a clear-filters action.

**What the owner experiences.** An owner with 12 leads filters to "Converted", sees "Total leads 12" in a stat card and "No leads yet" immediately underneath. Two contradictory facts on one screen. On Studio she is told to go generate content she already has. She has no obvious way back except guessing that the dropdown above caused it.

**Fix.** Branch on whether a filter is active. When filtered: title "No leads with this status", description "You have {all.length} leads in total.", action a "Show all leads" button linking to the unfiltered URL. Keep the existing first-run copy only when `all.length === 0`. Apply the identical treatment at studio/page.tsx:61.

### P1 — The dashboard's largest card greets a new owner with "No data in this range" and no next step

`/Users/rajakumar/track/apps/web/src/components/app/charts.tsx:30`

**What the code does.** `TimelineChart` renders `<div className="… h-56 …">No data in this range</div>` when `data` is empty; `BarsChart:91-99` does the same with "No data yet". `app/app/b/[brandId]/page.tsx:129-136` puts TimelineChart in the two-column-wide "Views, leads and revenue" card, the biggest element on the brand dashboard. On day one it is a 224px grey box reading "No data in this range", surrounded by StatCards showing 0%, 0.00, ₹0 and — (page.tsx:87-116).

**What the owner experiences.** This is the first screen a Mumbai salon owner sees after onboarding. The most prominent element states a fact she cannot act on and does not explain that the chart is empty because she has not published anything yet, nor what to do about it. It reads like the product is broken rather than new.

**Fix.** Give both chart components an optional `emptyTitle` / `emptyDescription` / `emptyAction` and pass real copy from the dashboard: "Nothing to chart yet — this fills in once your first post goes live. Views, leads and revenue all appear here." with a button to `/app/b/{brandId}/opportunities`. The generic 'No data' fallback should never be what a first-run user sees on the primary card.

### P1 — The primary pilot publishing path fails to a dead-end card with a raw message and no retry

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:105`

**What the code does.** The file's own header comment (:40-41) says "Export-first publishing (BRD §9). This is the primary pilot path while Meta App Review is outstanding". The fetch at :62-67 sets `setError(e instanceof Error ? e.message : "Could not build the export package")`, and :105-112 renders `<Card …><div>Export not ready</div><p …>{error}</p></Card>` — an amber card containing the raw API error message, with no retry button, no explanation, and no alternative route. There is no re-fetch path short of a full page reload.

**What the owner experiences.** For the pilot salon this panel *is* how a Reel gets published — download, copy caption with tracking link, post manually. If the export package fails to build, the owner's only signal is "Export not ready" plus a technical string, and the screen offers her nothing to press. Her finished, credit-costing Reel is stranded.

**Fix.** Extract the fetch into a `load()` callback, add a "Try again" button that calls it, and replace `{error}` with fixed copy that says whether the content is safe ("Your Reel is saved — only the download package failed to build") plus the fallback path (copy the caption from the Content tab and download the file from the Preview tab).

### P1 — Fifteen brand routes have no loading.tsx; the only fallback is a 4-stat-card skeleton that matches almost none of them

`/Users/rajakumar/track/apps/web/src/app/app/loading.tsx:3`

**What the code does.** The whole app contains exactly two loading files: `app/app/loading.tsx` and `app/admin/loading.tsx`, byte-identical (header bar, subtitle bar, a 4-up grid of h-24 blocks, one h-64 block). `Skeleton` is imported nowhere else in `apps/web/src` — grep for `Skeleton` returns only those two files plus `components/ui/misc.tsx:70`. There is no `loading.tsx` at `app/app/b/[brandId]/`, so all 15 brand routes (index, analytics, brain, calendar, competitors, integrations, leads, opportunities, revenue, salon, setup, studio, studio/[contentId], trends, trends/[trendId]) fall back to the generic one, as do /app/brands, /app/billing, /app/settings, /app/team. Those pages await several sequential Prisma/core calls (e.g. brand dashboard `page.tsx:32-42` is a 4-way Promise.all plus `authorizeBrand`), so the fallback is genuinely visible.

**What the owner experiences.** Navigating to Trends, Studio, Brain, Calendar, Competitors or Integrations flashes four stat-card placeholders that do not exist on the destination page, then the real (card-grid or full-width form) layout snaps in. On a phone that reflow is the whole viewport moving. It reads as jank, and repeated across the sidebar it makes the app feel unreliable.

**Fix.** Add a `loading.tsx` per shape rather than per route: one at `app/app/b/[brandId]/` matching the common PageHeader + content-grid layout, and overrides for the three genuinely stat-card pages (index, leads, revenue). Each should mirror its page's real grid classes so nothing moves when the content lands.

### P2 — Blitz's saved/approved/rejected tabs are bare dead ends

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:488`

**What the code does.** `<EmptyState title={`No ${tab} ideas`} />` — no icon, no description, no action, for all three of the saved / approved / rejected tabs. The swipe tab immediately above it (:242-252) does it properly: icon, "You're all caught up", a description, and a Generate ideas button.

**What the owner experiences.** Three of the four tabs on the page an owner is told to visit every day render a lone sentence in a dashed box. She learns nothing about what 'saved' means, why it is empty, or where to go — while the sibling tab shows exactly how it should be done.

**Fix.** Give each tab real copy and a route out: saved → "Ideas you park with 'Save for later' land here. Swipe through today's ideas to fill it." + a button switching to the swipe tab; approved → "Approved ideas move to Studio as drafts." + link to Studio; rejected → "Ideas you rejected, with your reason — these train future recommendations."

### P2 — Dashboard 'Languages' block has no empty branch while its twin 'Formats' does, leaving an orphan heading

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/page.tsx:255`

**What the code does.** Formats at :238-240 guards with `dash.top.formats.length === 0 ? <p …>No data yet</p> : …`. Languages at :255 goes straight to `{dash.top.languages.map(…)}` with no guard, so on a new brand the "LANGUAGES" label at :252-254 renders above literally nothing. The Formats fallback itself is the dead-end string "No data yet" — the same wording used in charts.tsx:97, brain/editor.tsx:428 ("No extraction yet."), competitors/page.tsx:47 ("Sync to compute insights."), calendar-view.tsx:191 ("No content yet."), integrations/actions.tsx:160 ("No messages yet.") and billing/page.tsx:143 ("No orders").

**What the owner experiences.** The 'Best formats & languages' card shows a headed section with nothing under it, which looks like a rendering bug rather than an empty state. Across the app the terse-string pattern means an owner is repeatedly told a thing is empty and never told what fills it.

**Fix.** Add the same guard to Languages, and change both strings to one-liners that name the cause and the action: "Publish 3+ posts and we'll show which formats bring the most leads." Sweep the six other sites listed above to the same standard — each already knows what would populate it.

### P2 — Empty states explain the next step in developer vocabulary the owner does not have

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/revenue/page.tsx:81`

**What the code does.** Revenue empty state description: "Record revenue manually, or send order.paid / payment.captured webhooks from Razorpay, Shopify or WooCommerce with the tracking code." Leads empty state at `leads/page.tsx:94`: "Leads arrive via tracking links, {destinationLabel} clicks, lead-form webhooks, or manual entry." Neither passes an `action` prop, even though `EmptyState` supports one (`components/app/empty-state.tsx:8,33`) and both pages already render a working control in the header — `RevenueActions` (revenue/page.tsx:41-47) and `ConversionFlow`/`LeadActions` (leads/page.tsx:53-64).

**What the owner experiences.** 'Revenue' and 'Leads' are the two screens that answer 'did this make me money'. On day one both greet a salon owner with event names and the word 'webhooks'. She is told the one thing she could actually do — record it by hand — in the same breath as three integrations she does not have, and the button that would let her do it is in the page header rather than in front of her.

**Fix.** Lead with the manual path and pass an action: revenue → "Record your first sale to see which post it came from." + a Record revenue button that opens the same dialog as RevenueActions; leads → "Leads show up automatically from your tracking links and {destinationLabel} clicks. You can also add a walk-in customer yourself." + an Add lead button. Move the payment-integration wording to Integrations where it belongs.

### P2 — No global-error.tsx, and the root error boundary offers no way home

`/Users/rajakumar/track/apps/web/src/app/error.tsx:19`

**What the code does.** `app/error.tsx` renders only a `Try again` button (:19-21) — no link to /app or /. It is the boundary for `/`, `/(auth)/login`, `/(auth)/signup` and `/onboarding`, none of which have their own error.tsx (only `app/app/error.tsx` and `app/app/b/[brandId]/error.tsx` exist, and both of those do link back). There is no `global-error.tsx` anywhere, so a throw in the root layout (`app/layout.tsx`) falls to Next's built-in "Application error: a client-side exception has occurred" page.

**What the owner experiences.** If onboarding or login errors, the owner is on a page whose only control re-runs the thing that just failed. If it fails repeatedly she is trapped with no navigation. And a root-layout failure shows her an unbranded browser-default error string.

**Fix.** Add `<Button asChild variant="outline"><Link href="/">Go to the home page</Link></Button>` alongside Try again in app/error.tsx, and add an `app/global-error.tsx` with the same fixed copy and digest reference as the other boundaries.

### P2 — Long-running actions announce nothing — the loading button has no aria-busy and no live region

`/Users/rajakumar/track/apps/web/src/components/ui/button.tsx:52`

**What the code does.** `disabled={disabled || loading}` at :52 and `{loading ? <Loader2 className="animate-spin" /> : null}` at :55 — no `aria-busy`, no `aria-live`, no visually-hidden status text. This is the sole progress indicator for operations that run up to 180 seconds (editor.tsx:883-891 render, blitz.tsx:236 generate ideas, toolbar.tsx:40-55 trend refresh). `export-panel.tsx:114` has the same gap: "Preparing export package…" is a plain `<Card>` with no `role="status"`. The login form gets this right (`(auth)/login/login-form.tsx:75` uses `role="alert"`).

**What the owner experiences.** A screen-reader or low-vision user pressing 'Approve preview & render final' hears nothing for three minutes — the button just stops responding. Nothing tells them work is happening or that it finished.

**Fix.** Add `aria-busy={loading}` to the button element and render a visually-hidden "Working…" span while loading; add `role="status"` to the export-panel loading card at :114 and to the onboarding progress card at wizard.tsx:265-269.

---

## Accessibility audit

`P0 3 · P1 10 · P2 5`

GrowthOS is built on Radix primitives, so the things Radix gives you for free are correct: Dialog has a real focus trap, Escape handling and aria-modal; Tabs/Switch/DropdownMenu expose proper roles and keyboard support; StatusBadge always pairs colour with text; the auth and onboarding forms are properly labelled with htmlFor/id. Everything the team hand-wrote on top of that is where accessibility falls over. The single largest defect is that 106 of 119 form controls in the app have no programmatic label — the `<Label>` component is rendered as a sibling of `<Input>` with no `htmlFor` and no `id`, so a screen-reader user hears "edit text, blank" for every field in "Mark paid", "Add lead", and the offerings setup that gates the whole product. Alongside that, the mobile drawer (the only navigation on a phone, the stated primary device) is a plain div with no focus management, and the per-row lead status `<select>` writes a wrong status to the database on every arrow keypress. There is zero `aria-live`, `aria-invalid`, `aria-describedby`, `aria-expanded`, `aria-pressed` or `aria-current` anywhere in the codebase, and no `prefers-reduced-motion` handling at all.

### P0 — Form labels are never associated with their inputs — 106 of 119 controls have no accessible name

`apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:224`

**What the code does.** `<Label>Customer name</Label>` is followed by a sibling `<Input value={f.customerName} .../>` (lines 224-230). The Label component (apps/web/src/components/ui/label.tsx:10) renders a bare Radix `LabelPrimitive.Root` — a plain `<label>` — and Input (apps/web/src/components/ui/input.tsx:6) renders a bare `<input>`. Neither generates an id, neither wraps the other, and no `htmlFor` is passed. `grep -c '<Label' = 94` versus `grep -c 'htmlFor' = 13`, and all 13 are in (auth)/login, (auth)/signup and onboarding/wizard.tsx. Every field in the money path is affected: conversion-flow.tsx:189 (reference), :224 (customer name), :234 (phone), :244 (date), :254 (offering), :279 (expected value), :330 (Amount collected ₹), :342 (payment method), :363 (payment reference); leads/actions.tsx:73/81/86/89/100/109; revenue/actions.tsx:115/125/136.

**What the owner experiences.** A salon owner using TalkBack or VoiceOver to record a payment hears "edit text, blank" for every box in the Mark paid dialog. There is no way to tell which field is the amount collected and which is the payment reference, so the owner either enters money in the wrong field or abandons the flow. The two things the whole product is sold on — logging a booking and marking it paid — are unusable non-visually. It is also a WCAG 2.2 Level A failure on three criteria at once (1.3.1 Info and Relationships, 3.3.2 Labels or Instructions, 4.1.2 Name Role Value), which matters if this ever goes near a public-sector or enterprise buyer.

**Fix.** Give the primitives automatic association rather than fixing 106 call sites by hand. In apps/web/src/components/ui/input.tsx, use `React.useId()` inside Input/Textarea/Select to generate a fallback id when none is passed. Then either (a) add a small `<Field label="…">` wrapper in the same file that owns the id and renders `<Label htmlFor={id}>` + the control, and migrate the `space-y-1.5` div pattern to it, or (b) make Label accept the control as a child so the native wrapping association applies. Option (a) is safer for the repeating rows in offerings-editor.tsx and salon/setup.tsx where hand-written ids would collide. Keep the onboarding/wizard.tsx pattern as the reference — it is already correct.

### P0 — Lead status dropdown PATCHes the database on every arrow keypress, writing wrong statuses

`apps/web/src/app/app/b/[brandId]/leads/actions.tsx:139`

**What the code does.** LeadStatusSelect renders a native `<Select>` whose `onChange` immediately fires `api(/api/brands/${brandId}/leads/${leadId}, { method: 'PATCH', json: { status: e.target.value } })` (lines 139-149). On a closed native `<select>` in Chrome and Firefox on desktop, Up/Down arrow keys change the selected value and fire `change` per keystroke. There is no commit step, no confirm button, and no debounce.

**What the owner experiences.** A keyboard user who tabs to a lead's status and presses Down three times to reach "Converted" has already written NEW → CONTACTED → QUALIFIED to that lead, each one a separate PATCH. If any of those transitions has side effects or is recorded in an audit trail, the lead's history is now fiction. The same class of bug hits every filter select in the app (studio/filters.tsx:22-55, analytics/filters.tsx:22-62, trends/toolbar.tsx:91-132, leads/actions.tsx:164) where each arrow key triggers a `router.push` — a keyboard user cannot browse the options at all because the page navigates out from under them (WCAG 3.2.2 On Input). But only the lead status one corrupts stored data.

**Fix.** For LeadStatusSelect, commit on `blur` rather than `change`, or track the pending value in state and PATCH only when the value differs from the last committed one AND the select has lost focus. For the four filter selects, apply the same blur-commit pattern, or wrap each in a form with a visible "Apply" button. Do not use `onChange` to trigger navigation or writes on a native select.

### P0 — Mobile navigation drawer has no focus trap, no Escape key, and is unreachable by forward Tab

`apps/web/src/components/app/shell.tsx:277`

**What the code does.** The drawer is a hand-rolled `{open ? <div className="fixed inset-0 z-40 lg:hidden"> … </div> : null}` at lines 277-291 — not a Dialog. There is no `role="dialog"`, no `aria-modal`, no focus move into the drawer on open, no focus restore on close, no `onKeyDown` for Escape, and the background is not inert. The overlay at line 279 is `<div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />` — a click handler on a non-interactive div with no keyboard equivalent. Critically, the drawer is rendered at line 277, *before* the `<header>` containing its trigger at line 294, so after pressing "Open menu" (line 295-303) focus stays on that button and forward Tab moves into the page behind the overlay, never into the drawer. The desktop `<aside>` at line 252 is `hidden … lg:flex`, so on a phone this drawer is the only navigation that exists.

**What the owner experiences.** The pilot user is described as phone-first. A keyboard or switch-control user on a phone-width viewport opens the menu and then tabs into content that is visually hidden behind a black overlay — they cannot reach Blitz, Leads or Revenue at all, and cannot dismiss the drawer with Escape. This blocks every task in the product, not just one. WCAG 2.4.3 Focus Order and 2.1.2 No Keyboard Trap.

**Fix.** Replace the hand-rolled drawer with the existing Dialog primitive (apps/web/src/components/ui/dialog.tsx) styled as a left sheet — Radix already provides the focus trap, Escape handling, `aria-modal`, background pointer-blocking and focus restore, all of which this code is missing. If a custom drawer must stay, render it after the header in DOM order, move focus to the drawer's first link on open, restore focus to the trigger on close, add an Escape handler, and make the overlay a `<button className="sr-only">Close menu</button>` plus a decorative div rather than a clickable div.

### P1 — Icon-only buttons with no accessible name, including a destructive delete

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:291`

**What the code does.** The content delete button (lines 272-292) renders `<Button variant="ghost" size="sm" className="text-destructive" onClick={…confirm('Delete this content and all versions?')…}><Trash2 /></Button>` with no `aria-label`, no `title`, and no text child. Same pattern at apps/web/src/components/app/shell.tsx:283-285 (`<Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)}><X /></Button>` — the only way to close the mobile drawer), apps/web/src/app/app/b/[brandId]/calendar/calendar-view.tsx:108 and :112 (previous/next month, `<ChevronLeft />` / `<ChevronRight />`), and apps/web/src/app/app/team/actions.tsx:122-136 (remove member, `<Trash2 />`). The codebase does get this right elsewhere — leads/actions.tsx:227, blitz.tsx:335/346/356/365, offerings-editor.tsx:209 and salon/setup.tsx:157 all carry aria-label — so this is inconsistency, not ignorance.

**What the owner experiences.** A screen reader announces these as just "button". The editor one is the worst case: an unnamed button that permanently deletes a Reel and all its versions sits next to "Duplicate", so a non-visual user cannot distinguish them and may destroy work. The calendar arrows leave a screen-reader user unable to change month, and the drawer close button leaves them unable to dismiss the menu. WCAG 4.1.2.

**Fix.** Add `aria-label` to each: editor.tsx:272 `aria-label="Delete this content and all versions"`, shell.tsx:283 `aria-label="Close menu"`, calendar-view.tsx:108 `aria-label="Previous month"` and :112 `aria-label="Next month"`, team/actions.tsx:122 `aria-label="Remove member"`. Consider an ESLint rule (jsx-a11y or a custom one) that flags a Button whose only child is a lucide icon and which has neither aria-label nor title.

### P1 — Tab triggers and the dialog close button remove the focus ring without replacing it

`apps/web/src/components/ui/tabs.tsx:30`

**What the code does.** TabsTrigger's class list contains `focus-visible:outline-none` with no accompanying `focus-visible:ring-*` — compare Button (apps/web/src/components/ui/button.tsx:8) which correctly pairs `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60`, and Input (input.tsx:9) which pairs it with `focus-visible:ring-2`. TabsContent (tabs.tsx:43) does the same. The dialog close button has the same defect: apps/web/src/components/ui/dialog.tsx:26 is `className="absolute right-4 top-4 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-none"` — `focus:outline-none` (not even focus-visible) with no ring.

**What the owner experiences.** The Blitz screen — where the owner approves ideas — is a Tabs root (blitz.tsx:223-230, "To review / Saved / Approved / Rejected"), as is the whole Studio editor (editor.tsx:300-306). A sighted keyboard user arrowing between those tabs sees no indication of where focus is; the active-tab pill only moves after they press Enter, so they are navigating blind. Likewise, tabbing to the X in any dialog gives no visible focus. WCAG 2.4.7 Focus Visible.

**Fix.** In tabs.tsx:30 append `focus-visible:ring-2 focus-visible:ring-ring/60` after the existing `focus-visible:outline-none`. Do the same on tabs.tsx:43. In dialog.tsx:26, change `focus:outline-none` to `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60`.

### P1 — Selected-state toggle buttons convey selection by colour alone with no aria-pressed

`apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:345`

**What the code does.** The payment-method picker (lines 344-359) renders `<button type="button" onClick={() => setF({...f, paymentMethod: m})} className={cn('h-11 rounded-lg border text-sm font-medium', f.paymentMethod === m ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}>` — the only signal that UPI vs Cash vs Card is selected is border and background colour. No `aria-pressed`, no `role="radio"`, no fieldset/legend, and the `<Label>Payment method</Label>` at line 342 labels nothing. Identical pattern at blitz.tsx:619-632 (rejection reason), onboarding/wizard.tsx:140-156 ("I run a business" / "I run an agency"), and salon/setup.tsx:139-152 ("Popular" toggle).

**What the owner experiences.** Marking a lead paid requires choosing a payment method. A screen-reader user hears three plain buttons — "UPI, button. Cash, button. Card, button." — with no way to know which is currently selected, and pressing one gives no feedback that anything changed. A colour-blind owner has the same problem visually, since the selected state is a light purple wash with no icon, checkmark or bold weight. The same defect makes the onboarding org-type choice ambiguous at the very first screen.

**Fix.** For the payment methods and rejection reasons (a single-choice set), wrap in `<div role="radiogroup" aria-label="Payment method">` and give each button `role="radio"` with `aria-checked={f.paymentMethod === m}` plus roving tabindex, or replace with real `<input type="radio">` styled as cards. For the standalone "Popular" toggle at salon/setup.tsx:139, add `aria-pressed={s.popular}`. In all cases add a non-colour visual cue — a check icon or a bold ring — so selection survives greyscale.

### P1 — Sidebar navigation marks the current page with colour only — no aria-current

`apps/web/src/components/app/shell.tsx:133`

**What the code does.** Brand nav links (lines 130-141) compute `const active = item.href === '' ? pathname === base : pathname.startsWith(href)` and render `className={cn('flex items-center gap-2.5 …', active ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-accent …')}`. There is no `aria-current="page"`. Identical at lines 155-166 (org nav) and 171-199 (admin links). A grep for `aria-current` across apps/web/src returns nothing.

**What the owner experiences.** The sidebar is a flat list of 12 brand pages plus 4 org pages. A screen-reader user tabbing through it hears sixteen identical-sounding links with no indication of which one they are currently on, so they lose their place in the app. Visually the only distinction is a 10%-opacity purple tint plus purple text — thin enough that it also reads poorly for a low-vision owner.

**Fix.** Add `aria-current={active ? 'page' : undefined}` to the Link at shell.tsx:130, and the equivalent for the org nav at :155 (which needs the same `active` computation extracted rather than inlining `pathname.startsWith(item.href)` in the className) and the admin links at :171/:187. Consider a left border or bolder font weight on the active item so the cue is not purely chromatic.

### P1 — No skip link — every page starts with 16 navigation links before content

`apps/web/src/components/app/shell.tsx:344`

**What the code does.** `<main className="flex-1 px-4 py-6 lg:px-8">{children}</main>` at line 344 has no `id` and there is no skip link anywhere in the shell or in apps/web/src/app/layout.tsx. Grep for "skip" across apps/web/src returns only the words "skip this" in conversion-flow.tsx:218 and "Skip reason" in blitz.tsx:642. On desktop the DOM order is: logo link, brand switcher button, 12 brand nav links, 4 org nav links, credits link, menu button, AI status, user menu — then main content.

**What the owner experiences.** A keyboard user who navigates from the dashboard to Blitz to approve an idea must press Tab roughly twenty times on arrival before reaching the first idea card, and again on every subsequent page. Over a working session that is the difference between the product being usable and being abandoned. WCAG 2.4.1 Bypass Blocks (Level A).

**Fix.** Give `<main>` at shell.tsx:344 `id="main-content"` and `tabIndex={-1}`, then insert as the first child of the outer div at line 251: `<a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:ring-2">Skip to main content</a>`.

### P1 — Provenance and confidence badges hide their explanation in a mouse-only tooltip, and compact provenance has no text at all

`apps/web/src/components/app/provenance-badge.tsx:60`

**What the code does.** ProvenanceBadge wraps its badge in `<Hint label={detail}>` (line 60) where `detail` is the whole "this is simulated / real / user-supplied data, last fetched X" string. Hint (apps/web/src/components/ui/tooltip.tsx:27-34) is `<TooltipTrigger asChild>{children}</TooltipTrigger>` and the child here is a `<span>` (line 61) — Radix's asChild merges props onto the span but does not add `tabIndex`, so the trigger is not focusable and the tooltip can only be opened with a mouse. Worse, line 69-70 renders `<Icon className="size-3" />{compact ? null : p.label}` — in compact mode the badge is a bare 12px lucide icon with no text and no aria-label. ConfidenceBadge (line 92) has the same non-focusable Hint. Both are used on the trends grid (trend-card.tsx:41, :68), the trend detail page (trends/[trendId]/page.tsx:80, :175) and the revenue page (revenue/page.tsx:156).

**What the owner experiences.** The provenance badge exists specifically so demo/simulated numbers can never be mistaken for real platform data — it is the honesty mechanism of the product. A keyboard or screen-reader user gets none of it: the badge label alone ("SYNTHETIC") is jargon without the tooltip's explanation, and the compact variant announces nothing whatsoever. So the one user group that most needs the explanation is the one group that cannot reach it, and they may treat a simulated revenue figure as real.

**Fix.** In tooltip.tsx, make Hint attach `tabIndex={0}` (and a focus-visible ring) to its child, or render the trigger as a `<button type="button">` when the child is not natively focusable — Radix will then wire `aria-describedby` and show the tooltip on focus. Separately, give the span in provenance-badge.tsx:61 an `aria-label={`${p.label}. ${detail}`}` so the meaning survives even without the tooltip, and never render compact mode without at least an `aria-label` — an icon alone is not a label.

### P1 — Validation errors are visual-only — no aria-invalid, no aria-describedby, no live region anywhere in the app

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:196`

**What the code does.** `{!waValid ? <p className="text-destructive text-xs">Enter a valid 10-digit Indian mobile number.</p> : …}` at lines 196-199 sits after the booking-WhatsApp `<Input>` (lines 189-195) with no `id`, no `aria-describedby` on the input, no `aria-invalid`, and no live region. A grep across all of apps/web/src for `aria-invalid`, `aria-describedby`, `aria-live` and `role="status"` returns zero hits. The auth forms do it correctly with `role="alert"` ((auth)/login/login-form.tsx:75, (auth)/signup/signup-form.tsx:40), so the pattern exists but was not carried into the app.

**What the owner experiences.** The booking WhatsApp number is the attribution linchpin — the page's own copy says "Attribution depends on it." A screen-reader user typing an invalid number gets no announcement, moves on, saves, and every tracked CTA afterwards points nowhere. More generally, buttons across the app disable themselves silently on invalid input (conversion-flow.tsx:305 `disabled={!canSave}`, leads/actions.tsx:117 `disabled={!f.name}`, blitz.tsx via `disabled`), so a non-visual user encounters a Save button that simply does not respond, with no stated reason. WCAG 3.3.1 Error Identification.

**Fix.** Give each error `<p>` an id, put `aria-describedby={errorId}` and `aria-invalid={!waValid}` on the corresponding Input, and wrap the message in `role="alert"` as the auth forms already do. Where a submit button is disabled by validation, either keep it enabled and announce the error on click, or add a `role="status"` line stating what is still required (e.g. "Enter a customer name to save").

### P1 — Avatar image has no alt, silently unnaming the account menu button

`apps/web/src/components/ui/misc.tsx:27`

**What the code does.** `{src ? <AvatarPrimitive.Image src={src} className="aspect-square h-full w-full" /> : null}` — Radix Avatar.Image renders a real `<img>` and spreads props, so with no `alt` the element has no alt attribute at all. The Avatar is the entire content of the account menu trigger at apps/web/src/components/app/shell.tsx:325-327: `<button className="flex items-center gap-2 rounded-full" data-testid="user-menu"><Avatar name={user.name ?? user.email} src={user.image} /></button>` — the button itself has no aria-label.

**What the owner experiences.** When a user has no profile picture the fallback initials give the button a name of "RK" — cryptic but something. As soon as they sign in with Google and have an image, the fallback unmounts and the button's accessible name becomes empty or the image URL. The only route to Settings and Log out then announces as an unnamed button, so a screen-reader user cannot sign out. WCAG 1.1.1 and 4.1.2.

**Fix.** Add `alt=""` to AvatarPrimitive.Image at misc.tsx:27 (the avatar is decorative once the button is named) and add `aria-label={`Account menu for ${user.name ?? user.email}`}` to the button at shell.tsx:325. Do the same for the brand switcher button at shell.tsx:209 if its truncated text ever becomes ambiguous.

### P1 — Repeating editor rows repeat identical labels with no association, making offerings setup unusable non-visually

`apps/web/src/app/app/b/[brandId]/setup/offerings-editor.tsx:155`

**What the code does.** Each offering row (lines 152-224) renders `<Label>Name</Label>` + Input, `<Label>Category</Label>` + Select, `<Label>Price from (₹)</Label>` + Input, `<Label>Price to (₹)</Label>` + Input, `<Label>What a customer gets (optional)</Label>` + Textarea — none associated. salon/setup.tsx:99-137 is worse: the service rows have no Labels at all, only placeholders ("Service name", "₹ from", "₹ to"), and the category `<Select>` at line 106 has neither placeholder nor label so it has no accessible name of any kind.

**What the owner experiences.** The page copy says "Add at least three offerings with real prices. Prices are what make attributed revenue meaningful" — this screen gates the value of the entire product. A screen-reader user navigating five identical unlabelled controls per row, repeated across rows, has no way to know which row or which field they are in. They cannot complete setup, so they never get to trends, ideas or revenue. Note that a naive fix of hard-coded `id="name"` would produce duplicate ids across rows and be equally broken.

**Fix.** Use `React.useId()` per row (or `${rowId}-name`, `${rowId}-price-min`) so each control gets a unique id, and pass matching `htmlFor`. Wrap each row in `<fieldset>` with a `<legend className="sr-only">{`Offering ${i + 1}`}</legend>` so the row context is announced. In salon/setup.tsx:99-137, add real labels (visually hidden if the design needs the compact grid) rather than relying on placeholders — placeholders vanish on input and are not a substitute for a label.

### P1 — Calendar month grid signals post status with a coloured dot and nothing else

`apps/web/src/app/app/b/[brandId]/calendar/calendar-view.tsx:175`

**What the code does.** Each item in the month grid renders `<span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[i.status])} /><span className="truncate">{i.title}</span>` — a 6px dot whose colour comes from the DOT map at lines 42-50 (NEEDS_APPROVAL amber, APPROVED emerald, FAILED red, PUBLISHED violet) plus the title. No text status, no aria-label, no title attribute carrying the status. The legend at lines 127-134 maps colours to names but requires visually matching a 8px swatch. The list view at line 197 gets this right — it pairs the dot with `<StatusBadge status={i.status} />` which renders the label as text.

**What the owner experiences.** The calendar is where the owner checks "what is going out and did anything break". In month view a failed publish (red) and an approved post (green) are the same 6px dot to a screen-reader user, who hears only the title, and are easily confused by the ~8% of Indian men with red-green colour vision deficiency. The owner may not notice a FAILED post at all. WCAG 1.4.1 Use of Colour.

**Fix.** Add the status to the accessible name on the Link at calendar-view.tsx:169: `aria-label={`${i.title} — ${labelize(i.status)}`}`, and either replace the dot with a small distinct glyph per status or append `<span className="sr-only">{labelize(i.status)}</span>` next to it. The list view's StatusBadge pattern is the right model.

### P2 — No prefers-reduced-motion handling anywhere in the app

`apps/web/src/app/globals.css:113`

**What the code does.** globals.css is 116 lines and ends with `.swipe-card { touch-action: pan-y; user-select: none; }`. Grep for `reduced-motion`, `motion-safe` and `motion-reduce` across apps/web/src (both .tsx and .css) returns zero hits. Meanwhile the app animates: dialog overlay and content fade+zoom (dialog.tsx:16, :20), dropdown fade+zoom (dropdown-menu.tsx:17), tooltip fade+zoom (tooltip.tsx:18), Skeleton pulse (misc.tsx:71), button spinner (button.tsx:55), onboarding pulse (wizard.tsx:267), blitz "Generating…" pulse (blitz.tsx:551), and the Blitz swipe card which applies a live `translate(...) rotate(...)` transform plus a 200ms transition (blitz.tsx:262-269).

**What the owner experiences.** A user with vestibular sensitivity who has set Reduce Motion on their phone still gets zooming dialogs and a card that translates and rotates under their finger on the Blitz screen — the screen they are meant to use daily. WCAG 2.3.3 (AAA) but a cheap and standard courtesy.

**Fix.** Append to globals.css: `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }`. In blitz.tsx, additionally gate the drag transform behind a `useReducedMotion`-style media query check so the swipe card snaps rather than rotates — the approve/reject buttons at lines 329-369 already provide the full non-drag path.

### P2 — Approving an idea silently swaps the card with no announcement of what is now on screen

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:262`

**What the code does.** `const current = proposed[0]` (line 116) drives the card at lines 262-374. After `decide()` succeeds, `setOpps` removes the item from PROPOSED and the card re-renders in place with entirely new content — new hook `<h2>` at line 298, new concept, new "Why this recommendation" panel at lines 377-416. Focus remains on the Approve button, which is correct, but there is no `aria-live` region and no heading focus move. The only announcement is the sonner toast at line 133, which says "Approved — generating a cheap preview" and nothing about the next idea.

**What the owner experiences.** A screen-reader user approves an idea, hears the toast, and has no idea that a completely different idea is now under the same Approve button. To find out what they are about to approve next they must navigate backwards through the card by hand after every single decision — turning a fast triage flow into a slog, with a real risk of blind-approving an idea they never heard.

**Fix.** Wrap the card region in `<div aria-live="polite" aria-atomic="false">` keyed so only the hook and count are announced, or add a visually hidden `role="status"` element that updates after each decision with e.g. `Next idea: "{current.hook}". {proposed.length - 1} remaining.` The counter text already exists at line 372, it just is not announced.

### P2 — Trend search and filter selects have no labels, only placeholders and default option text

`apps/web/src/app/app/b/[brandId]/trends/toolbar.tsx:84`

**What the code does.** `<Input name="q" defaultValue={current.q} placeholder="Search trends" className="w-56 pl-8" />` — placeholder only, no label, and the decorative Search icon at line 83 is `pointer-events-none` with no text. The four filter selects at lines 91, 103, 112 and 123 have no label and no aria-label; their accessible name falls back to nothing, so a screen reader announces "combo box, All statuses" with no indication of what the axis is. Same in studio/filters.tsx:22/34/46 and analytics/filters.tsx:22/32/41/51.

**What the owner experiences.** A placeholder is not a label — it disappears the moment the owner types, so someone who has entered a query and tabbed away has no way to recall what the box is for, and voice-control users cannot say "click Search trends". The selects are worse: "All platforms" and "All languages" are values, not names, so the user hears the current value with no idea what it controls.

**Fix.** Add `aria-label="Search trends"` to the input at toolbar.tsx:84 and an `aria-label` to each Select ("Filter by status", "Filter by platform", "Filter by language", "Sort order"), and the same in studio/filters.tsx and analytics/filters.tsx. If the Field wrapper from the P0 fix lands, use visually hidden labels instead for consistency.

### P2 — Charts have no text alternative for screen readers

`apps/web/src/components/app/charts.tsx:37`

**What the code does.** TimelineChart (lines 36-73) and BarsChart (lines 100-110) render a Recharts `ResponsiveContainer` with no `role="img"`, no `aria-label`, no `<title>`/`<desc>` in the SVG, and no accompanying data table. The empty states at lines 30-35 and 91-99 are text, so only the populated case is affected. TimelineChart is the main "Views, leads and revenue" panel on the brand dashboard (apps/web/src/app/app/b/[brandId]/page.tsx:129-136).

**What the owner experiences.** "Did it make money" is one of the five questions the owner cares about, and the chart answering it is an empty region to a screen reader. Mitigating factor: the five StatCards directly above it (page.tsx:85-116) carry the same headline numbers as text, so the information is not entirely lost — which is why this is P2 rather than P1.

**Fix.** Give each chart wrapper `role="img"` with an `aria-label` summarising the trend (e.g. `Views, leads and revenue over the last 30 days: ${formatNumber(c.views)} views, ${c.leads} leads, ${formatInr(c.revenue)} revenue`), or render a visually hidden `<table>` of the same series data beneath it. Recharts 3.x also supports `accessibilityLayer` on the chart root for keyboard data-point traversal — worth enabling.

### P2 — Regenerate and disconnect buttons rely on title alone for their accessible name

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:324`

**What the code does.** `<Button variant="outline" size="icon" title="Regenerate hook" …><RefreshCw /></Button>` at lines 321-338, and the same shape at line 354 (`title="Regenerate caption"`), integrations/actions.tsx:95 (`title="Disconnect"`) and salon/setup.tsx:149 (`title="Popular services are featured first in content"`). `title` does serve as an accessible-name fallback under the accname spec, so these are named — unlike the P1 finding above — but it is the weakest tier.

**What the owner experiences.** The title tooltip never appears on keyboard focus (only hover), so a sighted keyboard user tabbing to the icon next to the Hook field has no idea it regenerates the hook and may spend a credit finding out. Some AT and most voice-control software handle title inconsistently.

**Fix.** Add `aria-label` alongside (or instead of) title on each: `aria-label="Regenerate hook"`, `aria-label="Regenerate caption"`, `aria-label="Disconnect account"`. Keep title for the mouse tooltip if desired, but do not let it be the only name.

---

## Production E2E parity

`P0 3 · P1 2 · P2 1`

The switch described in the brief has already been made in the working tree but is not yet committed: `playwright.config.ts:27-30` now boots `node apps/web/.next/standalone/apps/web/server.js` instead of `next start` (the committed version at HEAD still ran `APP_ENV=development pnpm --filter @growthos/web start`). The core choice is right and the two hardest parity traps are already handled — `APP_ENV=development` overrides the standalone server's hard-coded `NODE_ENV=production` for every boot guard (`packages/shared/src/env-guards.ts:12-22`, `packages/integrations/src/security/crypto.ts:10-13`), and `workspaceRoot()` already walks 12 levels to survive `process.chdir` (`packages/integrations/src/storage/index.ts:234-256`). But the change is not finished: the standalone bundle is genuinely missing the ffmpeg binary, so the render step the E2E suite asserts on will now fail — and it fails the same way in the Docker image that ships. The supporting scripts (`scripts/verify-e2e.sh`) still describe and guard the old `next start` world, and no worker process is needed (correctly) but `pnpm doctor` tells the operator otherwise.

### P0 — The standalone bundle does not contain the ffmpeg binary — video rendering is broken in the deployed artifact, and the E2E render test will now fail

`apps/web/next.config.ts:14`

**What the code does.** `serverExternalPackages` lists `ffmpeg-static` (apps/web/next.config.ts:14-21), so Next traces only its JS. Verified in the built bundle: `apps/web/.next/standalone/node_modules/.pnpm/ffmpeg-static@5.3.0/node_modules/ffmpeg-static/` contains ONLY `index.js` (1152 B) and `package.json` — the real package at `node_modules/.pnpm/ffmpeg-static@5.3.0/node_modules/ffmpeg-static/` contains a 45,568,216-byte `ffmpeg` executable that was NOT traced. `apps/web/.next/standalone/apps/web/node_modules/ffmpeg-static` is a symlink to `../../../node_modules/.pnpm/...`, i.e. into the standalone-internal store, so resolution never reaches the real one. Running the bundle's own `index.js` returns `/Users/rajakumar/track/apps/web/.next/standalone/node_modules/.pnpm/ffmpeg-static@5.3.0/node_modules/ffmpeg-static/ffmpeg` with `fs.existsSync(...) === false`. `resolveFfmpeg()` (packages/rendering/src/ffmpeg.ts:11-22) returns that non-existent path and memoises it; `.env:33` has `FFMPEG_PATH=` (empty), so there is no override. `packages/core/src/content/generation.ts:481-483` then throws `"ffmpeg is not available; install ffmpeg-static or set FFMPEG_PATH"` — and it always reaches that branch under `AI_PROVIDER=mock`, because the generative provider returns a placeholder so `videoBytes` stays empty (generation.ts:475-480). `e2e/tests/critical-path.spec.ts:92-94` clicks `render-final` and asserts "Final creative rendered". Under `next start` the same require resolved into the real `node_modules`, which is why this has never been caught. The Dockerfile has the same hole: apt installs only `openssl ca-certificates` (Dockerfile:10-12), no `FFMPEG_PATH` is set, and CMD runs this exact bundle (Dockerfile:44).

**What the owner experiences.** The salon owner taps "Render final" and gets an error instead of a Reel — in production, on the shipped Docker image, for every single video. The whole product is "generate Reels"; this is the one step that must work. Worse, it is invisible today: `next start` masks it locally and in CI, so the team believes rendering is verified when nothing has ever exercised the artifact that actually runs.

**Fix.** Add file-tracing includes so the binary ships with the bundle. In `apps/web/next.config.ts`, alongside `outputFileTracingRoot`:

```ts
outputFileTracingIncludes: {
  "/**": ["../../node_modules/.pnpm/ffmpeg-static@*/node_modules/ffmpeg-static/ffmpeg"],
},
```

(paths are relative to `outputFileTracingRoot`; verify after `pnpm build` that `apps/web/.next/standalone/node_modules/.pnpm/ffmpeg-static@5.3.0/node_modules/ffmpeg-static/ffmpeg` exists and is executable — `next build` does not always preserve the +x bit, so `chmod 755` it in `apps/web/scripts/copy-standalone-assets.mjs` if not). Then extend `copy-standalone-assets.mjs` with a hard assertion that fails the build if the binary is missing or non-executable, in the same style as its existing standalone-missing check at lines 16-19 — this is exactly the class of "boots happily and then 404s/ENOENTs" failure that file already exists to prevent. Belt-and-braces for the container: add `ffmpeg` to the `apt-get install` line in Dockerfile:11 and let `resolveFfmpeg()`'s final `"ffmpeg"` fallback (ffmpeg.ts:20-21) find it on PATH. Do not fix this by setting `FFMPEG_PATH` in `playwright.config.ts` — that would paper over the production defect the standalone switch was supposed to expose.

### P0 — Plan: finish the Playwright-against-standalone switch (command, env, build gate, reuse, guard)

`playwright.config.ts:16`

**What the code does.** The working tree already replaced `command: "APP_ENV=development pnpm --filter @growthos/web start"` (HEAD) with a preflight + `node apps/web/.next/standalone/apps/web/server.js` (playwright.config.ts:27-30), env `PORT/APP_ENV/JOB_DRIVER/AI_PROVIDER/DEMO_MODE/APP_URL` (34-43), `url: ${baseURL}/api/health` (31), `reuseExistingServer: !process.env.CI` (33). The change is uncommitted (`git diff HEAD -- playwright.config.ts`) and its supporting scripts still target `next start`.

**What the owner experiences.** Half-landed, this is worse than either end state: the config claims to test the shipped artifact while `scripts/verify-e2e.sh` still validates and guards the `next start` world, so a broken or half-copied bundle is silently accepted and the owner-facing failures (unstyled pages, dead chunks, failed renders) surface as flaky-looking test noise rather than as the production defects they are.

**Fix.** 1) COMMAND — keep the two-part command but pin `cwd` so the relative path in the preflight cannot drift (Playwright defaults `webServer.cwd` to the config file's directory, which is load-bearing here):
```ts
cwd: __dirname,
command:
  "node -e \"const f=require('fs'),p='apps/web/.next/standalone/apps/web';" +
  "const id=f.existsSync('apps/web/.next/BUILD_ID')&&f.readFileSync('apps/web/.next/BUILD_ID','utf8').trim();" +
  "if(!f.existsSync(p+'/server.js')||!id||!f.existsSync(p+'/.next/static/'+id))" +
  "{console.error('\\nStandalone bundle missing or stale. Run: pnpm build\\n');process.exit(1)}\" && " +
  "node apps/web/.next/standalone/apps/web/server.js",
```
The BUILD_ID check matters because `next build` writes `server.js` but the static tree is copied by a SEPARATE step (`apps/web/package.json:7` → `copy-standalone-assets.mjs`); checking only `server.js` accepts a build that 404s every chunk.

2) ENV — `PORT: String(port)` (standalone reads it at server.js:8); `APP_ENV: "development"` is REQUIRED and correct — `server.js:5` *assigns* `process.env.NODE_ENV = 'production'` (unlike `next start`, which only defaults it), and `APP_ENV` is what every guard actually reads first (`packages/shared/src/env-guards.ts:12-22`, `packages/integrations/src/security/crypto.ts:10-13`), so this keeps `assertBootConfig` (apps/web/src/instrumentation.ts:11) from blocking on "DEMO_MODE in production" / "local storage in production" / "inline jobs in production" (packages/shared/src/config.ts:257-276). `JOB_DRIVER: "inline"`, `AI_PROVIDER: "mock"`, `DEMO_MODE: "true"`, `APP_URL: baseURL` are all still needed — `APP_URL` in particular drives both the visitor-cookie `secure` flag (apps/web/src/app/r/[code]/route.ts:15) and the LocalStorageDriver's public URL base (packages/integrations/src/storage/index.ts:269), and must match the E2E port. ADD `HOSTNAME: "127.0.0.1"`: `server.js:9` is `process.env.HOSTNAME || '0.0.0.0'`, and Playwright merges `process.env` into the child — inside any container (Docker, devcontainer, some CI images) `HOSTNAME` is set to the container id, the bind fails or binds to an unreachable interface, and the only symptom is a 180 s wait on `/api/health`. `next start` never read that variable.

3) BUILD FIRST — `pnpm build` (root package.json:13) = prisma generate + `next build && node scripts/copy-standalone-assets.mjs`. Both halves are mandatory; the preflight above enforces it. The DB must also be migrated and seeded — every spec calls `demoLogin` (e2e/tests/helpers.ts:3-10) and the suites assert on seeded brands by name (e2e/tests/salon-pilot.spec.ts:12-20, pilot-activation.spec.ts:23). CI does this (ci.yml:118-119); `verify-e2e.sh` does not and should.

4) REUSE — change `reuseExistingServer: !process.env.CI` to `reuseExistingServer: false`. The stale-chunk trap that `verify-e2e.sh:32-35` describes exists ONLY because reuse is enabled, and reuse buys nothing against a standalone bundle: it is a static artifact that must be rebuilt anyway, so there is no dev-server warm start to preserve. `E2E_BASE_URL` (playwright.config.ts:4,16) remains the deliberate escape hatch for "point at an already-running server".

5) STALE GUARD — with reuse off, `scripts/verify-e2e.sh:36-45` becomes a courtesy port-clear rather than a correctness requirement, but it must stop failing open: after the 30 s wait it currently falls through silently, so escalate and hard-fail:
```sh
for _ in $(seq 1 15); do lsof -ti:"$E2E_PORT" >/dev/null 2>&1 || break; sleep 1; done
if lsof -ti:"$E2E_PORT" >/dev/null 2>&1; then kill -9 $(lsof -ti:"$E2E_PORT") 2>/dev/null || true; sleep 2; fi
lsof -ti:"$E2E_PORT" >/dev/null 2>&1 && { echo "port $E2E_PORT still held; refusing to run"; exit 1; }
```
Plain `kill` (SIGTERM) is correct for the standalone server — Next registers a graceful `SIGINT`/`SIGTERM` cleanup that is NOT dev-gated (next/dist/server/lib/start-server.js:363-366), so Playwright's own teardown also releases the port cleanly.

6) WORKER — no worker process is needed, and the existing comment at `scripts/verify-e2e.sh:12-13` is correct. `jobDriver()` returns `"inline"` unless `JOB_DRIVER === "bullmq" && REDIS_URL` (packages/jobs/src/service.ts:10-14), and `enqueueJob` dispatches inline via `setImmediate`/`await` inside the web process (service.ts:69-76). Playwright's `JOB_DRIVER: "inline"` is set in `process.env` before Next's dotenv load, and dotenv does not overwrite existing vars, so the local `.env`'s `REDIS_URL` + `JOB_DRIVER` cannot re-enable bullmq. The consequence to be aware of: inline jobs now run inside the *traced* standalone process, not a full `node_modules` — which is precisely how finding #1 becomes reachable.

7) READINESS — `/api/health` returns 503 when Postgres is unreachable (apps/web/src/app/api/health/route.ts:15). Playwright will keep polling and fail at the 180 s timeout with no explanation; `/api/health/live` would be a better readiness probe (it is what the Dockerfile HEALTHCHECK uses, Dockerfile:43), with the DB checked up front by `pnpm doctor` (verify-e2e.sh:19).

### P0 — verify-e2e.sh's build gate checks the wrong artifact and accepts a half-built standalone bundle

`scripts/verify-e2e.sh:23`

**What the code does.** `if [ ! -d apps/web/.next ] || [ ! -f apps/web/.next/BUILD_ID ]; then ... pnpm build; else echo "using existing build"; fi` (scripts/verify-e2e.sh:23-28). `next build` writes `.next/BUILD_ID` AND `.next/standalone/apps/web/server.js`, but the static tree is copied by a separate command chained with `&&` in `apps/web/package.json:7` (`next build && node scripts/copy-standalone-assets.mjs`), which copies `.next/static` and `public` into the bundle (copy-standalone-assets.mjs:21-32). An interrupted build, a `next build` run directly, or any build predating `output: "standalone"` leaves `BUILD_ID` present and the gate says "using existing build". Line 8 of the same file still documents step 3 as "the full Playwright suite against `next start`".

**What the owner experiences.** The suite then boots a server whose every CSS and JS chunk 404s. Twenty-plus tests fail with "Loading chunk N failed" / invisible-element timeouts — the exact failure mode the script's own comment at lines 32-35 was written to prevent — and the team burns an afternoon on what looks like flakiness before finding the missing copy step. It also breaks the guarantee `verify:full` exists to make: that what was tested is what will ship.

**Fix.** Replace the gate with one that validates the shipped artifact, not `.next`:
```sh
BUNDLE=apps/web/.next/standalone/apps/web
BUILD_ID=$( [ -f apps/web/.next/BUILD_ID ] && cat apps/web/.next/BUILD_ID || echo "" )
if [ ! -f "$BUNDLE/server.js" ] || [ -z "$BUILD_ID" ] || [ ! -d "$BUNDLE/.next/static/$BUILD_ID" ]; then
  echo "no complete standalone bundle — building"
  pnpm build
else
  echo "using existing standalone bundle (BUILD_ID $BUILD_ID)"
fi
```
Also fix the stale comment at line 8 (`next start` → "the standalone server, the artefact production runs"), and add a `pnpm db:seed` step before `pnpm test:e2e` to match CI (.github/workflows/ci.yml:118-119) — every spec depends on seeded demo brands via `demoLogin` (e2e/tests/helpers.ts:3-10).

### P1 — CI's `NODE_ENV: development` for the E2E job is silently discarded by the standalone server, and `AUTH_TRUST_HOST` is absent

`.github/workflows/ci.yml:107`

**What the code does.** The e2e job sets `APP_ENV: development` / `NODE_ENV: development` (.github/workflows/ci.yml:105-108). The standalone entrypoint hard-assigns `process.env.NODE_ENV = 'production'` at `apps/web/.next/standalone/apps/web/server.js:5`, unconditionally — `next start` only *defaulted* NODE_ENV and so preserved CI's value. Nothing safety-critical breaks today because every guard prefers APP_ENV (packages/shared/src/env-guards.ts:12-22, packages/integrations/src/security/crypto.ts:10-13) and Auth.js is pinned with `trustHost: true` (apps/web/src/lib/auth.config.ts:7), which is what prevents the classic `UntrustedHost` failure now that NODE_ENV is forcibly production. But `packages/db/src/client.ts:14` (`NODE_ENV !== "production"` → global Prisma cache) does flip.

**What the owner experiences.** A line in CI that reads like a safety control does nothing. The next engineer who adds a `NODE_ENV`-based branch — or removes `trustHost: true` because 'Auth.js infers it' — will find it works under `next start` locally and dies in CI and production, with no signal pointing at the standalone entrypoint as the cause.

**Fix.** Delete `NODE_ENV: development` from the e2e job env (.github/workflows/ci.yml:107) and leave only `APP_ENV: development`; add a one-line comment saying the standalone entrypoint owns NODE_ENV and APP_ENV is the only lever. Add `AUTH_TRUST_HOST: "true"` to the workflow-level env (ci.yml:15-24) so CI does not depend solely on the `trustHost: true` literal in auth.config.ts:7 surviving a refactor. Mirror the same note in docs/DEPLOYMENT.md:40-42, which currently explains the APP_ENV rule in terms of `next start`.

### P1 — The standalone bundle carries a build-time snapshot of `.env`, so E2E env changes silently do not take effect until a rebuild

`playwright.config.ts:34`

**What the code does.** Next's `writeStandaloneDirectory(..., loadedEnvFiles, ...)` (next/dist/build/index.js:258) copies loaded env files into the bundle. Verified in the tree: `apps/web/.next/standalone/.env` is a real 2867-byte file (identical in size to the repo-root `.env`), and `apps/web/.next/standalone/apps/web/.env` is a symlink to it, both dated with the build. Next then loads env from the standalone dir at boot. Playwright's `env` block (playwright.config.ts:34-43) still wins for the six vars it names, because it is in `process.env` before dotenv runs and dotenv does not overwrite — but every other variable (DATABASE_URL, AUTH_SECRET, STORAGE_DRIVER, S3_*, REDIS_URL, TOKEN_ENCRYPTION_KEY, DEMO_EMAIL/DEMO_PASSWORD — all set in `.env`) is frozen at build time. Under `next start` a server restart picked up `.env` edits.

**What the owner experiences.** An engineer points `DATABASE_URL` at a different database, or flips `STORAGE_DRIVER`, re-runs `pnpm test:e2e`, and the suite keeps using the old value with no warning — the failure looks like a test bug, not a stale artifact. It also means `pnpm build` writes developer secrets into `apps/web/.next` (gitignored and dockerignored, so not a leak, but not obvious either).

**Fix.** Document it where it will be read: add a line to the `webServer` comment in playwright.config.ts:19-26 stating that only the vars listed in `env` are live and everything else comes from the `.env` snapshot baked at build time, so any `.env` change requires `pnpm build` before `pnpm test:e2e`. If you want the stronger guarantee, add `.env` to `.gitignore`-style exclusion from tracing via `outputFileTracingExcludes` and make CI's env the only source, matching the Docker path where `.dockerignore:6-7` already strips `.env` and `.env.*`.

### P2 — README, `pnpm start`, and `pnpm doctor` still describe the `next start` world

`README.md:219`

**What the code does.** README.md:219 — "E2E needs `pnpm build` first (it uses `next start`)" — no longer true after playwright.config.ts:27-30. README.md:227 — "`pnpm start`  # next start on :3000", and root package.json:14 is `"start": "PORT=3000 pnpm --filter @growthos/web start"` → `apps/web/package.json:8` → `next start`, which Next itself warns is unsupported against `output: "standalone"` (apps/web/next.config.ts:28); the real command is `pnpm start:web` (package.json:34), which is what docs/DEPLOYMENT.md:11 and Dockerfile:44 use. `packages/core/src/scripts/doctor.ts:117` warns "REDIS_URL unset — jobs run inline (fine for unit/integration, not E2E)", contradicting `scripts/verify-e2e.sh:12-13` and `packages/jobs/src/service.ts:10-14` — E2E runs inline by design and needs no Redis and no worker. `pnpm doctor` is the first thing `verify:e2e` runs (verify-e2e.sh:19), so that is the first message an operator sees.

**What the owner experiences.** An engineer reproducing a production bug reaches for the documented `pnpm start`, gets `next start` on a standalone build, and either sees a Next warning they dismiss or hits behaviour that differs from production — reintroducing the exact gap this work closes. And `pnpm doctor` sends them hunting for a Redis instance that E2E does not want.

**Fix.** README.md:219 → "E2E needs `pnpm build` first (it boots the standalone server, the artefact production runs) and a seeded DB." README.md:227 and root package.json:14 → make `pnpm start` an alias for `start:web` (`node apps/web/.next/standalone/apps/web/server.js`) so there is exactly one way to run the app in production mode, and drop `"start": "next start"` from apps/web/package.json:8 or replace it with a message pointing at `pnpm start:web`. doctor.ts:117 → "REDIS_URL unset — jobs run inline in the web process. Fine for unit, integration and E2E; staging/production require JOB_DRIVER=bullmq + a worker."

---

## Navigation and information architecture

`P0 2 · P1 8 · P2 4`

The shell renders one flat sidebar with 12 brand items (Dashboard, Brand Brain, {Vertical} setup, Trends, Competitors, Blitz, Studio, Calendar, Analytics, Leads, Revenue, Integrations) plus 4 workspace items (Brands, Team, Billing & credits, Settings), and two more (Pilot ops, Admin) when the signed-in user is a super-admin — 18 links for a salon owner whose mental model is roughly Home / Ideas / Content / Leads / Performance / Settings. The nav is essentially a map of the implementation: it exposes the Brand Brain model, the trend-ingestion module, the competitor-intel module, the provider/integration layer, and three separate destinations (Dashboard, Analytics, Revenue) that all answer "did it make money" from the same getBrandDashboard call. There is no customer/operator separation at all — apps/web/src/app/admin/layout.tsx:12 wraps the internal admin pages in the very same AppShell, so /admin renders with the customer brand nav and brand switcher, and both pilot-provisioning paths create the salon owner as isSuperAdmin, which puts cross-tenant "Pilot ops" (every pilot salon's revenue, COGS, price/mo and at-risk health) into that owner's sidebar. Naming is the other systemic problem: the daily action the dashboard calls "ideas" is called "Blitz" in the nav, and content is called "Studio", so the two things the owner does every day are the two items they cannot find by name.

### P0 — Pilot salon owners are provisioned as super-admins, so operator-only "Admin" and "Pilot ops" appear in their customer sidebar

`packages/core/src/scripts/realistic-pilot.ts:57`

**What the code does.** realistic-pilot.ts:57 `await prisma.user.update({ where: { id: user.id }, data: { isSuperAdmin: true } });` runs on the user created at line 51-55 as `name: "Pilot Owner"` with a `@salon.in` email; packages/core/src/seed/demo.ts:154 does the same for the demo owner (`isSuperAdmin: true`). shell.tsx:169-200 renders `<Rocket/> Pilot ops` → /admin/pilot and `<ShieldCheck/> Admin` → /admin for exactly that flag. apps/web/src/app/admin/pilot/page.tsx:119-133 then renders a table of every enrolled salon with columns Salon / Clicks / Leads / Paid / Revenue / Premium s / COGS / Health, and line 141 links each competitor salon's dashboard, plus `{formatInr(r.priceInr)}/mo` per salon at line 145.

**What the owner experiences.** The Mumbai salon owner opens the app and sees two menu items they cannot interpret, one of which shows every other pilot salon's revenue, cost-of-goods and what each is paying per month, and grades their own business as "AT_RISK" in operator language. That is a cross-tenant data exposure and an instant trust loss in the first pilot session.

**Fix.** Never set isSuperAdmin on a tenant owner: drop line 57 of realistic-pilot.ts and demo.ts:154, and create a separate internal operator account for admin surfaces. Additionally make the leak impossible by construction — move admin nav out of the customer shell entirely (see the admin/layout finding) rather than relying on a per-user boolean rendered inside the customer sidebar.

### P0 — Operator/admin pages render inside the customer shell with the customer brand nav and brand switcher

`apps/web/src/app/admin/layout.tsx:12`

**What the code does.** admin/layout.tsx:12-34 returns `<AppShell user={user} orgs={...} brands={...} credits={balance} ai={aiStatus()}>{children}</AppShell>` — the identical component used by apps/web/src/app/app/layout.tsx:13. So /admin and /admin/pilot display the full BRAND_NAV (shell.tsx:62-75), the brand switcher (shell.tsx:206-248) and the credits footer (shell.tsx:263-274). The only signal that you are in an internal surface is a `eyebrow="Internal"` string at admin/page.tsx:48 and admin/pilot/page.tsx:63.

**What the owner experiences.** There is no structural boundary between the product a customer pays for and the operator console. One misconfigured user flag (which is exactly what the pilot scripts do today) is all that stands between the salon owner and the internal cockpit, and an operator working in /admin can accidentally act inside a live tenant because the customer nav and brand switcher are right there.

**Fix.** Give /admin its own minimal layout (its own header, no BRAND_NAV, no brand switcher, no credits footer, a distinct background/color so it is visually unmistakable) and delete the two isSuperAdmin blocks from shell.tsx:169-200 — operators reach /admin by URL or from a separate account menu entry, not from the customer sidebar.

### P1 — The nav calls the daily action "Blitz" while every other screen calls it "ideas", so the primary task is unfindable by name

`apps/web/src/components/app/shell.tsx:68`

**What the code does.** shell.tsx:68 `{ href: "/opportunities", label: "Blitz", icon: Sparkles }`. The dashboard's primary button says `{proposed > 0 ? `${proposed} ideas waiting` : "Get today's ideas"}` (app/b/[brandId]/page.tsx:56) and its empty state says "Nothing scheduled. Approve an idea in Blitz to get started." (page.tsx:207). The destination page is titled "Blitz mode" with the description "Swipe through today's content opportunities… reject with a reason so the recommender learns" (opportunities/page.tsx:28-29), and the route itself is /opportunities. Four different names — Blitz, ideas, opportunities, recommender — for one thing.

**What the owner experiences.** A salon owner told "check your ideas every morning" scans the sidebar for "Ideas", does not find it, and cannot connect "Blitz" to anything. "Blitz" is not a word an Indian SMB owner maps onto content suggestions, and "the recommender learns" is engineer copy on the screen they are supposed to use daily.

**Fix.** Rename the nav item and the page to "Today's ideas" (or "Ideas") and use that one word everywhere — nav label, page title, dashboard CTA, empty states. Rewrite opportunities/page.tsx:29 to owner language: "Today's ideas for your salon. Approve one and we'll make the Reel; skip it and tell us why so tomorrow's ideas fit better."

### P1 — Twelve flat brand nav items expose implementation modules the owner has no job for

`apps/web/src/components/app/shell.tsx:62`

**What the code does.** BRAND_NAV (shell.tsx:62-75) is a flat, ungrouped list: Dashboard, Brand Brain (/brain), {Vertical} setup (/setup), Trends (/trends), Competitors (/competitors), Blitz (/opportunities), Studio (/studio), Calendar (/calendar), Analytics (/analytics), Leads (/leads), Revenue (/revenue), Integrations (/integrations). Rendered as one <ul> with no section headings (shell.tsx:120-145). Order puts two configuration screens (Brand Brain, setup) at positions 2 and 3, above the two daily-use screens (Blitz at 6, Studio at 7).

**What the owner experiences.** Against the target of Home / Ideas / Content / Leads / Performance / Settings, this is double the items with the two most-used ones buried in the middle. The owner has to read and reject 10 labels every time they want to do the one thing they came for, and standalone Trends/Competitors/Brand Brain are internal machinery — the owner does not have a job called "look at trends", they have a job called "post something that gets bookings".

**Fix.** Collapse to six: Home (/), Ideas (/opportunities), Content (/studio, with Calendar as a view toggle inside it), Leads (/leads), Performance (merged Analytics+Revenue), Settings (a brand settings page that tabs over Setup, Brand Brain and Integrations). Surface Trends and Competitors as evidence *inside* an idea card ("why we're recommending this") rather than as destinations.

### P1 — Dashboard, Analytics and Revenue are three nav destinations answering the same question from the same data

`apps/web/src/components/app/shell.tsx:71`

**What the code does.** shell.tsx:63, 71 and 73 give Dashboard, Analytics and Revenue their own nav slots. app/b/[brandId]/page.tsx:33 and analytics/page.tsx:34 both call `getBrandDashboard`; page.tsx:84-117 renders StatCards for Content approval rate / Approved → published / Leads per published post / Revenue per published post / Content ROI, and analytics/page.tsx:50-71 renders Approval rate / Approved → published / Leads per post / Content ROI — the same four. Both render `TimelineChart` (page.tsx:129, analytics/page.tsx:88) and both render a "Top content" list (page.tsx:166, analytics/page.tsx:155). revenue/page.tsx:52-77 then adds a third revenue view (Attributed revenue 90d, Unattributed, Revenue events, Sources).

**What the owner experiences.** The owner asks "did my Reel make money" and the nav offers three plausible answers with different numbers over different windows (30d on the dashboard, a `days` filter on Analytics, 90d on Revenue). When the three disagree the owner cannot tell which is true, and the safest interpretation — "the app is guessing" — is the one that kills the pilot.

**Fix.** Merge into one "Performance" destination with a single date range applied consistently, revenue as its headline section, and the diagnostic breakdowns (formats/languages/hooks/cost) below the fold. Make Home a genuine home — what to do now, what happened to the last post — not a fifth copy of the same five stat cards.

### P1 — The setup nav item never highlights for the salon pilot because /setup redirects to /salon, which is not in the nav

`apps/web/src/components/app/shell.tsx:127`

**What the code does.** shell.tsx:65 declares `{ href: "/setup", label: "__SETUP__" }` and shell.tsx:127 computes active state as `pathname.startsWith(href)`. But app/b/[brandId]/setup/page.tsx:22 does `if (profile.vertical.key === "SALON") redirect(`/app/b/${brandId}/salon`)`, and /app/b/[brandId]/salon/page.tsx exists as a real route with its own editor. No BRAND_NAV entry matches /salon, so on the pilot's own setup screen no sidebar item is highlighted at all.

**What the owner experiences.** The salon owner clicks "Salon setup", the URL changes to a page that no menu item points at, and the sidebar goes blank of any selection. On a phone, where the drawer closes on click (shell.tsx:132), the only orientation cue left is the page title. This is the screen they revisit most during onboarding to fix prices and their WhatsApp number.

**Fix.** Point the nav item straight at the vertical's real route (resolve href from the vertical pack the same way `verticalLabels` resolves the label), or match active state against both paths. Longer term, drop the redirect and render the vertical-specific editor at /setup so there is one URL per nav item.

### P1 — Phone navigation is a hamburger drawer holding all 16-18 links in a scrolling list, with no bottom tabs and no page title in the header

`apps/web/src/components/app/shell.tsx:277`

**What the code does.** The sidebar is `hidden … lg:flex` (shell.tsx:252). Below lg the only entry point is the Menu button at shell.tsx:295-303, opening a 288px drawer (shell.tsx:280) containing the same `nav` element, which is `overflow-y-auto` (shell.tsx:114) because 12 brand + 4 org + up to 2 admin items do not fit. The mobile header row shows only `{activeBrand?.name ?? org?.name}` (shell.tsx:304-306) — no page title, no primary action, and the AI pill is `hidden … sm:flex` (shell.tsx:313).

**What the owner experiences.** The stated primary device is a phone, and every single navigation costs tap-menu → scroll → find-among-18 → tap. The owner also loses their place: the mobile header never says which screen they are on. Nothing about the daily loop (see today's ideas, approve, check leads) is one tap away.

**Fix.** Add a fixed bottom tab bar on small screens with the four things an owner does daily — Home, Ideas, Content, Leads — and move everything else behind a "More" tab. Put the current page title in the mobile header next to the brand name.

### P1 — "Integrations" is a nav destination whose page talks about .env keys, mock providers and state machines

`apps/web/src/app/app/b/[brandId]/integrations/page.tsx:51`

**What the code does.** shell.tsx:74 puts `{ href: "/integrations", label: "Integrations", icon: Plug }` in the owner's nav. integrations/page.tsx:51-52 renders the description "Everything works in mock mode without credentials. Add keys in .env to switch a provider to live — same interface, same state machine." and line 58-60 says "Facebook and LinkedIn publishers are architected for V1.1." The page also reads `process.env.META_APP_ID` / `YOUTUBE_CLIENT_ID` (lines 46-47) and surfaces provider names from `getWhatsAppProvider().name` / `getBillingProvider().name` (lines 44-45).

**What the owner experiences.** This is the screen where the owner connects their Instagram and WhatsApp — a task they must complete for the product to work at all — and the first sentence they read is about .env files and state machines. They will assume the page is not for them and stop, leaving the pilot unconnected.

**Fix.** Rename to "Connect your accounts" and rewrite the copy for the owner: what to connect, why it matters ("so we can post for you and count WhatsApp bookings"), and what is not connected yet. Move provider names, mock/live state and env detection to the admin console, which already reports them (admin/page.tsx:81-96).

### P1 — Account nav is agency-shaped (Brands, Team) for a single-salon owner, and the available org.type is never used to adapt it

`apps/web/src/components/app/shell.tsx:77`

**What the code does.** ORG_NAV (shell.tsx:77-82) is fixed: Brands, Team, Billing & credits, Settings. `ShellOrg` carries `type: string` (shell.tsx:59) and the layouts pass it (app/layout.tsx:19, admin/layout.tsx:19), but shell.tsx uses only `const org = orgs[0]` (line 111) — grep shows no other `org.` usage, so type is dead in the shell. app/brands/page.tsx:20 describes the Brands page as "Every client or business you manage gets its own Brand Brain…", and app/team/page.tsx renders member/invite/role management.

**What the owner experiences.** A one-location salon owner sees a "Brands" list containing exactly one row and a "Team" page for inviting editors and reviewers they do not have. It reads as software built for an agency, which makes the owner doubt it was built for them — and it adds two more items to an already overloaded menu.

**Fix.** Branch ORG_NAV on the org type that is already plumbed into the shell: for a BRAND/SMB org show only Billing and Settings (brand switching stays in the switcher, which already has "Add a brand" at shell.tsx:243); show Brands and Team only for AGENCY orgs or when brands.length > 1 / members.length > 1.

### P1 — There is no brand-level Settings; the owner's own business details are split across three unrelated nav items

`apps/web/src/components/app/shell.tsx:64`

**What the code does.** Brand-scoped configuration lives in three separate nav destinations: Brand Brain (shell.tsx:64 → /brain, brain/page.tsx:21 "Shared context for every trend score, hook, script, caption and localization"), {Vertical} setup (shell.tsx:65 → /setup → /salon, service menu, prices, booking number), and Integrations (shell.tsx:74 → connected accounts and WhatsApp). The only item literally called "Settings" is org-level (shell.tsx:81 → /app/settings, described as "Organization details, timezone and AI safety policies", settings/page.tsx:25-26).

**What the owner experiences.** When the owner wants to change their WhatsApp booking number, add a new service price, or fix how the app describes their salon, there is no "Settings" that contains any of it — they must guess between "Brand Brain" (a term with no real-world meaning), "Salon setup", and "Integrations". Wrong guesses are the most common way an owner concludes the app cannot do something it can do.

**Fix.** Add one brand-level Settings destination with tabs: My business (the vertical setup editor), How we describe you (Brand Brain, retitled), Connected accounts (Integrations). Keep /app/settings as account settings under the workspace section only.

### P2 — Header status pill shows engineer-facing AI state ("Partial AI") and names the LLM provider in its tooltip

`apps/web/src/components/app/shell.tsx:308`

**What the code does.** shell.tsx:308-322 renders a pill reading `ai.mode === "mock" ? "Demo mode" : ai.mode === "live" ? "Live AI" : "Partial AI"` with a tooltip `AI providers: mock/demo mode (no API keys) · LLM: ${ai.llm}`. `ai.llm` is the raw provider name from packages/ai/src/registry.ts:59 (`s.llm.name`), and `mode` is derived from how many of the five services are mocked (registry.ts:65-66).

**What the owner experiences.** "Partial AI" and "no API keys" mean nothing to a salon owner and imply something is broken. It is also the most persistent chrome on the screen, so whatever anxiety it creates is permanent.

**Fix.** Show this pill only to super-admins (or only in the admin shell). If the owner needs to know they are looking at demo data, say it in their terms on the affected screen — "Sample data — your real numbers start after your first post" — rather than as a permanent provider-state badge.

### P2 — Brand switcher shows a bare percentage with no label

`apps/web/src/components/app/shell.tsx:239`

**What the code does.** shell.tsx:239 renders `<span className="text-muted-foreground ml-auto text-[10px]">{b.completeness}%</span>` next to each brand name in the dropdown. The value is `brain?.completeness` (app/layout.tsx:28). Nothing in the dropdown says what the percentage measures.

**What the owner experiences.** The owner sees "62%" against their salon's name with no idea whether it is a score, a health rating, or something they are failing at. The dashboard does explain it (page.tsx:68 "Your Brand Brain is {completeness}% complete"), but only when it is under 60 and only on that one screen.

**Fix.** Either drop the number from the switcher or label it in owner terms — "Profile 62% complete" — and make it tappable to the setup screen that fixes it.

### P2 — Sidebar footer shows a raw credit count with no rupee equivalent, unlike the billing page

`apps/web/src/components/app/shell.tsx:263`

**What the code does.** shell.tsx:263-274 renders a persistent footer: `{credits.toLocaleString("en-IN")} credits` plus `{org?.plan}`. The billing page it links to explains the unit — "Platform subscription + generation credits. 1 credit ≈ ₹5." (app/billing/page.tsx:35) and converts consumption to rupees (billing/page.tsx:52 `≈ ${formatInr(b.consumedLast30Days * 5)}`).

**What the owner experiences.** "What will it cost" is one of the owner's five core questions, and the always-visible answer is in an invented unit. "420 credits" is unactionable; the owner cannot tell whether that is a lot, or how many Reels it buys.

**Fix.** Show the rupee equivalent and the practical meaning in the footer — e.g. "₹2,100 left · about 12 more Reels" — using the same 1 credit ≈ ₹5 conversion the billing page already applies.

### P2 — Both admin nav items highlight at once on /admin/pilot

`apps/web/src/components/app/shell.tsx:192`

**What the code does.** The Pilot ops item tests `pathname.startsWith("/admin/pilot")` (shell.tsx:177) and the Admin item tests `pathname.startsWith("/admin")` (shell.tsx:192). On /admin/pilot both predicates are true, so two items render with the active `bg-primary/10 text-primary` style simultaneously.

**What the owner experiences.** Operator-only, so no customer impact — but the ambiguous selection makes the internal console harder to navigate, and the same startsWith pattern is what breaks the setup item for customers.

**Fix.** Use an exact match for parent routes (`pathname === "/admin"`) or order-independent longest-prefix matching, applied to both ORG_NAV and the admin links.

---

## Leads list + mobile booked/paid conversion flow

`P0 2 · P1 8 · P2 3`

The `ConversionFlow` dialog itself is the best-designed mobile form in the app: it defaults the date to today (conversion-flow.tsx:72), pre-fills the amount from the picked offering's price (:73, :119), pre-selects UPI (:76), renders payment methods as 44px tap-chips instead of a select (:343-359), uses `inputMode="tel"`/`inputMode="numeric"` (:239, :283, :334), sizes every control `h-11`, keeps one column, and prints the amount on the commit button ("Mark paid ₹3,000", :386). Counting the happy path: ~4 taps plus one typing burst for the customer's name and phone. The problem is that the typing burst is the whole cost and it is entirely avoidable — the dialog lives in the page header (page.tsx:55) and is not connected to any lead, so the operator retypes a customer who is already on screen, and if the phone string doesn't match byte-for-byte the system silently creates a duplicate lead. Around the dialog, the surface reverts to a desktop CRM: a 9-column horizontally-scrolling table whose only per-row action is a GDPR erase button, attribution jargon as the page's front matter, and — most seriously — the "save without payment" branch tells the owner to come back and mark it paid later, when no screen in the entire web app can do that.

### P0 — "Save booking" without payment is a dead end — nothing in the app can ever mark it paid

`apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:148`

**What the code does.** The unpaid branch (`save(false)`, wired to the "Save booking" button at :303-309) fires the toast: `${labels.conversionSingular} recorded and attributed. Mark it paid once money is collected.` The core layer has exactly the functions to do that — `markConversionPaid` (packages/core/src/conversions.ts:180) and `listUnpaidConversions`, both re-exported from packages/core/src/index.ts:10. But `grep -rn "markConversionPaid|listUnpaidConversions|unpaid" apps/web/` returns zero matches: no page, no component, no API route. There is no /api/brands/[brandId]/conversions/[id]/pay route (apps/web/src/app/api/brands/[brandId]/ has bookings, bookings/lookup, leads, leads/[leadId] only). Meanwhile packages/core/src/attribution.ts:336 flips the lead to `status: "CONVERTED"` the moment the unpaid booking is recorded.

**What the owner experiences.** A salon takes the appointment on Tuesday and the money on Saturday — the single most common Indian salon pattern. The owner correctly taps "Save booking", the app instructs her to mark it paid later, and then there is no button anywhere that does it. The lead shows Status "Converted" with Revenue ₹0 forever. She either learns to lie (always tap "Already paid" up front, which back-dates revenue that hasn't arrived) or the pilot's entire revenue number under-reports. This defeats the product's core promise — "did it make money".

**Fix.** Add an unpaid-conversions surface and route: a `POST /api/brands/[brandId]/conversions/[conversionId]/pay` calling the existing `markConversionPaid`, plus a "Money to collect" strip at the top of the leads page listing conversions with no RevenueEvent. Each row opens the existing PAY step of ConversionFlow (amount pre-filled from `conversion.value`, UPI preselected) so collection is 2 taps. Until that exists, the unpaid branch should not promise a follow-up step it cannot deliver.

### P0 — No way to mark a specific lead booked/paid — the flow is disconnected from the leads list and silently duplicates customers

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:55`

**What the code does.** `ConversionFlow` is rendered once in `PageHeader.actions` with only `brandId`, `offerings` and `labels` — no lead prop (page.tsx:55-63). Its state initialises `customerName: ""`, `phone: ""` (conversion-flow.tsx:69-70), so the operator retypes both. The only per-row action in the table is `LeadErasure` (page.tsx:165-169). Server-side dedup is an exact string match: packages/core/src/conversions.ts:105-116 does `prisma.lead.findFirst({ where: { brandId, OR: [{ phone: input.phone }, { email: input.email.toLowerCase() }] } })`. There is no phone normalisation anywhere — `grep -rn "normalizePhone|e164|phone.replace" packages/shared/src packages/core/src apps/web/src` returns nothing, and the schema stores `phone String?` raw (packages/db/prisma/schema.prisma:1000). The flow's own placeholder is `"98765 43210"` (conversion-flow.tsx:240) while a WhatsApp-sourced lead will hold `+919876543210`.

**What the owner experiences.** The spec's flow is "lead -> mark booked". Today it is "scroll to top -> open a blank form -> retype the name and phone of the person whose row you were just looking at." If she types the phone in a different format — or omits it, which the form allows — the ₹3,000 attaches to a brand-new second lead. Her list now shows the same customer twice: one "New" with ₹0 and all the attribution touches, one "Converted" with ₹3,000 and none. The revenue is recorded but unattributed, so the content that actually earned it gets no credit.

**Fix.** Add a per-row primary action on each lead: `<ConversionFlow brandId lead={{id, name, phone}} .../>` rendered in the row (or in a per-row sheet), pre-filling `customerName`/`phone` from the lead and posting a `leadId` that `recordBrandConversion` uses directly instead of guessing by phone string. Separately, normalise phones to E.164 on write in `createLead` and on lookup in conversions.ts:105-116 so "98765 43210", "9876543210" and "+919876543210" resolve to one lead.

### P1 — Leads list is a 9-column desktop table; on a phone status, revenue and actions are off-screen behind horizontal scroll

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:99`

**What the code does.** The table declares nine `TableHead`s — Lead, Source, Status, First touch, Last touch, Touches, Revenue, Created, actions (page.tsx:100-111) — with no responsive variant. `Table` wraps in `<div className="relative w-full overflow-x-auto">` (apps/web/src/components/ui/table.tsx:6), so on a 390px viewport the row simply scrolls sideways. `TableCell` is `px-3 py-2.5` (table.tsx:59) and the status control inside is `className="h-8 w-32 text-xs"` (actions.tsx:137). Two attribution columns are `max-w-[160px]` each (page.tsx:132, 144). Rough column budget is well over 900px, so on a phone the visible window is Lead + part of Source.

**What the owner experiences.** On the phone the owner actually uses, a lead row shows a name and a truncated source badge. To see whether a customer paid, or to change a status, she has to discover a horizontal swipe inside a vertically-scrolling page — a gesture non-technical users routinely miss. The 32px-tall, 128px-wide status select is also below the 44px touch-target minimum.

**Fix.** Below `sm`, render leads as stacked cards instead of a table: name + phone as the title, a plain-language status pill, revenue on the right, and one full-width primary button ("Mark booked" / "Mark paid"). Keep the 9-column table for `sm:` and up. Reuse the existing `STATUS_TONE` map (apps/web/src/lib/format.ts:55-59, which already has NEW/CONTACTED/QUALIFIED/CONVERTED/LOST entries) for the pill.

### P1 — Attribution internals are the page's front matter, not behind an expander — including raw database enums

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:51`

**What the code does.** The page description is `"Every lead carries its attribution touches — first touch, last touch and the tracking link that brought it in."` (page.tsx:51). Three of nine columns are attribution mechanics: "First touch", "Last touch", "Touches" (page.tsx:105-107). The Touches cell prints raw enum values un-labelized: `l.touches.map((t) => t.touchType).join(" → ")` (page.tsx:157) — TouchType is `VIEW | CLICK | WHATSAPP | FORM | MANUAL` (packages/db/prisma/schema.prisma:1029-1035), so the owner reads literally "CLICK → WHATSAPP". The very same file labelizes `l.source` one cell earlier (page.tsx:123), so this is an inconsistency, not a house style. There is no expander/disclosure anywhere on the page.

**What the owner experiences.** "First touch", "last touch" and "CLICK → WHATSAPP" are marketing-attribution and database vocabulary. A Mumbai salon owner reads them as gibberish occupying the columns where she expected "did she come in" and "how much". The one thing she actually needs from attribution — which Reel brought this person — is buried as a truncated 12px link at `max-w-[160px]` (page.tsx:132).

**Fix.** Lead with the plain answer and hide the mechanism: replace the three columns with one "Came from" column showing the last-touch content title, and move first-touch/touch-chain/tracking-link into a per-row expander labelled "How we know". Rewrite the page description to something like "See who enquired, who booked, and which post brought them." At minimum, apply `labelize()` to `t.touchType` at page.tsx:157 as the file already does at :123.

### P1 — The primary action sits at the very top of the page, above four stacked stat cards — unreachable by thumb from a lead row

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:55`

**What the code does.** `ConversionFlow` and `LeadActions` are passed to `PageHeader.actions` (page.tsx:55-65), which renders them in a `shrink-0 flex-wrap` div that stacks under the title on mobile (apps/web/src/components/app/page-header.tsx:35, `flex-col ... sm:flex-row`). Below them: `<div className="mb-5 grid gap-3 sm:grid-cols-4">` (page.tsx:69) — four `StatCard`s that are single-column on a phone, each ~90px tall (apps/web/src/components/app/stat-card.tsx:21-38) — then `LeadFilters` (page.tsx:89), then the table. The dialog itself is `fixed left-1/2 top-1/2 -translate-y-1/2` (apps/web/src/components/ui/dialog.tsx:20) with `max-h-[92vh] overflow-y-auto` (conversion-flow.tsx:176); there is no sticky footer and no `env(safe-area-inset-bottom)` anywhere in the file.

**What the owner experiences.** At the counter with a customer waiting, the owner scrolls down to find the lead, then must scroll all the way back up past ~400px of stat cards to reach "Mark booked". Inside the dialog, "Already paid" (:316) and "Mark paid ₹X" (:386) are the last elements of a 92vh scroll container centred with a fixed transform — when the numeric keyboard opens for the amount field the commit button is pushed under it, and a centred `fixed` element does not follow the shrunken visual viewport on mobile Safari.

**Fix.** Collapse the four stat cards to a single 2x2 compact strip or a one-line summary on mobile, and make "Mark booked" a sticky bottom-bar action (`fixed bottom-0 inset-x-0 pb-[env(safe-area-inset-bottom)] sm:static`) so it is always thumb-reachable. Inside `DialogContent`, pin the Back/"Mark paid" row with `sticky bottom-0` and a card background so it stays above the keyboard.

### P1 — Changing the offering can silently keep the previous service's price, recording the wrong amount

`apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:114`

**What the code does.** ```
function pickOffering(name: string) {
  const o = offerings.find((x) => x.name === name);
  setF((prev) => ({ ...prev, offeringName: name, amount: o?.priceMin ? String(o.priceMin) : prev.amount }));
}
```
`priceMin` is `number | null` (conversion-flow.tsx:31) and `priceRange` explicitly handles the null case by rendering "—" (:37). So when the owner switches from "Haircut ₹800" to a service with no price set, the option label reads "Bridal Package · —" while the amount field silently continues to show 800. The falsy check also swallows a genuine ₹0 offering.

**What the owner experiences.** The amount field is pre-filled by design, so the owner is trained not to read it. She picks the ₹8,000 bridal package (priced as a range with no min in setup), taps "Already paid", and the button reads "Mark paid ₹800" — a digit she is not looking at. The revenue event is wrong by an order of magnitude, and the pilot's headline attributed-revenue number is wrong with it.

**Fix.** When the picked offering has no `priceMin`, clear the amount (`amount: ""`) rather than inheriting the previous service's price, and disable the save/continue buttons while it is empty. Use `o?.priceMin != null` instead of a truthy check so a legitimately free ₹0 offering also works.

### P1 — reset() carries the previous booking's date and amount into the next customer

`apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:80`

**What the code does.** ```
function reset() {
  setStep("BOOK"); setMatch(null);
  setF({ ...f, reference: "", customerName: "", phone: "", notes: "", paymentReference: "", paymentCollected: false });
}
```
`scheduledFor`, `amount`, `offeringName` and `paymentMethod` are deliberately spread through from the previous entry. `reset()` is the only reset path — called after every successful `save()` (:152) and on dialog close (:168). So the today-default computed once at mount (:72) is never recomputed, and an amount the owner hand-edited (a ₹500 discount, say) persists as the default for the next customer. `paymentCollected` in that reset is dead state — `save()` uses the `withPayment` argument, never `f.paymentCollected` (:137-138).

**What the owner experiences.** Two concrete failures at a busy counter. (1) The owner books a customer for next Saturday, then immediately records a walk-in who paid today — the date field still says next Saturday and she does not re-read a field that was correct a moment ago. (2) She discounts one customer to ₹500, and the next customer's booking silently defaults to ₹500 for the same service. Both write wrong data into the revenue ledger the whole product is judged on.

**Fix.** Reset `scheduledFor` to today's date recomputed at reset time, and reset `amount` to the current offering's `priceMin`, in the same `reset()`. Drop the unused `paymentCollected` field from the form state.

### P1 — Add-lead phone and email fields have no inputMode or type — full alphabetic keyboard for a 10-digit number

`apps/web/src/app/app/b/[brandId]/leads/actions.tsx:82`

**What the code does.** ```
<Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
<Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
```
No `type`, no `inputMode`, no `placeholder`, no `autoComplete` (actions.tsx:82, 86). `Input` passes `type` straight through and defaults to a text field (apps/web/src/components/ui/input.tsx:5-6), and the base height is `h-9` (36px) with no `h-11` override anywhere in this dialog — below the 44px touch minimum. The sibling ConversionFlow does this correctly: `inputMode="tel"` with a `"98765 43210"` placeholder and `h-11` (conversion-flow.tsx:236-241).

**What the owner experiences.** "Add lead" is how a walk-in or a phone enquiry gets captured — the highest-frequency manual entry after bookings. Typing a 10-digit Indian mobile on a QWERTY keyboard requires switching to the numeric layer and back, on 36px targets. It is slower and produces more typos, and since phone is the only dedup key (see the duplicate-lead finding) a typo permanently splits the customer.

**Fix.** Mirror the ConversionFlow treatment: phone gets `inputMode="tel" autoComplete="tel" placeholder="98765 43210" className="h-11"`; email gets `type="email" inputMode="email" autoComplete="email" className="h-11"`. Apply `h-11` to the name field too.

### P1 — Status dropdown is uncontrolled and never reverts — a failed save leaves the wrong status on screen

`apps/web/src/app/app/b/[brandId]/leads/actions.tsx:136`

**What the code does.** ```
<Select className="h-8 w-32 text-xs" defaultValue={status} onChange={async (e) => {
  try { await api(...PATCH...); router.refresh(); }
  catch (err) { toast.error(err instanceof Error ? err.message : "Failed"); }
}}>
```
`defaultValue` makes this uncontrolled, so the DOM keeps whatever the user picked. The catch block only toasts — it never resets the select back to `status`, and `router.refresh()` is inside the try so it does not run on failure. The row is keyed by `l.id` (page.tsx:115), so React preserves the element and the stale selection with it. On a network drop, `api()` rethrows the browser's own `TypeError`, so the toast text is literally "Failed to fetch" / "Load failed" (apps/web/src/lib/fetcher.ts:19-26, and the same pattern in conversion-flow.tsx:155).

**What the owner experiences.** Patchy 4G at a salon counter is the normal case. The owner sets a lead to "Converted", a toast saying "Load failed" flashes for four seconds, and the dropdown keeps showing "Converted" — but the database still says "New". She believes the change stuck. Every downstream number (the Converted stat card at page.tsx:75-82, the analytics qualified/converted counts at packages/core/src/analytics-service.ts:73) disagrees with what she sees, and she has no way to tell which is right.

**Fix.** Make the select controlled with local optimistic state, and on error reset it to the server value before toasting. Replace raw error passthrough with a human message plus a retry — e.g. `"Couldn't save — check your connection and try again"` when `err` is not an `ApiError` — in both this handler and conversion-flow.tsx:155.

### P1 — The Add-lead dialog leads with tracking-code jargon and gives it a first-class field

`apps/web/src/app/app/b/[brandId]/leads/actions.tsx:66`

**What the code does.** The dialog's one and only description is `"Paste the tracking code from the link the customer used (e.g. the 8-letter code after /r/) to attribute it to content."` (actions.tsx:66-69) — it explains nothing about adding a lead. "Tracking code" then gets equal billing with Phone/Email/Source as a labelled field with placeholder `"e.g. k3m9x2pq"` (actions.tsx:99-107). Nothing marks it optional, and there is no expander — every field is flat in one `grid sm:grid-cols-2` (actions.tsx:71). ConversionFlow handles the equivalent field far better: it labels it in the vertical's own words, offers a Find button, and says outright "You can skip this" (conversion-flow.tsx:216-219).

**What the owner experiences.** "/r/", "8-letter code" and "attribute it to content" are developer vocabulary in the first sentence the owner reads. Because the field looks mandatory and is the only thing the dialog explains, she either abandons the form or invents a value. The name is the only genuinely required field (`disabled={!f.name}`, actions.tsx:117) and nothing in the UI says so.

**Fix.** Rewrite the description to what the form does ("Add someone who enquired — a walk-in, a call, or a WhatsApp message."), mark Name as the only required field, and move Tracking code plus Notes behind a collapsed "Link this to a post (optional)" expander with the plain-language hint ConversionFlow already uses.

### P2 — The "today" date default is computed in UTC, so it is yesterday between midnight and 5:30 AM IST

`apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:72`

**What the code does.** `scheduledFor: new Date().toISOString().slice(0, 10)` — `toISOString()` is always UTC. At 00:30 IST on 8 Sep this yields `"2026-09-07"`. The rest of the codebase is timezone-aware and has the tool for this: `formatDate` uses `new TZDate(new Date(d), tz)` with a default of `"Asia/Kolkata"` (apps/web/src/lib/format.ts:5-12), and the leads page reads `ctx.brand.timezone` when rendering (page.tsx:163). The brand timezone is not passed to ConversionFlow at all (page.tsx:55-63).

**What the owner experiences.** The date default is otherwise one of the flow's best decisions — zero taps in the common case. But a salon closing out after midnight (common for bridal and festival bookings) gets yesterday's date silently pre-filled, on a field she has been trained not to check. The booking lands in the wrong day's report.

**Fix.** Pass `ctx.brand.timezone` into ConversionFlow and compute the default with the `TZDate` helper already imported in lib/format.ts, e.g. `formatDate(new Date(), "yyyy-MM-dd", timezone)`, so "today" means today in the salon's own timezone.

### P2 — The no-leads empty state offers no action and explains the system in webhook vocabulary

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:91`

**What the code does.** ```
<EmptyState icon={<UsersRound />} title="No leads yet"
  description={`Leads arrive via tracking links, ${labels.destinationLabel} clicks, lead-form webhooks, or manual entry.`} />
```
The `EmptyState` component accepts an `action?: ReactNode` prop and renders it in a dedicated slot (apps/web/src/components/app/empty-state.tsx:14, 33) — this call site passes nothing. "lead-form webhooks" and "manual entry" are developer terms.

**What the owner experiences.** This is the very first thing a new pilot salon sees on the Leads page — day one, zero leads. It lists four plumbing mechanisms she cannot act on and gives her no button. The two things she could do right now (add a walk-in; record a booking) are scrolled off the top of the screen in the page header.

**Fix.** Pass `action={<>Add lead / Mark booked buttons</>}` into the EmptyState so the day-one screen has a next action in the thumb zone, and rewrite the description in her words: "Nobody has enquired yet. When someone messages you from a post, they'll show up here — or add a walk-in yourself."

### P2 — No way to find a customer — status filter only, no search by name or phone

`apps/web/src/app/app/b/[brandId]/leads/actions.tsx:160`

**What the code does.** `LeadFilters` renders exactly one control: a `w-40` status `<Select>` (actions.tsx:163-177). `listLeads` accepts only `{ status, from, to }` filters (packages/core/src/attribution.ts:268-271) and returns every lead unpaginated, ordered by `createdAt: "desc"` (attribution.ts:286). The API route exposes only `status` (apps/web/src/app/api/brands/[brandId]/leads/route.ts:7). The status values themselves are the raw CRM ladder NEW/CONTACTED/QUALIFIED/CONVERTED/LOST (packages/shared/src/enums.ts:127) run through `labelize` — "Qualified" has no meaning to a salon owner, and the stat card labelled "Qualified" actually counts QUALIFIED + CONVERTED (page.tsx:72-74), so it will never match a filter on "Qualified".

**What the owner experiences.** Two months into the pilot there are a few hundred leads in one unpaginated `createdAt desc` list. A customer walks in and says she messaged last month — the owner has to thumb-scroll a 9-column horizontally-scrolling table to find her. And the one filter she has offers a term ("Qualified") she cannot map to anything real, whose count deliberately disagrees with the stat card of the same name.

**Fix.** Add a debounced name/phone search box next to the status filter, backed by a `q` param on `listLeads` (a `contains` on name/phone), and paginate. Relabel the statuses in plain language for display — "New enquiry / Replied / Interested / Booked & paid / Didn't book" — and either rename the "Qualified" stat card to match what it counts or make it count only QUALIFIED.

---

## Trend discovery

`P0 2 · P1 7 · P2 6`

Trend discovery has genuinely good bones: brand-fit reasons are written in plain sentences ("Tagged for Mumbai, your city", "Strong buying intent matches your conversion goals"), a provenance model exists with owner-readable labels, statuses are colour-coded, and the whole card is tappable through to a rich detail page. But the surface leaks its internals: the card's headline number is a bare "72" captioned "SCORE", the detail page renders a spreadsheet of "Velocity 82 × 0.22 = 18.13", and the one sentence that answers "why does this matter to MY salon" is truncated to fit next to a raw fit number. Two defects are worse than presentation: the demo trend set is fictional by its own file header yet ships as sourceClass CURATED — which the provenance model defines as observed fact — so fabricated creators, follower counts and view counts render with a trust badge, no simulated-data banner, and a "Source" button pointing at an invented instagram.com URL; and the only action on a trend, "Create opportunity", reports success from an unrelated job it happens to wait on, so it can announce "Opportunity created" when nothing was created. On a phone, five fixed-width filter controls plus two buttons push the first trend roughly a screen down, and every provenance and confidence explanation lives in a hover-only Radix tooltip that a touch user can never open.

### P0 — Fictional demo trends ship as sourceClass CURATED, which the provenance model defines as observed fact

`packages/integrations/src/trends/providers.ts:20`

**What the code does.** ManualTrendProvider (`isAvailable(){return true}`, providers.ts:7-8, unconditionally included by createTrendProviders at providers.ts:285) maps every SEED_TRENDS row with `sourceClass: "CURATED"` and `verificationStatus: "CURATED"` (providers.ts:20-21). seed-trends.ts:1-2 states of that same data: "Realistic, fictional Indian short-form trends used by ManualTrendProvider / demo mode. Creators are fictional handles; metrics are plausible for the Indian market." A single row (seed-trends.ts:33-55) carries creator `@skinbyaisha`, `followers: 420000`, `views: 1850000`, `likes: 142000`. PROVENANCE.CURATED (packages/shared/src/provenance.ts:35-40) reads "Human-verified entry or licensed dataset. Reviewed before it reached your feed." with `observedFact: true`, so `isObservedFact` returns true and the detail page's guard `!isObservedFact(t.sourceClass)` at apps/web/src/app/app/b/[brandId]/trends/[trendId]/page.tsx:72 suppresses the SimulatedDataNotice for all of them.

**What the owner experiences.** The salon owner sees a blue 'CURATED' trust chip, a creator with 420k followers, and 1.85M views, and reasonably concludes GrowthOS observed a real Instagram post. She then films a reel because of a number nobody ever measured. This defeats the exact guarantee the provenance system was built for (BR-004/BR-028/RULE-05, cited in provenance.ts:1-4 and provenance-badge.tsx:27-31) on the surface that is supposed to be the product's differentiator.

**Fix.** Set `sourceClass: "SYNTHETIC"` (or `MOCK`) on ManualTrendProvider's output at providers.ts:20 so the amber 'Simulated' badge and the detail-page SimulatedDataNotice both fire. Reserve CURATED for rows that carry a real `curatedById`/`curatorName`/`curationReason` (the Trend model already has those fields, schema.prisma:468-470). If the seed set is meant to be the pilot's real trend source, replace the fictional rows with human-curated real posts and record the curator; do not relabel fiction.

### P0 — "Create opportunity" reports success from an unrelated job and can claim success when nothing was created

`apps/web/src/app/app/b/[brandId]/trends/[trendId]/create-button.tsx:19`

**What the code does.** The button POSTs to /opportunities/generate, then `const done = await waitForJob(job.id); if (done.status === "SUCCESS") { toast.success("Opportunity created — review it in Blitz"); router.push(...) }` (create-button.tsx:15-23). The route handles the `trendId` branch synchronously and then enqueues a TREND_SCORING job purely "as a completed job for visibility", returning that job's id (apps/web/src/app/api/brands/[brandId]/opportunities/generate/route.ts:12-26). The real result is in the ignored fields `created` and `ids` (route.ts:24). generateOpportunities returns `[]` when `open >= OPPORTUNITY_LIMITS.maxOpenProposed` (packages/core/src/opportunities.ts:49-50; the cap is 40, scoring-config.ts:66) and can also rank nothing if the trend has no TrendBrandScore row (opportunities.ts:64-80) — the card already renders 'Not yet scored for this brand' for that case (trend-card.tsx:79-81). In the opposite direction, waitForJob throws `"Job timed out"` after 180s (apps/web/src/lib/fetcher.ts:59-60), producing an error toast for an opportunity that was already created synchronously.

**What the owner experiences.** The owner taps the single call-to-action on a trend, gets a green 'Opportunity created' toast, is navigated to Blitz, and finds nothing new — with no explanation and nothing to try. The mirror case is worse: she is told it failed, taps again, and duplicates work that already succeeded. This is the one place where trend discovery turns into an action, and its success message is decoupled from whether the action happened.

**Fix.** Drop waitForJob from this flow — the work is already synchronous. Read the response directly: `const r = await api<{created:number; ids:string[]}>(...)`; if `r.created > 0`, toast the count and deep-link to the first id; if `r.created === 0`, show why ("You already have 40 ideas waiting — review some in Blitz first") and do not navigate. Have the route return a machine-readable reason for the empty case from opportunities.ts:50.

### P1 — "Source" button opens a fabricated URL for every curated trend, and a dead "#" for others

`apps/web/src/app/app/b/[brandId]/trends/[trendId]/page.tsx:64`

**What the code does.** `<a href={t.sourceUrl ?? "#"} target="_blank" rel="noreferrer"><ExternalLink /> Source</a>`. For curated trends, sourceUrl is synthesised from the seed id: `platform === "YOUTUBE" ? \`https://youtube.com/shorts/${t.id}\` : \`https://instagram.com/reel/${t.id}\`` (packages/integrations/src/trends/providers.ts:25-28) where `t.id` is a slug like `t-glass-skin-monsoon` (seed-trends.ts:33) — not a platform id. CompetitorWatchlistProvider passes `sourceUrl: p.url ?? undefined` (providers.ts:168) and the Trend model declares `sourceUrl String?` (packages/db/prisma/schema.prisma:419), so the `"#"` fallback is reachable and opens a blank tab.

**What the owner experiences.** "Show me the actual reel" is the first thing a non-technical owner does to decide whether to trust a recommendation, and it is the only way she can judge a trend with her own eyes. Every curated trend sends her to an Instagram 'Sorry, this page isn't available' screen. She concludes the whole feed is made up — and on the current seed data she would be right.

**Fix.** Render the Source button only when `t.sourceUrl` is a real, fetched URL; otherwise show a disabled control with 'No public link for this trend'. Stop synthesising URLs in providers.ts:25-28 — leave sourceUrl undefined for seeded rows rather than inventing one.

### P1 — Trend card headlines a bare number captioned "SCORE" with no interpretation

`apps/web/src/app/app/b/[brandId]/trends/trend-card.tsx:49`

**What the code does.** `<div className="text-lg font-semibold tabular-nums leading-none">{Math.round(t.overallTrendScore)}</div>` followed by `<div className="...text-[10px] uppercase...">score</div>` (trend-card.tsx:47-52). Nothing on the card says what scale it is on, what is good, or how this trend compares to the others. The value comes from a weighted sum clamped to 0..100 (packages/core/src/trends/scoring.ts:115-127) that the owner never sees.

**What the owner experiences.** Scanning a grid of cards showing 71, 68, 64, 62, the owner cannot tell whether 71 is excellent or barely worth her afternoon, or whether a 3-point gap means anything. It is the largest, boldest element on the card and it carries no decision value — exactly the 'raw score without interpretation' the spec prohibits.

**Fix.** Replace the number with a band derived from the same value — 'Strong opportunity' / 'Worth a look' / 'Low priority' — with the numeral demoted to small secondary text or moved to the detail page. The card already renders a StatusBadge (HOT/RISING) at line 38, so the banded word should describe overall opportunity, not restate momentum.

### P1 — The one sentence explaining why a trend fits this brand is truncated next to a raw "Brand fit 68"

`apps/web/src/app/app/b/[brandId]/trends/trend-card.tsx:74`

**What the code does.** `<Gauge/> Brand fit {Math.round(t.brandFit.overall)}` sits in a flex row beside `<span className="text-muted-foreground truncate">{t.brandFit.reasons[0] ?? ""}</span>` (trend-card.tsx:72-77), inside a `text-xs` strip in a 3-column grid (page.tsx:46). computeBrandFit produces well-written full sentences — `Trend is native to ${brandIndustry}`, `Tagged for ${brandCity}, your city`, `Strong buying intent matches your conversion goals`, `Original is in ${trendLanguage}; will need localization` (packages/core/src/trends/scoring.ts:191-225) — and only `reasons[0]` is shown, `truncate`d to whatever pixels the fit number leaves over.

**What the owner experiences.** This is the answer to 'why is this recommended for MY salon' — the highest-value text on the surface — and the layout throws most of it away, leaving 'Strong buying intent matches your conv…'. What survives is a naked 68 that means nothing to her. Meanwhile the localization warning, which is the reason she might skip a trend, never reaches the card at all.

**Fix.** Give the reason its own full-width line under the title with `line-clamp-2` instead of `truncate`, show up to two reasons, and replace `Brand fit 68` with a banded phrase ('Strong fit for your salon' / 'Partial fit'), keeping the numeral in the detail page's fit card.

### P1 — Detail page's score breakdown is an engineer's spreadsheet: "Velocity 82 × 0.22 = 18.13"

`apps/web/src/app/app/b/[brandId]/trends/[trendId]/page.tsx:98`

**What the code does.** The card is titled `Score breakdown — {Math.round(t.overallTrendScore)}/100` and described as "Deterministic weights from the central scoring config. Each row shows raw score × weight = contribution" (page.tsx:96-100). Each of nine rows renders `{Math.round(raw)} × {weights[key]} = <b>{breakdown[key] ?? 0}</b>` (page.tsx:107-116) for labels including 'Adaptability', 'Saturation (penalty)' and 'Commercial intent' (page.tsx:36-45). Because the multiplicand is rounded for display while the contribution is not (scoring.ts:115-125 uses the unrounded value), and saturation's contribution is negative, a row literally reads e.g. '75 × 0.25 = -18.75'.

**What the owner experiences.** A Mumbai salon owner opening the most prominent card on the trend detail page is shown nine rows of multiplication whose terms she has never heard of, one of which appears to be arithmetically false. Transparency implemented this way reads as intimidating, not trustworthy, and it occupies two thirds of the page above the fold on desktop.

**Fix.** Lead with three plain statements generated from the same values — 'Growing fast (25k views/hr and climbing)', 'Posted 2 days ago, still fresh', 'Lots of salons have used this format already' — with the numeric table collapsed behind a 'See how we scored this' disclosure. If the table stays, drop the `× weight =` arithmetic, show the contribution bar alone, and label saturation's row so the negative sign is not presented as the product of two positives.

### P1 — Every provenance and confidence explanation lives in a hover-only tooltip a phone user cannot open

`apps/web/src/components/app/provenance-badge.tsx:60`

**What the code does.** ProvenanceBadge wraps a plain `<span>` in `<Hint label={detail}>` (provenance-badge.tsx:59-73); ConfidenceBadge does the same at lines 92-102. Hint is a Radix `Tooltip` (apps/web/src/components/ui/tooltip.tsx:27-34, provider at apps/web/src/app/layout.tsx:18), which opens on hover and focus only — and the trigger is a non-focusable `<span>` with no tabIndex, so keyboard access is out too. On the card the badge is additionally nested inside the whole-card `<Link>` (trends/page.tsx:48-50), so a tap navigates instead. The rendered text is a 10px uppercase chip: 'DEMO DATA', 'SIMULATED', 'YOU SUPPLIED', or 'HIGH · 85%'. The list page never renders SimulatedDataNotice, even though the detail page does for the same trend (trends/[trendId]/page.tsx:72-77).

**What the owner experiences.** The owner works on her phone. She sees a tiny amber 'DEMO DATA' chip and has no way to learn it means 'these numbers are invented' — the sentence that says so ('Produced by a development/mock provider…', provenance.ts:56) is unreachable on touch. A feed that is entirely simulated looks identical to a feed of verified trends until she opens each card individually.

**Fix.** Make the badges tap-to-open on touch (a Popover, or a Radix Tooltip paired with a click handler and `tabIndex={0}`), and stop the tap from bubbling to the card Link. Add a feed-level banner on trends/page.tsx when non-observed trends are present — 'N of these M ideas are demo data, not measured posts' — using the same isObservedFact check the detail page already applies.

### P1 — Filter toolbar pushes the first trend nearly a screen down on a phone

`apps/web/src/app/app/b/[brandId]/trends/toolbar.tsx:75`

**What the code does.** `<div className="mb-5 flex flex-wrap items-center gap-2">` holds a `w-56` search input (toolbar.tsx:84-89) and four fixed-width selects — status `w-36`, platform `w-36`, language `w-32`, sort `w-40` (lines 91-132) — plus an `ml-auto` group with 'Add URL' and 'Refresh sources' buttons (lines 133-178). Content sits in `<main className="flex-1 px-4 py-6 lg:px-8">` (apps/web/src/components/app/shell.tsx:344), so a 360px viewport gives ~328px: the 224px search takes a row alone, the two 144px selects share one, the 128px+160px pair another, and the buttons a fourth — roughly four rows of chrome, beneath a PageHeader whose description is a 30-word scoring sentence (trends/page.tsx:36).

**What the owner experiences.** The owner opens Trends on her phone to answer 'what should I post today' and sees a wall of dropdowns she has no reason to touch before a single trend appears. The default view should be a ranked list; instead the first screen is configuration.

**Fix.** On mobile, collapse status/platform/language/sort behind a single 'Filters' sheet button showing an active-count badge, keep only search and the primary action inline, and give the selects `w-full sm:w-36` so they stop wrapping into stubby rows. Move 'Refresh sources' out of the filter row.

### P1 — A trend the owner submits by URL displays "0 views" and "0/hr" as if they were measurements

`apps/web/src/app/app/b/[brandId]/trends/[trendId]/page.tsx:208`

**What the code does.** UserSubmittedURLProvider returns `metrics: { views: 0, likes: 0, comments: 0, shares: 0, saves: 0 }` and `publishedAt: new Date()` because it never fetches platform stats (packages/integrations/src/trends/providers.ts:253-255). The detail page then renders those zeros in the Metrics card under plain labels — `Views` / `{formatNumber(t.views)}` (page.tsx:207-210), `Velocity` / `{formatNumber(t.viewVelocity)}/hr` (page.tsx:211-214) — and the card does the same at trend-card.tsx:57-62. `publishedAt: new Date()` also makes freshness score 100 (scoring.ts:112) and `timeAgo` render '0 seconds ago' (trend-card.tsx:67) for a reel that may be weeks old.

**What the owner experiences.** The owner pastes a competitor reel she saw doing 500k views, and GrowthOS answers 'Views 0, Velocity 0/hr, posted 0 seconds ago'. She either thinks the tool is broken or, worse, believes the reel is a dud. The 'You supplied' badge does not tell her that the metrics are absent rather than zero.

**Fix.** Render '—  Not measured' instead of 0 for views/likes/velocity when `sourceClass === "USER_SUPPLIED"` and no snapshot with real metrics exists, and label the date 'Added by you' rather than showing a fake publish time. Where the numbers are absent, say what GrowthOS did evaluate instead (format, hook, brand fit).

### P2 — Trend thumbnails are stored but never rendered anywhere in the app

`apps/web/src/app/app/b/[brandId]/trends/trend-card.tsx:8`

**What the code does.** The Trend model has `thumbnailUrl String?` (packages/db/prisma/schema.prisma:437) and it is populated by YouTubeTrendProvider (`thumbnailUrl: v.snippet.thumbnails?.high?.url`, packages/integrations/src/trends/providers.ts:116) and by user-submitted YouTube URLs via oEmbed (providers.ts:227, 254). `grep -rn thumbnailUrl apps/web/src` returns nothing — the TrendRow interface (trend-card.tsx:8-31) omits the field and neither the card nor the detail page renders an image.

**What the owner experiences.** This is a product about short-form video, and the owner never sees a frame of it. Deciding 'can my salon do this?' from a text hook alone is far harder than from a thumbnail, and a picture-first card would survive the small screen much better than the current stack of chips and numbers.

**Fix.** Add `thumbnailUrl` to TrendRow, render it as a 16:9 or 9:16 image at the top of the card with a graceful fallback when null, and show it beside the hook on the detail page.

### P2 — Status filter lists raw database enum values in shouting caps

`apps/web/src/app/app/b/[brandId]/trends/toolbar.tsx:99`

**What the code does.** `{TREND_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}` (toolbar.tsx:97-101) renders EMERGING / RISING / HOT / SATURATED / DECLINING verbatim from packages/shared/src/enums.ts:35. Everywhere else the same values pass through `labelize` before display (apps/web/src/components/app/status-badge.tsx:20, lib/format.ts:23-29), producing 'Emerging', 'Rising'.

**What the owner experiences.** The dropdown reads like a database console next to the sentence-case badges on the cards, and 'SATURATED' with no gloss does not tell the owner it means 'everyone has already posted this'.

**Fix.** Wrap the option text in `labelize(s)`, and prefer owner-language labels — 'Just starting', 'Picking up', 'Peaking now', 'Overdone', 'Fading'.

### P2 — Empty state gives filter advice when no filters are set, and offers no button

`apps/web/src/app/app/b/[brandId]/trends/page.tsx:42`

**What the code does.** `<EmptyState icon={<Flame/>} title="No trends match" description="Refresh sources or loosen the filters." />` (page.tsx:39-44) renders identically whether or not `sp` contains any filter keys, and passes no `action` even though EmptyState supports one (apps/web/src/components/app/empty-state.tsx:8, 33).

**What the owner experiences.** On a brand-new pilot brand — the very first thing the Mumbai owner sees on this page — the copy tells her to loosen filters she never set, and 'No trends match' implies she did something wrong rather than 'we haven't looked yet'.

**Fix.** Branch on whether any of status/platform/language/q is present. With filters: 'No trends match these filters' plus a 'Clear filters' action. Without: 'We haven't found trends for your salon yet' plus a primary 'Find trends now' button wired to the same refresh endpoint the toolbar uses.

### P2 — Search matches only the trend title, missing the hook, category and hashtags

`packages/core/src/trends/service.ts:359`

**What the code does.** `...(filters.search ? { title: { contains: filters.search, mode: "insensitive" as const } } : {})` (service.ts:359-361). The card and detail page both surface hook, category and hashtags as first-class content (trend-card.tsx:55, [trendId]/page.tsx:88, 292), and hashtags feed brand-fit scoring (scoring.ts:205), but none of them are searchable. The toolbar placeholder is the unqualified 'Search trends' (toolbar.tsx:87).

**What the owner experiences.** The owner types 'bridal' — the word she actually uses about her business — and gets nothing, even though several trends carry it in the hook or hashtags. She concludes the tool has no bridal content and stops searching.

**Fix.** Widen the where clause to an OR across title, hook, description, category and `hashtags: { has: ... }`, and change the placeholder to 'Search hooks, topics, hashtags'.

### P2 — Default "brand fit" sort only reorders the top 60 by global score, so the best-fitting trend can be missing

`packages/core/src/trends/service.ts:379`

**What the code does.** listTrendsForBrand always queries `take: filters.limit ?? 60` with `orderBy` on overallTrendScore, velocityScore or publishedAt (service.ts:366-372) — there is no database ordering for fit — then does `rows.sort((a, b) => (b.brandFit?.overall ?? 0) - (a.brandFit?.overall ?? 0))` in memory (service.ts:379-380). 'fit' is the page default (apps/web/src/app/app/b/[brandId]/trends/page.tsx:30) and the toolbar's default selection (toolbar.tsx:124, 128). There is no pagination and no indication that results were capped.

**What the owner experiences.** Once the trend pool passes 60 rows, a trend perfectly matched to a Mumbai salon but globally ranked 61st never reaches the page at all — under a sort explicitly labelled 'brand fit'. The owner sees a list that claims to be personalised while it is really the globally hottest 60, reshuffled.

**Fix.** Query TrendBrandScore ordered by `overall` desc when `sort === "fit"` (the relation already exists, schema.prisma:480), joining the trend rather than post-sorting a score-ordered page. Show a 'Showing top 60' note when the cap is hit.

### P2 — Detail page recomputes the engagement raw score with a hardcoded 0.12 that duplicates the scoring library

`apps/web/src/app/app/b/[brandId]/trends/[trendId]/page.tsx:38`

**What the code does.** The breakdown row builds its own value: `["Engagement", Math.min(100, (t.engagementRate / 0.12) * 100), "engagement"]` (page.tsx:38). The same constant lives in packages/core/src/trends/scoring.ts:111 (`clamp((engagementRate / 0.12) * 100, 0, 100)`), while packages/shared/src/scoring-config.ts:1-2 states "Centralised, transparent scoring configuration. Nothing in the app should hardcode weights; import from here." The stored contribution shown alongside it (`breakdown[key]`, page.tsx:114) comes from the library value, not this one.

**What the owner experiences.** If the 12% engagement ceiling is ever tuned, this page keeps showing the old raw number next to the new contribution, so the 'raw × weight = contribution' row the page invites the owner to verify stops adding up — on the exact card whose whole purpose is proving the score is honest.

**Fix.** Export the engagement ceiling from scoring-config.ts (e.g. `ENGAGEMENT_RATE_CEILING = 0.12`), consume it in both scoring.ts and this page, or better: persist `engagementScore` in scoreBreakdown so the UI reads a stored value instead of recomputing anything.

---

## Brand Brain

`P0 2 · P1 12 · P2 5`

The Brand Brain is genuinely sectioned, not a raw JSON dump: editor.tsx groups fields into five Cards (Identity, Products & services, Audience, Voice & language, Objectives/visuals/safety) with a completeness meter and a sources panel. That is better than the spec feared. But four of its sections are delimiter-encoded textareas where the owner hand-edits a serialized structure ("Name — description — price" split on a literal em dash, "name: description" personas, every list a newline-joined blob), the labels are marketing-consultant jargon with zero help text (USPs, Personas, Vocabulary, Brand safety rules, raw AWARENESS/FOOTFALL enum chips), and the term "Brand Brain" is never explained in plain language anywhere — the page describes itself as "Shared context for every trend score, hook, script, caption and localization." The spec's central requirement, showing what was AI-suggested versus user-confirmed, is entirely absent: there is no per-field provenance in the Prisma model, none in the UI, and the extraction prompt is explicitly told to invent defaults when it finds no material, so fabricated claims about the business are indistinguishable from facts the owner typed and flow straight into captions. Salon assumptions do leak: the generic setup nav uses a scissors icon for every vertical, and the salon editor silently owns fields (WhatsApp destination, price range, offers, asset counts) that core reads for all verticals, clobbering what the owner typed on Brand Brain.

### P0 — No AI-suggested vs user-confirmed distinction exists anywhere — invented facts about the business are indistinguishable from confirmed ones

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:114`

**What the code does.** Every field in editor.tsx:114-399 renders as a plain Input/Textarea with no provenance marker. The Prisma model has no per-field provenance either — packages/db/prisma/schema.prisma:259-304 stores brandVoice/usps/painPoints/targetAudiences as bare String/String[] columns plus a single `sources Json` array and `completeness Int`. runBrandExtraction writes LLM output straight into those same columns (packages/core/src/brand-brain.ts:294-321), and its prompt at brand-brain.ts:275 is `${pageText || "(no material — infer sensible defaults for this industry)"}` — so with an unreachable website the model fabricates USPs, pain points, personas and price range wholesale. The codebase already owns the vocabulary for this: packages/shared/src/provenance.ts:44 defines USER_SUPPLIED as "You supplied — Entered by your team. GrowthOS has not independently verified it." and apps/web/src/components/app/provenance-badge.tsx is used on Trends (trends/trend-card.tsx:41) and Revenue (revenue/page.tsx:156). Zero usage in brain/editor.tsx.

**What the owner experiences.** The salon owner opens the page after onboarding and sees a filled-in profile that reads as fact: "Target audiences: brides aged 24-32", "USPs: only Olaplex-certified salon in Bandra". She has no way to tell that a machine guessed those from a 20-line homepage — or from nothing at all. She skims, assumes GrowthOS knows her business, and every Reel hook, caption and CTA is then built on claims she never made. When a customer walks in asking about a certification she doesn't have, the trust loss is total and unrecoverable in a pilot.

**Fix.** Add `fieldProvenance Json @default("{}")` to BrandBrain. In runBrandExtraction (brand-brain.ts:294-321) stamp every key the LLM supplied as AI_SUGGESTED; in updateBrandBrain (brand-brain.ts:158-188) stamp every key present in the incoming patch as CONFIRMED. In the editor, render an amber "Suggested — is this right?" chip beside each AI_SUGGESTED field and a quiet "You confirmed this" on the rest, plus one "Looks right" button per Card that confirms the whole section without retyping. Reuse ProvenanceBadge so it matches Trends and Revenue.

### P0 — EDITOR role gets a fully editable setup form that always fails on save with "Missing permission brand:update"

`apps/web/src/app/app/b/[brandId]/salon/page.tsx:33`

**What the code does.** salon/page.tsx:33 passes `canEdit={["OWNER", "ADMIN", "EDITOR"].includes(ctx.role)}` and setup/page.tsx:47 does the same for the generic editor. But updateSalonProfile calls `await authorizeBrand(userId, brandId, "brand:update")` (packages/core/src/salon-profile.ts:46) and setOfferings calls the same (packages/core/src/offerings.ts:84), while packages/shared/src/permissions.ts:49-59 defines EDITOR without "brand:update" (it is first granted at ADMIN, permissions.ts:62-70). packages/core/src/tenancy.ts:61 throws `new ForbiddenError("Missing permission brand:update")`, which salon/setup.tsx:56 surfaces verbatim via `toast.error(e instanceof Error ? e.message : "Save failed")`.

**What the owner experiences.** The salon owner adds her manager as an Editor so someone else can do the data entry. The manager spends twenty minutes on a phone typing fifteen services with prices, taps "Save salon setup", and gets a red toast reading "Missing permission brand:update". Every row is lost on refresh. Nothing on the screen was greyed out, so there was no warning. This is the exact task the pilot depends on completing.

**Fix.** Make one side authoritative. Either add "brand:update" to the EDITOR permission set in permissions.ts:49-59 (an Editor already has content:publish and revenue:manage, so withholding menu edits is inconsistent), or change canEdit at salon/page.tsx:33 and setup/page.tsx:47 to `["OWNER","ADMIN"]` and render the existing read-only affordance. Separately, map ForbiddenError to a human sentence in apps/web/src/lib/fetcher.ts — "Only the owner or an admin can change this" — never the permission slug.

### P1 — Re-extract silently discards its own result: the form keeps stale state and the next Save overwrites the fresh extraction

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:91`

**What the code does.** `const [b, setB] = useState<BrandBrainInput>(initial)` (editor.tsx:68) is seeded once and never resynced — there is no useEffect on `initial` and no key on <BrandEditor> in brain/page.tsx:24-31. reExtract (editor.tsx:91-112) POSTs, awaits the job, toasts "Brain refreshed from sources" (line 104) and calls `router.refresh()` (line 106). router.refresh() re-renders the server component but preserves client state at the same position, so the freshly-written DB values never reach the form fields — only the sidebar Completeness (line 417) and Sources (line 430) update. If the owner then presses Save (line 402), `api(... json: { ...b ... })` PATCHes the pre-extraction values back over everything the extraction just wrote.

**What the owner experiences.** The owner adds her Instagram URL, taps "Re-extract from sources", sees a green "Brain refreshed from sources" and a Sources card that grew a new row — but not one field on the page changed. She concludes the feature is broken. If she then taps Save (the obvious thing to do after editing), she wipes the extraction she just paid for, with no warning.

**Fix.** After `waitForJob` succeeds in reExtract, re-fetch GET /api/brands/${brandId}/brain (the route already returns the full input at apps/web/src/app/api/brands/[brandId]/brain/route.ts:7-14) and `setB(fresh)`, then show a diff-style confirmation listing which fields changed rather than a bare toast. Also block re-extraction while the form is dirty, or save first — reExtract at editor.tsx:94-98 already builds its source list from unsaved local state `b`, which the server never sees.

### P1 — "Re-extract from sources" is a guaranteed no-op after the first extraction, but still spends a real LLM call

`packages/core/src/brand-brain.ts:280`

**What the code does.** The merge helper is `const keep = <T>(existing, incoming) => Array.isArray(existing) ? (existing.length ? existing : incoming) : typeof existing === "string" ? (existing.trim() ? existing : incoming) : (existing ?? incoming)` (brand-brain.ts:280-289), applied to brandDescription, subIndustry, products, targetAudiences, personas, usps, painPoints, brandVoice, brandTone, vocabulary, ctas, priceRange, visualStyle, contentObjectives, competitors and brandSafetyRules (lines 297-316). Onboarding's first extraction populates all of them, so every later run keeps the old value for every field. The call still runs `getRouter().runLLM({ task: "brand_extract", ... })` (line 264) and is persisted as a billable Generation row with credits and costUsd by PrismaUsageRecorder (packages/core/src/context.ts:23-53). The UI reports success regardless: `toast.success("Brain refreshed from sources")` (editor.tsx:104).

**What the owner experiences.** The owner redesigns her website or updates her Instagram bio, comes back and taps "Re-extract from sources" expecting GrowthOS to learn the new information. Nothing changes, ever, but the toast says it worked and the cost lands on the org's bill. She has no way to make the system re-learn her business short of manually blanking twenty fields first.

**Fix.** Make the intent explicit at the call site: change the button (editor.tsx:445-453) into two choices — "Fill only what's empty" (today's keep() behaviour) and "Re-read my website and show me what changed", where the second returns the extraction as a proposal diff the owner accepts per field rather than writing directly. That also gives the AI-suggested/confirmed model somewhere real to live.

### P1 — Saving salon setup silently overwrites the WhatsApp link and price range the owner typed on Brand Brain

`packages/core/src/salon-profile.ts:63`

**What the code does.** updateSalonProfile writes `whatsappLink: merged.bookingWhatsapp ? (waMeLink(merged.bookingWhatsapp) ?? "") : ""` and `priceRange: priceRangeLabel(merged.services)` (salon-profile.ts:63-64) into the shared BrandBrain row. Both fields are independently editable on Brand Brain — editor.tsx:163-170 ("WhatsApp link / number") and editor.tsx:182-189 ("Price range", placeholder "₹300 – ₹1,500"). Nothing on either screen mentions the other. whatsappLink is what the system actually uses: packages/core/src/whatsapp-service.ts:14 sends from it, packages/core/src/content/generation.ts:52 puts it in creatives, and business-profile.ts:57 resolves the tracked destination from it.

**What the owner experiences.** The owner sets her WhatsApp number on Brand Brain, then opens Salon setup to add her menu, leaves the "Booking WhatsApp number" box empty because she already entered it once, and taps Save. Her WhatsApp link is now blank — outbound messages break and every tracked CTA loses its destination, with no error and no visible change on either page. Her hand-typed price band is also replaced by a number computed from the menu.

**Fix.** Stop having two screens own one field. Remove the "WhatsApp link / number" and "Price range" inputs from editor.tsx:163-189 for brands whose vertical ships its own setup editor, and replace them with a read-only line plus a link ("Booking WhatsApp: 98765 43210 — change in Salon setup"). At minimum, make salon-profile.ts:63 not blank whatsappLink when bookingWhatsapp is empty.

### P1 — Self-reported asset counts satisfy the readiness gate and feed the creative router even with zero uploaded photos

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:239`

**What the code does.** The "Visual proof you already have" card renders five bare number inputs (beforeAfter, serviceFootage, interior, team, testimonials) at setup.tsx:239-267 under the claim "Real assets keep Reels off premium generation credits — the router prefers them." Those typed numbers are stored in BrandBrain.assetInventory and then (a) mark readiness done — `done: assetCount >= 3 || profile.assetInventory.beforeAfter > 0` (packages/core/src/salon-profile.ts:147) and (b) are folded into the real availability figures the router plans against — `const legacy = legacyInventory(brand.brain?.assetInventory)` with `beforeAfterImages: proofAssets + legacy.beforeAfter` and `brandVideos: ... + legacy.serviceFootage` (packages/core/src/opportunities.ts:96-102), which planReel consumes to choose BRAND_VIDEO/BRAND_IMAGE segments (packages/shared/src/reel-architecture.ts:33-80). The resulting plan is shown to the owner in Blitz (opportunities/blitz.tsx:417-455).

**What the owner experiences.** The owner types "12" in "Before / after sets" meaning "I have about a dozen on my phone", uploads nothing, and the checklist ticks "Photos or before/after proof — done" and declares her pilot-ready. Blitz then tells her the Reel's 6-second PROOF segment is built from her before/after photos, which do not exist in the system. She is told a Reel will use her real work; it cannot.

**Fix.** Replace the five number inputs with an upload count read from MediaAsset (the schema comment at schema.prisma:293 already says assetInventory is "legacy salon inventory; superseded by MediaAsset.assetType") and an "Add photos" button linking to Integrations → Assets. If the typed counts must stay for existing brands, label them "Roughly how many do you have? (we still need you to upload them)" and drop them from both salon-profile.ts:147 and opportunities.ts:96-102 so nothing the owner is shown depends on an unverified number.

### P1 — "Current offer" is write-only — it is stored and never read by any prompt

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:207`

**What the code does.** The field at setup.tsx:207-228 ("Current offer (optional)", placeholder "20% off keratin this month") writes into BrandBrain.offers. Grepping the whole repo for that field, `offers` appears only in packages/core/src/salon-profile.ts:26/34/58 (read and write of the profile itself), packages/core/src/seed/demo.ts:271 and packages/core/src/scripts/realistic-pilot.ts:109. It is absent from the opportunity prompt, which passes only `{ name, industry, products, audiences, voice, ctas, location, bannedWords }` (packages/core/src/opportunities.ts:169-178), and absent from the generation brand context (packages/core/src/content/generation.ts:47-57).

**What the owner experiences.** The salon owner types her running promotion into a box on the setup page, on a card headed "Bookings & offers", and reasonably expects this month's Reels to mention 20% off keratin. No generated hook, caption or CTA will ever reference it. She judges the content as generic and off-brand, and has no way to discover why.

**Fix.** Either wire it in — add `offer: readSalonProfile(brand.brain).offers[0]` to the prompt payload at opportunities.ts:169-178 and to the generation context at generation.ts:47-57, with an explicit instruction that the offer must appear in the CTA when present and unexpired — or remove the field until it is wired, since a stored-but-ignored input is worse than an absent one.

### P1 — Nothing on the page (or in the app) explains what "Brand Brain" means, and the one-line description is engineer-speak

`apps/web/src/app/app/b/[brandId]/brain/page.tsx:20`

**What the code does.** page.tsx:19-22 renders `title="Brand Brain"` with `description="Shared context for every trend score, hook, script, caption and localization. Edit anything — your edits always win over extraction."`. The nav label is the bare term with no tooltip (apps/web/src/components/app/shell.tsx:64), the dashboard nudge says "Teach the brain" (apps/web/src/app/app/b/[brandId]/page.tsx:76), and onboarding says "We'll build a Brand Brain from your website, Instagram and description" (apps/web/src/app/onboarding/wizard.tsx:175). The app already has a Hint tooltip component imported in shell.tsx:42 and unused here. The spec's phrase "About your business" appears nowhere in the surface.

**What the owner experiences.** "Shared context", "localization" and "extraction" are four words a Mumbai salon owner will not parse, and "Brand Brain" sounds like a feature rather than her own information. She does not open the page, or opens it once and does not understand that this is the record of her business that everything else is built from — which is precisely why it stays 40% complete.

**Fix.** Retitle to "About your business" with "Brand Brain" as a parenthetical or eyebrow (PageHeader already supports `eyebrow`, page-header.tsx:25-29), and rewrite the description in the owner's terms: "What GrowthOS knows about your salon. Everything it suggests — ideas, scripts, captions — comes from here, so keep it accurate." Apply the same label to shell.tsx:64.

### P1 — Products, personas and testimonials are hand-edited serialized text split on an em dash the owner cannot type

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:201`

**What the code does.** The Products & services card is one Textarea described as "Name — description — price, one per line" (editor.tsx:196) whose parser is `const [name = "", description = "", price = ""] = l.split("—").map((s) => s.trim())` (editor.tsx:211-213) with placeholder "Kumkumadi Glow Serum — Saffron night serum — ₹899" (line 218). That is U+2014, not a hyphen, and it is not on the default Gboard/iOS Indian keyboard. Personas use the same trick with a colon: `const [name = "", ...rest] = l.split(":")` (editor.tsx:249-259). salon/setup.tsx:283-298 repeats it for claims: `const [text = "", author = ""] = l.split("—")`. Every ListField is likewise a newline-joined blob (editor.tsx:34-46).

**What the owner experiences.** The owner types "Keratin treatment - smoothing - 3500" with a normal hyphen. The whole line silently becomes the product name; description and price are empty, so brain.products — which is what the opportunity prompt sees at opportunities.ts:172 — carries garbage, and no error is ever shown. This is exactly the "giant JSON-like screen" the spec forbids, wearing a Card.

**Fix.** Replace the products Textarea (editor.tsx:199-219) and personas Textarea (editor.tsx:246-261) with the row-based pattern already built in setup/offerings-editor.tsx:152-224 — separate labelled Name / Description / Price inputs per row with add and remove buttons. At minimum, accept `-`, `–`, `—` and `|` as separators in all three parsers.

### P1 — Twelve jargon field labels with no help text — the ListField hint prop exists and is never used by a single caller

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:228`

**What the code does.** ListField accepts and renders a `hint` (declared editor.tsx:23/29, rendered line 47) but none of the twelve call sites pass one: "USPs" (line 238), "Pain points" (236), "Vocabulary" (286), "Banned words" (292), "CTAs" (294), "Conversion objectives" (361), "Brand colours (hex)" (371), "Fonts" (376), "Brand safety rules" (383), plus bare inputs "Sub-industry" (138) and "Visual style" (367) and "Personas (name: description)" (245). Content objectives render the raw database enum: `{o}` at editor.tsx:353 over CONTENT_OBJECTIVES = ["AWARENESS","ENGAGEMENT","FOLLOWERS","LEADS","SALES","FOOTFALL","BOOKINGS","APPOINTMENTS","ORDERS","RESERVATIONS", ...] (packages/shared/src/enums.ts:141-153), so the salon owner sees chips reading FOOTFALL and RESERVATIONS in shouting caps.

**What the owner experiences.** "USPs", "Vocabulary", "Personas", "Brand safety rules", "Conversion objectives" and "#be185d" are agency vocabulary. The owner leaves them blank, completeness stays low, the trend scoring and hook quality that depend on them stay poor, and the dashboard keeps nagging her to "Teach the brain" about things she cannot name.

**Fix.** Pass a hint to every ListField in her words — USPs → "Why customers pick you over the salon next door"; Vocabulary → "Words you like us to use"; Banned words → "Words we must never use"; CTAs → "What you want viewers to do — 'WhatsApp us to book'"; Brand safety rules → "Things we must never say or show". Retitle the section "Do-not-say rules" per the spec. Add a display-label map for CONTENT_OBJECTIVES ("FOOTFALL" → "Walk-ins", "BOOKINGS" → "Bookings") and filter the chips at editor.tsx:338 to the objectives the brand's vertical actually supports.

### P1 — Completeness shows a percentage but never says which fields are missing

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:414`

**What the code does.** The sidebar renders only `<span>{completeness}%</span>`, a Progress bar and "Higher completeness improves trend relevance, hook quality and localization." (editor.tsx:414-423). The exact answer is already computed server-side: COMPLETENESS_FIELDS lists the sixteen scored fields and completenessOf loops them (packages/core/src/brand-brain.ts:129-156), but only the final integer is passed down (brain/page.tsx:27). The dashboard sends the owner here specifically to fix it — "Your Brand Brain is {completeness}% complete" → "Teach the brain" (app/b/[brandId]/page.tsx:62-81) — and the destination has no answer waiting.

**What the owner experiences.** She arrives at a 45% bar on a page with roughly thirty inputs across five cards and no indication which of them count. On a phone that is a long scroll of guessing. She fills something arbitrary, the number barely moves, and she gives up — while the salon setup page right next door has a proper checklist proving the pattern is understood.

**Fix.** Return the per-field breakdown from completenessOf and render the empty ones as a short checklist in the sidebar card (editor.tsx:414-423), each item scrolling to and focusing its input — mirroring the readiness list already built at salon/setup.tsx:329-352. Order it by impact so the first two items are the ones that most change hook quality.

### P1 — The generic setup page states publish blockers it provides no way to fix

`apps/web/src/app/app/b/[brandId]/setup/offerings-editor.tsx:111`

**What the code does.** offerings-editor.tsx:111-122 renders "Not ready to publish yet" over `readiness.missing`, which profileReadiness builds as "A tracked destination (whatsapp or website)" and "Usable before after or ... assets" (packages/core/src/business-profile.ts:136-143). The editor below contains only offering rows (name, category, price, description) — there is no destination field and no asset control anywhere on the page. The destination actually resolves from `fields.bookingWhatsapp ?? brain?.whatsappLink` (business-profile.ts:57), and verticalFields.bookingWhatsapp/storeUrl/reservationUrl are written by exactly one code path in the product: packages/core/src/salon-profile.ts:67-75. So for every non-salon vertical the only fix is a differently-named field on a different page ("WhatsApp link / number", brain/editor.tsx:163-170).

**What the owner experiences.** A restaurant or boutique owner is told in plain red text that she cannot publish until she has a tracked destination, on a page that offers no box to put one in and no link to where it lives. Attribution — the entire promise of the product — silently never starts, and the blocker message is a dead end.

**Fix.** Add a "Where should customers land?" card to offerings-editor.tsx driven by `profile.vertical.attributionDestinations` (WhatsApp number, store URL, reservation URL as appropriate), PUT-ing to verticalFields so business-profile.ts:57 resolves it. Until then, make each entry in readiness.missing a link to the page that fixes it.

### P1 — Salon readiness items are unclickable text; two of them can only be fixed on other pages

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:329`

**What the code does.** setup.tsx:329-352 renders each readiness item as a check icon, a label and a hint — no link, no button. The items come from getSalonReadiness (packages/core/src/salon-profile.ts:130-172) and include "Brand voice and city set" with hint "Drives local trend relevance and tone." (`done: Boolean(ctx.brand.city && ctx.brand.brain?.brandVoice)`, salon-profile.ts:156-161) — brandVoice exists only on Brand Brain (brain/editor.tsx:271-278) — and "Instagram or YouTube connected" which lives on Integrations. Neither hint names the page.

**What the owner experiences.** The owner sees an unchecked circle next to "Brand voice and city set" and a hint that explains why it matters but not where to do it. She is on the Salon setup page, scans it for a voice field, finds none, and stalls. The checklist is the pilot's activation gate, so a stalled item is a stalled pilot.

**Fix.** Give each readiness item an optional `href` in salon-profile.ts:138-171 (voice → /brain, assets → /integrations, account → /integrations) and render the incomplete ones as buttons in setup.tsx:329-352 reading "Set brand voice", "Add photos", "Connect Instagram".

### P1 — Changing Industry on Brand Brain never changes the brand's vertical, so labels, setup routing and content patterns stay wrong

`packages/core/src/brand-brain.ts:176`

**What the code does.** The Industry select at brain/editor.tsx:128-136 writes brain.industry, and updateBrandBrain propagates it to the Brand row: `data: { name, industry: merged.industry, city, region, website, primaryLanguage }` (brand-brain.ts:176-186) — `vertical` is absent. It is derived exactly once, at creation: `vertical: input.vertical ?? verticalRegistry.fromIndustry(input.industry).key` (brand-brain.ts:95). Nothing else in the repo writes Brand.vertical. Yet vertical drives the nav label (shell.tsx:122-125 via verticalLabels), the setup redirects (setup/page.tsx:22 and salon/page.tsx:17), and the creative patterns and CTAs (packages/core/src/creative-router.ts:76-80).

**What the owner experiences.** An owner who set up as "Beauty & Skincare" and later corrects it to "Salon & Grooming" sees the dropdown change and Save succeed — and nothing else in the app moves. Her nav still says the old setup name, /setup never routes her to the salon editor with its menu and booking number, and content keeps using the wrong vertical's patterns. She has no way to tell the app what kind of business she runs.

**Fix.** In updateBrandBrain (brand-brain.ts:176-186), re-derive `vertical: verticalRegistry.fromIndustry(merged.industry).key` when the industry changes, and warn in the editor before saving that switching industry changes which setup screen and content patterns apply.

### P2 — Disabled language chips explain themselves only through a hover tooltip — Marathi is off for the Mumbai pilot

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:304`

**What the code does.** editor.tsx:298-320 maps every registered language to a chip with `disabled={!l.enabled}`, `className="... disabled:opacity-40"` and `title={l.enabled ? undefined : "Coming soon"}`. packages/shared/src/languages.ts marks mr (मराठी), ta, te, bn and the rest `enabled: false`. `title` never fires on touch. The explanatory line beneath (editor.tsx:322-325) reads "V1: English, Hindi, Hinglish. Other Indic languages are registered and unlock with a provider pack."

**What the owner experiences.** A Mumbai salon owner taps मराठी — the language a large share of her customers speak — and nothing happens, with no message. The one explanation on screen says "unlock with a provider pack", which means nothing to her.

**Fix.** Render the disabled chips with a visible "Coming soon" suffix instead of a title attribute, and rewrite the helper line as "Right now we can write in English, Hindi and Hinglish. Marathi and others are coming."

### P2 — Salon assumptions leak into the generic nav: scissors icon for every vertical, and the salon setup page highlights no nav item

`apps/web/src/components/app/shell.tsx:65`

**What the code does.** BRAND_NAV entry `{ href: "/setup", label: "__SETUP__", icon: Scissors }` (shell.tsx:65, import at line 20) uses a scissors glyph for every vertical, while the label is correctly generic via verticalLabels (shell.tsx:122-125, apps/web/src/lib/vertical.ts:41) — whose own doc comment claims "no salon term leaks into a generic screen" (vertical.ts:12). Separately, salon brands are redirected from /setup to /salon (setup/page.tsx:22) but active state is computed as `pathname.startsWith(href)` against `${base}/setup` (shell.tsx:127), so on the salon setup page no nav item is highlighted at all.

**What the owner experiences.** A restaurant or D2C owner sees a pair of scissors next to "Restaurant setup". Minor on its own, but it is the visible tip of the salon-shaped assumptions underneath. The dead nav highlight means the salon owner — on a phone, in a drawer nav — cannot see where she is.

**Fix.** Pick the icon from the vertical definition (add an `icon` key to the vertical pack, defaulting to Store), and compute active as `pathname.startsWith(`${base}/setup`) || pathname.startsWith(`${base}/salon`)` — or better, drop the /salon route and let /setup render the vertical's own editor in place.

### P2 — Salon service rows have no field labels — on a phone they collapse into anonymous boxes

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:99`

**What the code does.** Each service row (setup.tsx:94-164) is `sm:grid-cols-[1fr_150px_110px_110px_auto]` with inputs carrying only placeholders — "Service name" (line 101), "₹ from" (line 122), "₹ to" (line 130) — and a Select with no label at all (lines 106-118). There is no header row. Below the `sm` breakpoint the grid stacks, so the four controls appear as unlabelled boxes, and each placeholder disappears the moment a value is typed. The generic editor does this correctly with a `<Label>` per field (setup/offerings-editor.tsx:154-201).

**What the owner experiences.** The owner enters fifteen services on her phone. After the first row she is looking at two identical number boxes containing 800 and 1500 with nothing saying which is the starting price. Mis-entered prices flow straight into attributed revenue, which the page itself says the menu drives.

**Fix.** Add `<Label>` to each control in setup.tsx:99-137 exactly as offerings-editor.tsx:154-201 does, and hide the labels above `sm` with sr-only if the column layout should stay compact on desktop.

### P2 — Uninitialised Brand Brain renders a bare developer sentence with no way forward

`apps/web/src/app/app/b/[brandId]/brain/page.tsx:33`

**What the code does.** page.tsx:23-34 is `{brain ? <BrainEditor .../> : <p>Brain not initialised.</p>}` — an unstyled paragraph, no card, no button, no explanation. Reachable whenever a Brand row exists without its BrandBrain relation (createBrand nests the create at brand-brain.ts:103-123, so a partial failure or an imported/legacy brand lands here).

**What the owner experiences.** The owner taps "Brand Brain" in the nav and gets four words of database status on an otherwise empty screen. There is no action, no support path, and no indication whether her data is lost.

**Fix.** Replace with a card: "We haven't set up your business profile yet" plus a primary "Set it up now" button that POSTs an empty brain and reloads into the editor, falling back to a link to onboarding.

### P2 — No unsaved-changes guard on either long editor

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:75`

**What the code does.** Both editors hold all edits in local state until an explicit save — `useState<BrandBrainInput>(initial)` (brain/editor.tsx:68) and `useState<SalonProfile>(initial)` (salon/setup.tsx:44) — and neither registers a beforeunload handler nor intercepts nav clicks. Every sidebar link in shell.tsx:129-137 is a plain `<Link>` that will discard the form.

**What the owner experiences.** The owner spends fifteen minutes filling in her audience, voice and menu on a phone, taps the nav to check something on Trends, and everything is gone with no prompt. The sticky Save button (editor.tsx:401-405) is the only exit and it scrolls with a very long form.

**Fix.** Track dirtiness against `initial`, register a beforeunload listener while dirty, and show an unsaved-changes badge next to the sticky Save button so the state is visible before she navigates.

---

## Billing and the credit / premium-seconds model

`P0 2 · P1 9 · P2 4`

The billing page is structurally good for a non-technical owner: it shows plan, balance, 30-day consumption, and — unusually well done — a premium-footage allowance in seconds with a real ceiling ("Ns left of Ms this period · a 30s Reel normally uses 3-7s"), which is exactly what the spec asks for. Pricing is rendered through Intl en-IN currency formatting and reads correctly (₹2,499). Where it breaks down is honesty of the numbers and the moment of spend. Premium seconds and 4 credits/second are debited for hybrid Reel formats whose render path never calls a premium video provider at all; paid-for premium seconds silently vanish when the owner changes plan mid-period; the "1 credit ≈ ₹5" anchor is wrong for four of five plans, including the Business plan the Mumbai salon pilot is on; and a fully-built pre-flight estimate API (estimatePremiumRender) exists but no UI calls it — the Studio render button quotes base credits only and then charges more. So the credit unit is explained as a price but never as a meaning, and there IS surprise-after-the-fact billing.

### P0 — Premium seconds and 4 credits/second are charged for hybrid Reels that never touch a premium video provider

`packages/core/src/content/generation.ts:357`

**What the code does.** generateFinal debits unconditionally for any video format: line 357 `if (premiumSeconds > 0) await assertPremiumSeconds(style.organizationId, premiumSeconds);` and line 358 `const required = meta.baseCredits + Math.ceil(premiumSeconds * 4);`, charged at line 565 via consumeCredits. But the only call to a premium video generator is line 465: `if (format === "GENERATIVE_VIDEO" || format === "AI_UGC")`. Meanwhile packages/shared/src/reel-architecture.ts:136 planReel allocates premiumSeconds to EVERY video format (line 153-155: `justification >= 0.55` → `premiumBudget = PREMIUM_SECONDS_POLICY.standardMin` = 3s), and packages/core/src/creative-router.ts:105-106 calls planReel for any `meta.isVideo` format. Nothing ever writes the actual premium seconds back: packages/core/src/content/generation.ts:563 updates the version to `stage: "FINAL"` without touching premiumSeconds, and packages/core/src/credits.ts:166-174 sums exactly that stored planned value into usedSeconds.

**What the owner experiences.** The salon owner's normal Reel is a TEMPLATE_REEL or SLIDESHOW, not GENERATIVE_VIDEO. Every one of those renders deterministically through sharp+ffmpeg, yet burns 3s off the 48s Business allowance and 12 extra credits. After ~16 ordinary Reels the billing page shows '0s left' in amber and the router starts downgrading her creatives, for premium footage that was never generated and cost the business nothing. She is paying, and being rate-limited, for a service that did not run.

**Fix.** Meter actual premium seconds, not planned. After the render, write the real figure onto the ContentVersion (0 when no premium provider ran — generateFinal already tracks this in `generativeVideoUsed`, and premium-render.ts:41-43 already knows the deterministic path 'is not real generated footage'), and charge `Math.ceil(actualPremiumSeconds * 4)` rather than the planned amount. Either that, or stop planReel from allocating premiumSeconds to formats whose render branch cannot consume them.

### P0 — Premium seconds the owner paid for are destroyed by any plan change mid-period

`packages/core/src/credits.ts:160`

**What the code does.** getPremiumBudget only counts packs bought inside the current period: `where: { organizationId, kind: "CREDIT_PACK", status: "PAID", paidAt: { gte: periodStart } }` (line 160), with periodStart = `sub?.currentPeriodStart` (line 155). But packages/core/src/billing.ts:103 resets that on every plan purchase — the upsert update branch sets `currentPeriodStart: new Date()` — and packages/core/src/billing.ts:181 (changePlanDirect) does the same. Credits survive because they live in the append-only ledger; premium seconds do not, because they are derived from paidAt.

**What the owner experiences.** The owner buys PACK_500 on the 3rd (₹1,999 for '500 credits + 30s premium', shown verbatim on the pack button at billing/actions.tsx:121), then upgrades to Business on the 10th. Her 30 purchased seconds disappear from the allowance card with no ledger entry and no explanation — the very thing she just paid for. The same reset runs the other way too: usedSeconds is also filtered by periodStart, so a plan change hands out a fresh full allowance and wipes recorded usage, so a downgrade/upgrade cycle refills premium footage for free.

**Fix.** Record premium seconds in a durable ledger the way credits already are (a PremiumSecondLedger, or premium-second entries on CreditLedgerEntry) instead of recomputing them from paidAt/periodStart. At minimum, carry unconsumed purchased seconds forward across a plan change and carry usedSeconds forward with them, and show the carry-over as a row so the owner can see it was not lost.

### P1 — Studio quotes base credits at the moment of spend, then charges more — and the built pre-flight estimate API is never called

`apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:895`

**What the code does.** The render button reads `Approve preview & render final ({CONTENT_FORMAT_META[item.format]?.baseCredits} cr)` (lines 894-895) — base credits only. The actual charge is packages/core/src/content/generation.ts:358, `meta.baseCredits + Math.ceil(premiumSeconds * 4)`. For a TEMPLATE_REEL with the standard 3s premium envelope that is 8 cr shown vs 20 cr charged. The correct figure is already stored on the row (ContentVersion.estimatedCredits, written at generation.ts:227 and carried forward at content/service.ts:118 and generation.ts:622) and the opportunity card shows it (blitz.tsx:294, 475). A complete pre-flight endpoint exists — apps/web/src/app/api/brands/[brandId]/content/[contentId]/estimate/route.ts, commented '/** Pre-flight premium cost estimate shown before any spend (BRD §4). */', returning totalCredits, premiumSecondsRemaining, creditBalance and blockers — and grep across apps/web/src finds zero client callers.

**What the owner experiences.** The owner reads '8 cr', clicks, and 20 credits leave her balance. Two screens in the same product quote two different prices for the same action, so neither number can be trusted. This is precisely the 'surprised after generation' case the spec forbids, and the fix is already written and sitting unused.

**Fix.** Call GET /api/brands/[brandId]/content/[contentId]/estimate when the render panel mounts and render its response inline: total credits, the premium-seconds draw against the remaining allowance, the resulting balance, and any `blockers`. Failing that, at least label the button with `v.estimatedCredits` — the value is already on the item passed into the editor.

### P1 — "1 credit ≈ ₹5" is wrong for four of five plans, and inflates the 30-day spend figure by ~40%

`apps/web/src/app/app/billing/page.tsx:35`

**What the code does.** The page header hardcodes `1 credit ≈ ₹5` (line 35) and the consumption card multiplies by the same literal: `hint={`≈ ${formatInr(b.consumedLast30Days * 5)}`}` (line 52). From packages/shared/src/plans.ts the real rates are Starter ₹999/200 = ₹5.00, Business ₹2,499/700 = ₹3.57, Growth ₹5,999/2,000 = ₹3.00, Agency ₹14,999/6,000 = ₹2.50; packs are ₹4.99, ₹4.00 and ₹3.50 per credit (lines 110-112). ₹5 is true only for Starter and PACK_100.

**What the owner experiences.** The Mumbai salon pilot is the Business plan (its audience string is literally 'Serious local business (salon, cafe, studio)'). She burns 300 credits and the page tells her that was '≈ ₹1,500' when she actually paid ₹1,071 for them. She is being told the product costs her 40% more than it does, on the one screen where she decides whether GrowthOS is worth keeping — and the number moves the wrong way when she upgrades.

**Fix.** Derive the rate from her actual plan (`b.plan.priceInrMonthly / b.plan.creditsPerMonth`) rather than a literal 5, and phrase the header per-plan: 'On Business, your 700 monthly credits work out to about ₹3.60 each.' Remove the hardcoded `* 5` at line 52.

### P1 — A credit is priced but never explained — nothing says what one credit actually buys

`apps/web/src/app/app/billing/page.tsx:47`

**What the code does.** The balance card is `value={b.balance.toLocaleString("en-IN")}` with `hint={`${b.plan.creditsPerMonth} granted monthly`}` (lines 45-47). The header (line 35) gives only a rupee conversion. Nowhere on the page is a credit tied to an output, even though CONTENT_FORMAT_META in packages/shared/src/constants.ts:55-120 has the exact per-format costs (Text post 1, Image 2, Carousel 4, Slideshow Reel 6, Template Reel 8, Voiceover Reel 12). Compare the premium card one line below, which does this well: 'a 30s Reel normally uses 3-7s'.

**What the owner experiences.** '640 credits' is a meaningless number to a salon owner. She cannot answer 'how many Reels do I have left this month?' or 'should I buy a pack before Diwali?' — the two questions the page exists to answer. The premium-seconds card proves the team knows how to do this; the credit card just doesn't.

**Fix.** Add a per-format cost strip under the balance card built from CONTENT_FORMAT_META — 'Template Reel 8 cr · Carousel 4 cr · Image 2 cr' — plus a translated headline on the card itself: '640 credits ≈ 26 more Template Reels this month.'

### P1 — Mock checkout asks for money without saying what is being bought

`apps/web/src/app/app/billing/mock-checkout/page.tsx:27`

**What the code does.** The whole item description is `{labelize(po.kind)}: {po.itemKey}` (lines 27-29), which renders 'Credit Pack: PACK_500', followed by `Amount {formatInr(po.amountInr)}` (line 31). The PaymentOrder row carries only itemKey, so the entitlement (500 credits + 30s premium footage, packages/shared/src/plans.ts:111) is never restated. The same raw key leaks into the Orders table at billing/page.tsx:154, `{labelize(o.kind)} · {o.itemKey}`.

**What the owner experiences.** This is the last screen before ₹1,999 leaves her account and it shows her a database enum. She cannot confirm she clicked the right pack, and after the fact her order history is a list of PACK_500 / BUSINESS strings she cannot decode.

**Fix.** Look up the pack or plan from CREDIT_PACKS / PLANS by itemKey and render a real line item: 'Credit pack — 500 credits + 30 seconds of premium footage · ₹1,999'. Apply the same lookup to the Orders table at billing/page.tsx:154.

### P1 — Mock checkout has no way out except the browser back button

`apps/web/src/app/app/billing/mock-checkout/page.tsx:34`

**What the code does.** The card body is a single branch (lines 34-40): either the text 'Already paid.' or `<MockPayButton>`, whose label is 'Simulate successful payment' (mock-checkout/pay.tsx:29). There is no cancel link, no back-to-billing link, and the page is reached by `router.push(r.checkoutUrl)` from billing/actions.tsx:28, so it replaces the billing page in the flow.

**What the owner experiences.** An owner who clicks the wrong plan is on a payment page with exactly one button, and that button spends. On a phone, where she is most of the time, the only escape is a system gesture. The one visible action is also the one she does not want.

**Fix.** Add a secondary 'Cancel' link back to /app/billing next to the pay button, and mark the order CANCELLED when it is used so the Orders table does not accumulate orphaned CREATED rows.

### P1 — Mock checkout loads any organization's payment order with no tenancy check

`apps/web/src/app/app/billing/mock-checkout/page.tsx:18`

**What the code does.** `await requireUser()` (line 15) is the only gate, then line 18: `await prisma.paymentOrder.findFirst({ where: { OR: [{ externalId: order }, { id: order }] } })`. There is no organizationId filter and no authorizeOrg call, unlike every other billing path (packages/core/src/billing.ts:8, :45, :146 all call authorizeOrg). The page then renders that order's kind, itemKey and amount. Paying is safe — completeMockCheckout at billing.ts:146 does authorize — but reading is not.

**What the owner experiences.** Any signed-in user who obtains an order id (a shared link, a logged URL, a support screenshot) sees another business's plan choice and what they paid. For a multi-tenant agency product where one operator serves 50 client brands, that is a cross-tenant billing leak, and it breaks the authorization pattern the rest of the codebase holds to.

**Fix.** Resolve the order through an authorized helper: fetch it, then `await authorizeOrg(user.id, order.organizationId, "org:billing")` before rendering, redirecting to /app/billing on failure — the same check completeMockCheckout already performs.

### P1 — The credit pre-check before a render uses the wrong number, so the friendly failure never fires and a paid render can complete uncharged

`apps/web/src/app/api/brands/[brandId]/content/[contentId]/render/route.ts:13`

**What the code does.** The enqueue route checks only base credits: `await assertCredits(ctx.organizationId, CONTENT_FORMAT_META[item.format]?.baseCredits ?? 4)`. The job then asserts the real amount at generation.ts:359 and consumes at :565. Worse, the consumed total is not the asserted total — `let credits = required` (line 377) is then incremented by provider work at lines 407, 441 and 475 — while the version is flipped to `stage: "FINAL"` at line 563, BEFORE consumeCredits runs at line 565.

**What the owner experiences.** An owner with 9 credits queueing a 20-credit Reel gets past the instant check, waits for a background job, and then sees a failure — instead of being told immediately and offered a pack. And when the extra provider credits push the total past her balance, consumeCredits throws after the video is already rendered and marked FINAL: the premium seconds are consumed (credits.ts:166-174 counts FINAL versions), no credits are charged, and the content item never reaches APPROVED. Her allowance drops and she has nothing to show for it.

**Fix.** Pre-check the same figure generateFinal will charge — reuse estimatePremiumRender's totalCredits in the route — and move consumeCredits before the expensive render (reserve up front, refund the delta on failure via the existing REFUND reason), so a credit shortfall can never land after the media is produced.

### P1 — Running out of credits produces a dead-end message with no way to buy more

`packages/shared/src/errors.ts:44`

**What the code does.** `super(`Insufficient credits: ${required} required, ${available} available`, { status: 402, code: "INSUFFICIENT_CREDITS" })`. In the Studio this surfaces raw through `toast.error(e instanceof Error ? e.message : "Failed")` (the same pattern used at billing/actions.tsx:78). The parallel premium error is better written (credits.ts:197 names the plan and the period) but still ends without an action.

**What the owner experiences.** The owner is mid-task, wants her Reel, and gets a sentence of accounting with no button. She has to work out on her own that credit packs exist, find Billing in the nav, and pick one — at the exact moment she is most likely to give up on the post.

**Fix.** Give the 402 a next action the UI can render: catch INSUFFICIENT_CREDITS in the Studio and show 'You need 20 credits and have 9. Buy 100 credits + 6s premium for ₹499' as a toast action linking to /app/billing, prefilled with the smallest pack that covers the shortfall.

### P1 — The credit ledger — the only place explaining what was charged — is unreadable

`apps/web/src/app/app/billing/page.tsx:94`

**What the code does.** The amount column header is the bare Greek letter: `<TableHead className="text-right">Δ</TableHead>` (line 94). The description cell, which holds the only human explanation (generation.ts:568 writes e.g. 'Final render (Template Reel): Monsoon hair care for frizzy...'), is clipped with no tooltip or expansion: `className="max-w-[220px] truncate text-xs"` (line 109). On a phone this table is inside an overflow-x-auto wrapper (components/ui/table.tsx:6), so five columns must be scrolled sideways.

**What the owner experiences.** 'Δ' means nothing to a salon owner, and the descriptions truncate at exactly the point where they would identify which post the charge belongs to — so the one screen that answers 'what did I pay for?' answers it in symbols and ellipses, on a device where she also has to scroll horizontally to reach it.

**Fix.** Rename the column 'Credits' (or 'Change'), add `title={e.description}` to the description cell and let it wrap on small screens, and collapse the table to a stacked card list below `sm:` — date and description on one line, signed credit change on the next.

### P2 — Developer-facing copy in the customer billing header

`apps/web/src/app/app/billing/page.tsx:35`

**What the code does.** `description={`Platform subscription + generation credits. 1 credit ≈ ₹5. Provider: ${b.provider === "RAZORPAY" ? "Razorpay" : "Mock checkout (Razorpay keys not set)"}.`}` — the string 'Razorpay keys not set' is rendered to the owner, and the checkout button she reaches says 'Simulate successful payment' (mock-checkout/pay.tsx:29).

**What the owner experiences.** During the pilot the salon owner reads a message about missing API keys on her billing page. It reads like the product is broken and makes her doubt whether her subscription is real.

**Fix.** When the provider is MOCK, show owner-facing copy — 'Pilot account — no payment required' — and keep the keys-not-set diagnostic in the admin surfaces (apps/web/src/app/admin/) where an operator will see it.

### P2 — The premium allowance says "this period" but never says when the period resets

`apps/web/src/app/app/billing/page.tsx:57`

**What the code does.** `hint={`${b.premiumBudget.usedSeconds}s used of ${b.premiumBudget.planSeconds + b.premiumBudget.purchasedSeconds}s this period · a 30s Reel normally uses 3-7s`}`. getPremiumBudget already returns `periodEnd` (packages/core/src/credits.ts:184) and the page already imports formatDateTime and uses it for the plan renewal date on line 41 — the value is simply not rendered here.

**What the owner experiences.** When the card turns amber at 0s left, the owner cannot tell whether she waits two days or twenty-six — which decides whether she buys a pack or just waits. The information is already in hand.

**Fix.** Append the reset date to the hint: `... this period · resets ${formatDateTime(b.premiumBudget.periodEnd)}`, and when remainingSeconds is 0 point at the smallest pack that would unblock her.

### P2 — No GST invoice anywhere in an India-first paid product

`apps/web/src/app/app/billing/page.tsx:147`

**What the code does.** The Orders table renders date, provider, kind, itemKey, status and amount (lines 147-163) with no download or invoice link, and PaymentOrder (packages/db/prisma/schema.prisma:1268-1279) stores no GSTIN, tax breakdown or invoice number. A grep for gst/invoice/hsn/tax across apps/web/src, packages/core/src and packages/shared/src returns no billing-related hits.

**What the owner experiences.** An Indian salon paying ₹2,499/month needs a GST invoice to claim input credit and to satisfy her accountant. Without one the spend is not claimable, which is a concrete reason for a small business to churn regardless of how well the product performs.

**Fix.** Capture the organization's GSTIN during onboarding, store tax fields on PaymentOrder, and add a per-order invoice download to the Orders table showing the taxable value, CGST/SGST or IGST split, and a sequential invoice number.

### P2 — Members without billing permission get dead buttons with no explanation

`apps/web/src/app/app/billing/actions.tsx:70`

**What the code does.** `disabled={!canBill}` on the plan button (line 70) and the pack button (line 107), where canBill is `["OWNER", "ADMIN"].includes(org.role)` (billing/page.tsx:30). Nothing on the page states the restriction or names who can act.

**What the owner experiences.** A salon manager on the account sees every plan and pack rendered normally but greyed out, with no reason given and no one named to ask. She will report it as a bug.

**Fix.** When canBill is false, show one line above the plan grid — 'Only the account owner can change the plan or buy credits' — and wrap the disabled buttons in a tooltip carrying the same sentence.

---

## MediaAsset URL portability

`P0 2 · P1 4 · P2 0`

The absolute-URL problem described in the brief has already been fixed in the working tree (uncommitted: `packages/core/src/media-url.ts`, `packages/core/src/media-url.test.ts`, `packages/db/prisma/migrations/20260907090000_media_url_portability/`, plus 16 modified files). I swept every read and write site exhaustively and confirm the sweep is complete: no code path reads or writes `MediaAsset.url` any more, the column is gone from the schema, `storageKey` is the sole identity, publishing correctly derives short-lived signed URLs instead of frozen ones, and `trackingUrl()` was already read-time. So the headline defect is closed. What remains are real gaps around it: the production storage driver (S3/R2) resolves to a private bucket origin and will 403 every image in the app; the destructive DROP COLUMN ships in the same release as the code change with no expand/contract and no rollback path; the migration safety script never inserts a MediaAsset so it verifies none of this; and `StoredObject.url` still exists, which is the exact footgun that planted the original bug.

### P0 — S3/R2 (the production driver) resolves media to a private bucket origin — every image in the app 403s the moment STORAGE_DRIVER=s3

`packages/integrations/src/storage/index.ts:189`

**What the code does.** `mediaUrl(asset)` is `getStorage().publicUrl(asset.storageKey)` (packages/core/src/media-url.ts:29). Under S3, `S3StorageDriver.publicUrl` returns `${this.opts.publicUrl ?? `https://${bucket}.s3.${region}.amazonaws.com`}/${key}` (index.ts:189-192). But `put()` writes with no ACL — the code says so itself at index.ts:162: "No ACL is set: S3 and R2 default to private, which is what customer media must be." So the canonical URL is an unsigned URL to a private object. Every consumer renders it into a bare `<img src>`: apps/web/src/app/app/b/[brandId]/studio/page.tsx:81, .../studio/[contentId]/editor.tsx:494, 822, 850, 856, .../integrations/page.tsx:144. `apps/web/next.config.ts` sets `images: { remotePatterns: [] }`, so there is no proxy in front of it either. The media route that CAN authorize and stream these bytes is explicitly declared out of the loop for S3 — apps/web/src/app/media/[...key]/route.ts:30: "With S3/R2 storage the canonical URL points at the bucket and this route is unused." docs/DEPLOYMENT.md:56-58 lists `STORAGE_DRIVER=s3` as required before real customers.

**What the owner experiences.** The whole point of the portability work is that moving origins becomes a config change. It does — for local disk. But the one origin switch that actually ships (local -> S3/R2, the documented gate before onboarding real salons) swaps in an origin the browser cannot read. The salon owner opens Studio and every thumbnail, every preview, every finished Reel is a broken image icon. Nothing in the DB is wrong; the bytes are fine; the app just looks destroyed. The tempting one-line workaround — point `S3_PUBLIC_URL` at a public bucket/CDN — is worse: it makes every customer before/after photo world-readable by URL, silently voiding the consent gate in packages/core/src/asset-rights.ts:55-70 and the "private by default" contract at index.ts:39-43.

**Fix.** Make the canonical URL driver-independent and keep driver-specific URLs for off-platform fetches only. (1) Stop routing `publicUrl` through the driver for in-app display. Either move it out of `StorageDriver` entirely, or give both drivers the same implementation: `${appUrl()}/media/${safeKey(key)}`. `mediaUrl()` then returns an app-origin URL under every driver, which is what the existing tests already assert (packages/core/src/media-url.test.ts:35-37) and what keeps origin-portability true in production, not just on a laptop. (2) Delete the "this route is unused" claim at apps/web/src/app/media/[...key]/route.ts:30 and make the route driver-aware: after the existing signature/session/tenant authorization at lines 37-56, when `getStorage().name === "s3"` respond `NextResponse.redirect(await getStorage().signedUrl(path, 60), 302)` instead of `get()`-ing the bytes into the Node process. That keeps authorization on our side, keeps bytes off the Next server, and costs one short-lived presigned URL per view. Keep the `cache-control: private` handling from lines 64-67 on the redirect. (3) Leave publishing alone — packages/core/src/content/publishing.ts:57-60 already calls `mediaSignedUrl`, which under S3 correctly presigns against the bucket, so Instagram/YouTube keep pulling bytes directly. That split (app-origin canonical, driver-native signed) is the right shape. (4) Redefine `S3_PUBLIC_URL` in .env.example:50 and docs/LIVE_PROVIDER_ACTIVATION.md:124 as "optional CDN origin used only for objects under the deliberate `public/` prefix", and never let `mediaUrl` reach for it — otherwise it silently re-opens the consent hole.

### P0 — DROP COLUMN ships in the same release as the code change — no expand/contract, so a rolling deploy breaks and a rollback is impossible

`packages/db/prisma/migrations/20260907090000_media_url_portability/migration.sql:24`

**What the code does.** `ALTER TABLE "MediaAsset" DROP COLUMN "url";` is the last statement of the migration, and `git status --porcelain` shows the migration directory and all 16 code changes are one uncommitted change set. Prisma Client always emits explicit column lists (`SELECT "public"."MediaAsset"."id", ..., "url", ... FROM`), generated from the schema at build time. There is no `IF EXISTS` on the DROP, and Prisma has no down-migration. scripts/migration-check.sh proves only forward paths (lines 22-56).

**What the owner experiences.** Deploy order is DB-first (`prisma migrate deploy`), then app. Between those two moments, and for the whole of any rolling restart, every still-running web and worker instance is a pre-drop build issuing `SELECT ... "url" ...` against a table that no longer has the column: Postgres returns `column MediaAsset.url does not exist` and EVERY media read 500s — Studio, the editor, export, and `processPublication` in the worker. Worse, once the migration is applied there is no way back: rolling the app binary back to the previous release does not restore the column, so a bad deploy has no undo. For a one-salon pilot with a founder doing the deploy by hand, that is a self-inflicted outage with no exit.

**Fix.** Split into expand/contract across two releases, which also gives you a rollback window.

Release 1 (expand — code only, no DDL): ship exactly the code that is in the tree now, but first make the column nullable rather than dropping it. Replace this migration's body with `ALTER TABLE "MediaAsset" ALTER COLUMN "url" DROP NOT NULL;` and mark the field `url String?` in schema.prisma with a `/// DEPRECATED — do not read, do not write; dropped in release 2` doc comment. Nothing writes it (verified below), everything reads through `mediaUrl()`, and an old binary rolled back still finds the column present and populated for every pre-existing row.

Release 2 (contract — DDL only, after release 1 has been stable through at least one full restart): a new migration containing the existing guard plus `ALTER TABLE "MediaAsset" DROP COLUMN IF EXISTS "url";`. Add `IF EXISTS` so a re-run or a baselined database cannot fail the deploy.

Keep the guard block as written (migration.sql:10-22) — refusing to drop when any row lacks a `storageKey` is the right instinct — but tighten it. It currently proves only that a key exists, not that the key and the dropped URL agreed. Add a second check before the drop, so a row whose `url` pointed somewhere the key does not derive is surfaced instead of silently losing its only correct pointer:

  SELECT count(*) INTO mismatched FROM "MediaAsset" WHERE "url" IS NOT NULL AND "url" NOT LIKE ('%/media/' || "storageKey");
  IF mismatched > 0 THEN RAISE EXCEPTION 'Refusing to drop "MediaAsset"."url": % row(s) have a url that does not derive from storageKey.', mismatched; END IF;

The column should be dropped, not retained as a cache. A cached absolute URL is the bug: it has to be invalidated on every origin change and on every driver switch, and there is no cheap way to know it went stale — `publicUrl(storageKey)` is a pure string build with no I/O, so the cache buys nothing.

Exhaustive site inventory confirming the code half is complete (I grepped `mediaAsset`, `\.url`, `url:`, `obj.url`, `queryRaw`, and `appUrl(|APP_URL` across packages/ and apps/):

Former READ sites, all now resolving at runtime — packages/core/src/asset-rights.ts:103 (`mediaUrl(a)`), packages/core/src/export-publishing.ts:96 and :170 (`mediaUrl(a)` / `mediaUrl(cover)`), packages/core/src/content/service.ts:37 (`withMediaUrls(assets)` — this is the one that keeps every client component reading `asset.url` unchanged), packages/core/src/content/publishing.ts:57-60 and :79-81 (`mediaSignedUrl`, 6h TTL), apps/web/src/app/app/b/[brandId]/studio/page.tsx:41-46 (select changed from `url` to `storageKey`), apps/web/src/app/app/b/[brandId]/integrations/page.tsx:38-44 (`.then(withMediaUrls)`), apps/web/src/app/api/brands/[brandId]/assets/route.ts:37. No remaining reader.

Former WRITE sites, all now storing `storageKey` only — apps/web/src/app/api/brands/[brandId]/assets/route.ts:26-36, packages/core/src/content/generation.ts:69-78 (`storeAsset`), packages/core/src/seed/demo.ts:316 and :345, packages/core/src/scripts/restaurant-proof.ts:80, and the fixtures in media-lifecycle.itest.ts:23, multi-vertical.itest.ts:268, pilot-activation.itest.ts:144 and :362. No remaining writer. No raw SQL touches the column (only `SELECT 1` health probes and an advisory lock).

The runtime helper is the right shape as written (packages/core/src/media-url.ts): `AssetRef { storageKey }` as the minimum contract so it accepts a narrowed `select`, `mediaUrl` for session-authorized in-app display, `mediaSignedUrl` for off-platform fetch, and `withMediaUrl`/`withMediaUrls` to attach at the server edge without mutating the row (asserted at media-url.test.ts:50).

Other persisted absolute origins — I grepped `appUrl(` and `APP_URL` and found none written to the DB. `packages/core/src/attribution.ts:118` `trackingUrl(code)` builds `${appUrl()}/r/${code}` at read time and is never persisted; `TrackingLink.destinationUrl` (schema.prisma:952) stores the customer's own external destination, correctly. The remaining `String` url columns are all genuinely foreign origins: `Competitor.url` (355), `CompetitorPost.url` (370), `Trend.sourceUrl`/`thumbnailUrl` (419, 437), `Generation.resultUrl` (848), `Publication.externalUrl` (886), `User.avatarUrl` (327). None is APP_URL-derived. That half is clean.

### P1 — scripts/migration-check.sh never inserts a MediaAsset, so it prints MIGRATION_CHECK_OK without exercising the repo's first destructive migration

`scripts/migration-check.sh:44`

**What the code does.** Step 2 ("seeded database -> current schema, without losing rows") inserts exactly four rows — User (line 44), Organization (45), Workspace (46), Brand (47-48) — then asserts only `Brand` count and the `vertical` backfill (lines 50-56). No MediaAsset row is ever created, so the new migration's guard (migration.sql:10-22) counts zero rows, the `RAISE EXCEPTION` path is never taken, and `DROP COLUMN "url"` runs against an empty table. The script exits `MIGRATION_CHECK_OK` (line 63).

**What the owner experiences.** This is the one gate standing between a hand-run `prisma migrate deploy` and the pilot's live database, and it is green for a migration it did not test. If the guard's SQL had a typo, or a real row had a NULL storageKey, the founder would find out on the production database rather than on a throwaway one. The check's own stated purpose (line 6: "an EXISTING database with data upgrades without losing any of it") is not met for the table this release actually changes.

**Fix.** Extend the step-2 seed to cover the table under change. After the Brand insert at line 48, add a MediaAsset row written the way the OLD schema wrote it — `INSERT INTO "MediaAsset" (id, "brandId", kind, "storageKey", url, "mimeType", "sizeBytes", source, "createdAt") VALUES ('m_mig','b_mig','IMAGE','org/o_mig/brand/b_mig/uploads/x.png','http://localhost:3000/media/org/o_mig/brand/b_mig/uploads/x.png','image/png',10,'UPLOAD', now());` — then after `prisma migrate deploy` (line 51) assert both that the row survived and that its durable identity is intact: `KEY=$(psql ... -t -c "select \"storageKey\" from \"MediaAsset\" where id='m_mig';")` with `[ "$KEY" = "org/o_mig/brand/b_mig/uploads/x.png" ] || { echo "FAIL: storageKey lost"; exit 1; }`. Add a third case that proves the guard fires: on a copy, set `storageKey=''` and assert `prisma migrate deploy` exits non-zero. A guard that has never been observed to refuse is not a guard.

### P1 — StoredObject still carries a `url` field — the exact footgun that planted the original bug, left loaded for the next writer

`packages/integrations/src/storage/index.ts:22`

**What the code does.** `export interface StoredObject { key: string; url: string; sizeBytes: number; mimeType: string }` (index.ts:20-25), and both drivers still compute it: `return { key: k, url: this.publicUrl(k), ... }` at index.ts:75 (local) and index.ts:172 (S3). The original bug was written exactly this way — `git diff packages/core/src/seed/demo.ts` shows the removed lines were `url: logoObj.url,` and `url: obj.url,`. After this change set, the only remaining consumer of the field in the entire repo is an assertion in packages/integrations/src/integrations.test.ts:186.

**What the owner experiences.** The schema comment (schema.prisma:710-712) and the helper doc (media-url.ts:14, "Never store what any of these return") are the only things preventing a regression, and comments do not fail builds. The next person adding an upload path will write `storageKey: obj.key, url: obj.url` because the object hands them both and the names line up — and reintroduce a frozen origin in a column that will have to be dropped again. Removing the field turns that mistake into a compile error instead of a comment someone has to have read.

**Fix.** Delete `url` from `StoredObject` (index.ts:22) and from the two `put()` returns (index.ts:75, index.ts:172), so `put()` returns only durable facts: `{ key, sizeBytes, mimeType }`. Nothing in packages/ or apps/ breaks — verified by grep, the sole consumer is a test. Update packages/integrations/src/integrations.test.ts:185-186 to assert on the resolver instead: `expect(driver.publicUrl(obj.key)).toBe("http://localhost:3000/media/brand/a.txt")`. Keep `publicUrl`/`signedUrl` as the only ways to obtain a URL, which makes "a URL is derived, never stored" a property of the type system rather than of documentation.

### P1 — media-url.test.ts deletes STORAGE_DRIVER on every case, so the driver that ships to production is the one path with zero coverage

`packages/core/src/media-url.test.ts:14`

**What the code does.** The `runningAt()` helper does `process.env.APP_URL = origin; delete process.env.STORAGE_DRIVER; resetStorageCache();` (lines 12-16) and every one of the five cases calls it (lines 22, 28/30/32, 45, 54, 64). With `STORAGE_DRIVER` deleted, `getStorage()` falls to the `else` branch at index.ts:268-270 and always builds a `LocalStorageDriver`. The S3 branch (index.ts:259-267) is never constructed in this file, and packages/integrations/src/storage/storage.test.ts covers key parsing and signing, not URL resolution under S3.

**What the owner experiences.** The suite reads as a strong proof of the property — "follows the app across origins with no database rewrite" (line 26) — and it is, for a laptop. It is precisely why the S3 defect in finding 1 survived review: the test that would have caught it is structurally unable to run against the driver in question. A green suite here is actively misleading about production readiness.

**Fix.** Add a case that constructs the S3 driver and asserts the invariant that actually matters: that the canonical URL is on the app's own origin regardless of driver, and that only the signed URL is driver-native. Something like — set `STORAGE_DRIVER=s3`, `S3_BUCKET=growthos-media`, `S3_REGION=ap-south-1`, `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` to dummies, `resetStorageCache()`, then `expect(new URL(mediaUrl(asset)).origin).toBe(process.env.APP_URL)` and `expect(new URL(mediaUrl(asset)).pathname).toBe("/media/" + asset.storageKey)`. Written today that test fails, which is the point — it is the regression test for finding 1. Pair it with an assertion that `mediaSignedUrl` under S3 does NOT hit the app origin (it should presign against the bucket), so the two-URL split stays deliberate.

### P1 — restaurant-proof.ts mints ownerless storage keys, which are now readable by any signed-in user of any organization

`packages/core/src/scripts/restaurant-proof.ts:84`

**What the code does.** `storageKey: `seed/rest-${i}.png`` — no `org/` or `brands/` prefix. `parseStorageKey` (packages/integrations/src/storage/keys.ts:79-101) falls through every branch and returns `{ organizationId: null, brandId: null, isPublic: false, isLegacy: true }`. In the media route, `parsed.brandId` is null so the `authorizeBrand` check at route.ts:45-51 is skipped, and `else if (!parsed.isLegacy)` at route.ts:52-54 is false, so the request falls straight through to `getStorage().get(path)` at route.ts:58 — served to any session, with the comment at route.ts:55 explaining that as intentional for "demo and seed fixtures". Every other writer does this correctly via `tenantMediaKey`: assets route line 19-24, generation.ts lines 304, 415, 446, 520, 541; demo.ts:311 uses the legacy `brands/<brandId>/…` layout which at least carries the brand id.

**What the owner experiences.** This change set promotes `storageKey` from a bookkeeping detail to the single source of both identity AND authorization — keys.ts:6-11 says so explicitly ("authorization is a property of the key itself"). That raises the cost of minting a malformed key from cosmetic to a tenancy hole, and this is the one writer still doing it. Today the blast radius is a proof script's three fixture images, so it is not a live customer-data leak. But the pattern is now load-bearing, and the `isLegacy` fall-through at route.ts:52-55 is a standing invitation to leave it in place.

**Fix.** Use the same helper every other writer uses: `storageKey: tenantMediaKey({ organizationId: brand.organizationId, brandId: brand.id, scope: "uploads", name: `rest-${i}.png` })`. Then, once no writer emits an ownerless key, tighten route.ts:52-54 to `return new NextResponse("Not found", { status: 404 })` for any key with no owner in the path and drop the `isLegacy` escape hatch — with the legacy `brands/<brandId>/…` branch (keys.ts:93-100) retained, since it does carry an owner and the demo seed still writes it. That makes "authorization is a property of the key" true without exception, which is what the rest of this design already assumes.

---

## Customer-facing copy and terminology across apps/web/src

`P0 2 · P1 17 · P2 4`

GrowthOS's customer app is functionally complete and its information architecture is sound, but the copy across it was written by and for the people who built it. Roughly half of the strings a Mumbai salon owner would read are engine vocabulary — attribution, touches, opportunities, provenance, credits, providers, adapters, routers, north-star metrics — and eleven distinct database enums (Platform, TouchType, TrendStatus, ContentObjective, TrackingLinkKind, PlanKey, OrgType, version stage, order status, insight kind, WhatsApp message status) are rendered as raw ALL_CAPS values in customer UI, often directly beside the same values correctly passed through labelize(), which reads as broken rather than technical. Two surfaces cross from confusing into damaging: the Integrations page instructs the owner to add keys to .env and cites SHOPIFY_API_KEY, sharp + ffmpeg and /api/webhooks/leads, and the Settings data-rights card points her at docs/OPEN_DECISIONS.md while stating her retention policy is undecided; a third leaks an internal spec citation ("BRD §9.3") onto the daily swipe screen. The genuinely good work is worth protecting: the provenance badge labels ("You supplied", "Simulated", "Demo data"), the lead-erasure dialog, and the booking/payment conversion flow with its PAYMENT_METHOD_LABELS map are all written for the owner and should be the model for the rest.

### P0 — Integrations page is written for a backend engineer and blocks the owner's "connect my Instagram" task

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/integrations/page.tsx:56`

**What the code does.** Page description (line 56): "Everything works in mock mode without credentials. Add keys in .env to switch a provider to live — same interface, same state machine." Card at 159-160: <CardTitle>Providers</CardTitle> / "Adapter status from environment configuration." The status grid at 163-178 renders raw infra names as badges: ["LLM", ai.llm], ["Speech (TTS)", ai.speech], ["Instagram Graph", meta ? "meta" : "mock"], ["YouTube Data API", yt ? "google" : "mock"], ["Storage", ... "s3/r2" : "local"], ["Rendering", "sharp + ffmpeg", true]. Line 195: "Adapters ready; connect when credentials are available." Lines 203-214: "Orders → revenue events (order.paid). Needs SHOPIFY_API_KEY.", "Needs WOOCOMMERCE_KEY.", "payment.captured → revenue + billing. Needs RAZORPAY keys.", "Signed JSON to /api/webhooks/leads and /revenue. Works now." Line 83 labels each connected account "mock publisher" vs "live". actions.tsx:61 tells the owner "No platform credentials configured — a mock-backed account will be created so publishing, retries and metrics can be exercised end to end" and the confirm button (actions.tsx:81) reads "Continue with OAuth" / "Connect (mock)".

**What the owner experiences.** This is the page the salon owner opens to hook up her Instagram and WhatsApp — the single prerequisite for everything else. Every word on it (.env, provider, adapter, state machine, SHOPIFY_API_KEY, sharp + ffmpeg, OAuth, mock-backed) is addressed to whoever deploys the software, not whoever pays for it. She cannot tell whether her Instagram is actually connected, whether "mock publisher" means her posts will go out, or what she is supposed to do next. She will either stop here or, worse, believe she is connected when nothing will publish.

**Fix.** Rewrite the page for the owner and move the infra grid behind /admin. Header: "Connect your accounts — Instagram, WhatsApp and your booking links. GrowthOS works without these, but connecting them means less copy-pasting." Replace the Providers card entirely (it belongs in /admin/real-customer-mode). Replace "mock publisher" with a plain per-account state: "Not connected yet — you'll download the Reel and post it yourself (this still tracks leads)" vs "Connected — GrowthOS can post for you." Replace the Commerce card copy with outcomes: "Shopify — we'll count online orders as revenue automatically. Not available yet." / "Razorpay — we'll count payments automatically. Not available yet." / "Anything else — your developer can send us orders; ask support." In actions.tsx:61 say "Instagram posting isn't switched on for your account yet. We'll set this up as a practice account so you can see how scheduling works — you'll still post the Reel yourself for now." and label the button "Add account" in both cases.

### P0 — Data-rights page cites an internal repo file and tells the customer their retention policy does not exist

`/Users/rajakumar/track/apps/web/src/app/app/settings/page.tsx:52`

**What the code does.** Line 51-55, inside the "Your data" card: "Retention periods are still a legal decision (see docs/OPEN_DECISIONS.md). To remove a specific customer's personal data, use the erasure action on that lead..." Line 40 in the same card: "Provider credentials and other organizations are never included." Lines 61-64: <CardTitle>Identity consent registry</CardTitle> with "AI UGC (face/voice) formats are only routable for identities with recorded face, voice and commercial-use consent."

**What the owner experiences.** This is the privacy/data page — the one surface where a customer holding other people's phone numbers goes to check they are safe. It points her at a Markdown file in our git repo that she cannot open, and states in writing that we have not decided how long we keep her customers' data. For an Indian SMB owner under DPDP obligations to her own clients, this is the opposite of reassurance, and it is a sentence a competitor or a lawyer could screenshot. "Provider credentials", "routable", "AI UGC" are meaningless to her on top of that.

**Fix.** Delete the parenthetical entirely. Replace line 51-55 with a concrete statement or nothing: "We keep your business data for as long as your account is open. To remove one customer's personal details, use the erase button on that lead — the booking and the money stay in your records, the person does not." Line 40: "Your passwords and any other business's data are never in the file." Lines 61-64 title: "People who agreed to appear in AI videos" with body "We can only put a face or voice in an AI video if that person has recorded their permission here. No one else can be used." If retention genuinely is undecided, that belongs in /admin, not in front of a customer.

### P1 — Blitz card renders internal BRD spec references and router notes to the owner

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:407`

**What the code does.** Lines 405-409 render the raw router reason strings: <b>Creative router:</b> {(current.scoreBreakdown.routing as string[]).join(" · ")}. Those strings come from /Users/rajakumar/track/packages/shared/src/reel-architecture.ts:146 ("Fully generative format is a premium exception (BRD §9.3) and bills every second."), :154 ("Standard premium envelope: a premium hook only."), :156-158 ("Justification below the premium threshold — composed entirely from assets and templates."), :275 ("Plan exceeds the standard premium envelope and requires explicit approval.") and creative-router.ts:140 ("AI UGC requires a consented identity record; downgraded."). Line 413 adds "Uses cohort benchmarks — not enough brand history yet."

**What the owner experiences.** This sits on the one screen the owner uses every morning to decide what to shoot. "Creative router", "premium envelope", "justification below the premium threshold", "cohort benchmarks" and a literal internal spec citation (BRD §9.3) tell her nothing about the idea in front of her, and the BRD reference makes the product look like an unfinished internal tool. The "Why this recommendation" card is supposed to build trust in the swipe; this block undermines it.

**Fix.** Do not print router internals. Either drop the block or replace it with one sentence derived from the plan: "We'll build this mostly from your own salon photos and videos, with about {premiumSeconds} seconds of AI footage for the opening hook." Rewrite the source strings in reel-architecture.ts as owner-readable and strip every BRD/§ reference: :146 → "This format is fully AI video, so every second is charged."; :154 → "AI footage is used for the opening hook only."; :156 → "Built entirely from your own photos and videos — no AI footage cost."; :275 → "This one uses more AI footage than usual and needs your OK." Change label 407 from "Creative router:" to "How we'll make it:" and 413 to "Based on what works for salons like yours — we don't have enough of your own posts yet."

### P1 — Revenue page is titled and framed in attribution-model language, including a roadmap promise

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/revenue/page.tsx:39`

**What the code does.** Line 23 metadata title "Revenue attribution"; line 38 PageHeader title "Revenue & attribution"; line 39 description: "Which content actually generated rupees. Last-touch by default; first-touch shown alongside. Multi-touch (linear) is architected for V1.1." Stat cards: line 52 "Attributed revenue (90d)", line 62-64 "Unattributed" / hint "Revenue with no content touch", line 66 "Revenue events". Table headers line 88 "Last-touch attribution", line 96 "Events", line 98 "1st / last touch conv."; line 133 "Recent revenue events"; line 165 renders the word "unattributed" in the Content column. The hint on line 55 comes from revenueClaim() (/Users/rajakumar/track/packages/analytics/src/claims.ts:47-56), which produces "₹X attributed under last-touch across N posts".

**What the owner experiences.** This is the page that answers the owner's single most important question — "did it make money?" — and it answers in the vocabulary of a marketing-analytics engineer. "Last-touch", "unattributed", "revenue events", "1st / last touch conv." are not words a Mumbai salon owner has. Worse, line 39 shows her an internal roadmap item ("Multi-touch (linear) is architected for V1.1"), which reads as an admission that the number she is looking at is provisional.

**Fix.** Title: "Money from your posts". Description: "Rupees we can trace back to a specific Reel, because the customer came through that Reel's link. Credit goes to the last post the customer tapped before booking." Cards: "Traced to a post (last 90 days)" / "Couldn't trace to a post" with hint "Money from walk-ins or customers who didn't use a tracked link" / "Payments recorded". Table headers: "Payments" instead of "Events"; drop the "1st / last touch conv." column from the default view or rename it "First post they saw / last post they tapped". Line 165: "couldn't trace". Delete the roadmap sentence entirely. In claims.ts:49-55, change "attributed under last-touch across N posts" to "traced back to N posts through their booking links".

### P1 — Revenue empty state tells a salon owner to send order.paid webhooks

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/revenue/page.tsx:81`

**What the code does.** Lines 77-82: <EmptyState title="No revenue yet" description="Record revenue manually, or send order.paid / payment.captured webhooks from Razorpay, Shopify or WooCommerce with the tracking code." /> The empty state has no action button, so the only instruction shown is the webhook one. Related: revenue/actions.tsx:73-97 puts a top-level "Webhooks" button next to "Record revenue", opening a dialog that reads "Sign the raw body with HMAC-SHA256 using WEBHOOK_SHARED_SECRET (unset) and send it as X-Webhook-Signature: sha256=…" over a raw JSON payload block.

**What the owner experiences.** Day one of the pilot, this page is empty and this sentence is the entire guidance. Three quarters of it describes something she can never do. The one thing she can do — record a payment by hand — is buried in the same sentence and not offered as a button. She concludes the revenue feature is not for her and stops opening the page, which kills the whole proof-of-value loop.

**Fix.** Empty state description: "Nothing recorded yet. When a customer books because of a Reel, tap Record payment and enter what they paid — that's how you'll see which Reels actually pay for themselves." Add an action button wired to the same dialog as RevenueActions. Move the Webhooks button out of the customer toolbar (revenue/actions.tsx:73) into /admin or behind a "For your developer" link in Settings; a salon owner should never see "HMAC-SHA256" or "WEBHOOK_SHARED_SECRET (unset)".

### P1 — Lead rows render the raw TouchType enum as a customer-visible journey string

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/leads/page.tsx:157`

**What the code does.** Line 157: {l.touches.length ? l.touches.map((t) => t.touchType).join(" → ") : "—"} — touchType is the Prisma enum TouchType (/Users/rajakumar/track/packages/db/prisma/schema.prisma:1029-1035: VIEW, CLICK, WHATSAPP, FORM, MANUAL), so the cell literally reads "VIEW → CLICK → WHATSAPP". Note labelize() is imported on line 18 of this same file and used on lines 123/129 for source and status, but not here. The column header on line 107 is "Touches", and 105-106 are "First touch" / "Last touch". Line 51 describes the page as "Every lead carries its attribution touches — first touch, last touch and the tracking link that brought it in." Line 84/86 add a card "Attributed to content" / "Leads with at least one content touch".

**What the owner experiences.** The leads table is where the owner checks who came in from which Reel. "VIEW → CLICK → WHATSAPP" in shouting capitals looks like a database dump, and "touch" is a word that carries no meaning in Hindi or in salon English. She cannot tell whether this lead is worth calling. The inconsistency (source and status are humanised on the very next lines) makes it look broken rather than technical.

**Fix.** Add a label map next to STATUS_TONE in /Users/rajakumar/track/apps/web/src/lib/format.ts: TOUCH_LABELS = { VIEW: "saw it", CLICK: "tapped the link", WHATSAPP: "messaged on WhatsApp", FORM: "filled the form", MANUAL: "added by you" } and render "saw it → tapped the link → messaged on WhatsApp". Rename headers: "Touches" → "What they did", "First touch" → "First post they saw", "Last touch" → "Post that brought them in". Line 51: "Where each lead came from — which Reel they saw, which link they tapped." Line 84/86: "Came from a post" / "Leads we can trace to a Reel".

### P1 — Brand Brain renders CONTENT_OBJECTIVES as raw ALL_CAPS enum values in a control the owner must use

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/brain/editor.tsx:354`

**What the code does.** Lines 338-355 map CONTENT_OBJECTIVES to toggle pills and render {o} directly at line 354. The enum (/Users/rajakumar/track/packages/shared/src/enums.ts:141-162) is AWARENESS, ENGAGEMENT, FOLLOWERS, LEADS, SALES, FOOTFALL, BOOKINGS, APPOINTMENTS, ORDERS, RESERVATIONS, VISIT_STORE, WALK_INS, OFFER_REDEMPTION, SIGNUPS, DEMOS, TRIALS, MEMBERSHIPS, ENQUIRIES — so the owner sees eighteen pills reading "VISIT_STORE", "OFFER_REDEMPTION", "WALK_INS". The label above them (line 336) is "Content objectives" and the card title (line 332) is "Objectives, visuals & safety". Line 436 in the same file renders {s.type} raw for extraction sources ("WEBSITE", "INSTAGRAM", "MANUAL").

**What the owner experiences.** These pills directly steer what the AI recommends, so getting them right matters more than almost anything else in setup — and they are the least readable control in the product. The owner is shown eighteen database constants with underscores and asked to pick. Most will pick none or pick wrong, which silently degrades every recommendation she gets afterwards, and she will never connect the bad ideas back to this screen.

**Fix.** Add CONTENT_OBJECTIVE_LABELS in packages/shared/src/enums.ts and render it at line 354: BOOKINGS "More bookings", WALK_INS "More walk-ins", FOOTFALL "More people in the shop", OFFER_REDEMPTION "Get my offer used", ENQUIRIES "More enquiries", FOLLOWERS "More followers", AWARENESS "Get known locally", ENGAGEMENT "More likes and comments", LEADS "More enquiries I can follow up", SALES "More sales", VISIT_STORE "Visits to my shop", etc. Better still, filter the list to the ones the brand's vertical actually declares so a salon owner sees five pills, not eighteen. Card title: "What you want from your posts". Line 436: use labelize(s.type) or a map ("Your website", "Your Instagram", "What you typed").

### P1 — Trend filter dropdown shows raw ALL_CAPS statuses while the badges beside it humanise the same values

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/trends/toolbar.tsx:99`

**What the code does.** Lines 97-101: {TREND_STATUSES.map((s) => (<option key={s} value={s}>{s}</option>))} — renders EMERGING, RISING, HOT, SATURATED, DECLINING verbatim in the filter. Meanwhile /Users/rajakumar/track/apps/web/src/components/app/status-badge.tsx:20 renders the same values through labelize(), so the cards next to the dropdown read "Rising" and "Hot". The equivalent lead filter (leads/actions.tsx:172-176) correctly uses labelize().

**What the owner experiences.** Two representations of the same five values on one screen. The all-caps version reads as a bug and the words themselves ("SATURATED", "DECLINING") are jargon for a trend lifecycle the owner has never been taught. She has no idea whether she should be filtering for HOT or avoiding it.

**Fix.** Render labelize(s) as the option text, and go further with a meaning map: EMERGING "Just starting", RISING "Picking up", HOT "Peaking now", SATURATED "Everyone's done it", DECLINING "Fading out". Apply the same map in STATUS_TONE's sibling label map so the badge and the filter always agree.

### P1 — "Blitz" is the nav label and page title for the owner's most important daily screen

`/Users/rajakumar/track/apps/web/src/components/app/shell.tsx:68`

**What the code does.** shell.tsx:68: { href: "/opportunities", label: "Blitz", icon: Sparkles }. opportunities/page.tsx:6 metadata title "Blitz", :28 PageHeader title "Blitz mode", :29 "Swipe through today's content opportunities. Approve to generate a cheap preview; reject with a reason so the recommender learns." The codename then leaks into five other surfaces: b/[brandId]/page.tsx:207 "Approve an idea in Blitz to get started", studio/page.tsx:55 "New from Blitz", :65 "Approve an opportunity in Blitz to generate your first preview", :68 "Go to Blitz", trends/[trendId]/create-button.tsx:21 "Opportunity created — review it in Blitz", integrations/actions.tsx:132 "generate some in Blitz first".

**What the owner experiences.** "Blitz" is an internal codename with no meaning in English or Hindi, and it labels the screen that answers the owner's primary question: what should I post today. Every empty state elsewhere in the product routes her to a word she cannot interpret, so the main call to action in the whole app is unnamed. "Content opportunities" and "the recommender learns" in the same header compound it.

**Fix.** Rename the nav item to "Today's ideas" (shell.tsx:68) and the page to "Today's ideas" / description "Swipe through what we think you should post today. Swipe right to make it, left to skip — tell us why and tomorrow's ideas get better." Update all six referring strings to "Today's ideas". Keep the /opportunities route; only the label needs to change.

### P1 — Platform enum rendered raw as INSTAGRAM/YOUTUBE in eight customer-facing places

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/page.tsx:181`

**What the code does.** Prisma enum Platform (schema.prisma:306-311) is INSTAGRAM, YOUTUBE, FACEBOOK, LINKEDIN and is printed verbatim at: b/[brandId]/page.tsx:181 ({labelize(t.format)} · {t.language} · {t.platform}) and :220 (u.publications.map((p) => p.platform).join(", ")); studio/page.tsx:100; studio/[contentId]/editor.tsx:705 (<Badge>{p.platform}</Badge>) and :1146 ({a.platform} · @{a.handle}); calendar/calendar-view.tsx:210; analytics/page.tsx:191 (<TableCell>{t.platform}</TableCell>); trends/trend-card.tsx:39 and trends/[trendId]/page.tsx:86 ({t.sourcePlatform}). In several of these the adjacent fields are already passed through labelize() — page.tsx:181 humanises format but not platform, and prints the raw language code ({t.language} → "hinglish").

**What the owner experiences.** Screaming database constants scattered through the dashboard, calendar, studio and analytics make a paid product look like an internal admin tool. It is the single most visible signal to a non-technical owner that this software was not built for her. It also sits next to correctly-formatted values, so it reads as inconsistency rather than style.

**Fix.** Add PLATFORM_LABELS = { INSTAGRAM: "Instagram", YOUTUBE: "YouTube", FACEBOOK: "Facebook", LINKEDIN: "LinkedIn" } to /Users/rajakumar/track/apps/web/src/lib/format.ts alongside STATUS_TONE, and replace all eight raw renders. While in page.tsx:181, also wrap the language in the existing LANGUAGES map so it reads "Hinglish" not "hinglish". Add a lint rule or a shared <PlatformBadge> so new code cannot reintroduce it.

### P1 — Trend detail explains the score with "deterministic weights from the central scoring config" and prints the raw source provider

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/trends/[trendId]/page.tsx:98`

**What the code does.** Lines 97-100: <CardDescription>Deterministic weights from the central scoring config. Each row shows raw score × weight = contribution.</CardDescription>, above rows rendered as "{Math.round(raw)} × {weights[key]} = {breakdown[key]}" (lines 107-116). Line 171: <b>{t.sourceProvider}</b> — a raw string documented at schema.prisma as "MANUAL | YOUTUBE | CONNECTED_ACCOUNT | COMPETITOR | USER_URL | LICENSED | META", under the label "Source" (line 170) with a sibling label "Class" (line 174). Line 190 "Snapshots"; lines 246-248 <CardTitle>Snapshots</CardTitle> / "Views per capture; velocity is derived from the two most recent." Line 232 "Engagement rate (weighted)". Line 262 "Opportunities from this trend". The list page that links here (trends/page.tsx:36) is equally dense: "Scored transparently: velocity, freshness, engagement, niche & regional relevance, commercial intent, adaptability, brand safety, minus saturation. Brand fit is computed per brand."

**What the owner experiences.** This page exists to answer "why is this recommended?" — the second thing the owner cares about. Instead it shows her arithmetic she cannot check, in words (deterministic, config, weight, contribution, snapshots, velocity, class) that are all from our side of the wall. She learns nothing about whether this trend suits her salon and stops opening trend detail entirely.

**Fix.** Card description: "Why we rated this trend {score} out of 100. The bars show what helped and what held it back." Drop the "raw × weight =" arithmetic from the customer view; show just the bar and the label. Rename rows: "Velocity" → "How fast it's growing", "Freshness" → "How new it is", "Adaptability" → "How easy it is for you to copy", "Saturation (penalty)" → "How many people have already done it". Line 171: map sourceProvider to "Spotted on YouTube" / "Added by you" / "From a competitor you track" / "Reviewed by our team"; rename the label from "Source" to "Where we found it" and drop the "Class" row (the badge already says it). "Snapshots" → "How views grew" with "Each bar is a time we checked the views on this post." "Opportunities from this trend" → "Ideas we made from this". trends/page.tsx:36 → "Trends we've spotted in India, rated for your city, language and type of business."

### P1 — Studio publishing tab uses "idempotent", "Provenance stored on the item", "mock publishers" and raw tracking-link enums

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/studio/[contentId]/editor.tsx:695`

**What the code does.** Line 693-695: <CardTitle>Publications</CardTitle> / "Each account gets its own idempotent publication with retries and metrics." Line 712: "· attempts {p.attempts}". Line 781: <Badge>{l.kind}</Badge> renders the TrackingLinkKind enum raw (WEBSITE, WHATSAPP, LEAD_FORM, CUSTOM — schema.prisma:937-942). Line 774: "Add a WhatsApp or website link to attribute leads and revenue to this post." Line 862: "Labelled "AI-assisted content". Provenance stored on the item." Line 1024-1025 in the schedule dialog: "Times are in {timezone}. Mock publishers are used until Meta/YouTube credentials are configured." Line 1243: <option value="WEBSITE">Website (UTM tagged)</option>. Lines 225 and 657 render the version stage enum raw as "PREVIEW"/"FINAL". Line 992: "Metrics sync every 15 minutes; leads and revenue attribute via the tracking links."

**What the owner experiences.** Studio is where she approves and schedules the Reel — the moment of highest intent. "Idempotent" is a word most software engineers use rarely and no salon owner has ever met. "Mock publishers" in the schedule dialog is the most consequential one: at the exact moment she hits Schedule, we tell her in unreadable language that nothing will actually be posted. She will schedule, assume it went out, and find nothing on her Instagram.

**Fix.** Line 693-695: "Where it's going" / "We post to each account separately and retry if one fails." Line 712: "· tried {p.attempts} times". Line 781: map the kind ("WhatsApp", "Website", "Enquiry form", "Custom") and line 1243 → "My website". Line 774: "Add your WhatsApp or website link so we can tell which bookings came from this post." Line 862: "Captions carry an "AI-assisted content" label." — delete the provenance sentence. Line 1024: make it unmissable and plain — "Times are in {timezone}. Your Instagram isn't connected yet, so scheduling here won't post for you — download the Reel and post it yourself. We'll still track the leads." Lines 225/657: render "Draft preview" / "Final version" instead of PREVIEW/FINAL. Line 992: "Published {date}. We'll refresh views and likes every 15 minutes, and any bookings through your link will show up under Money."

### P1 — Billing page tells the customer "Razorpay keys not set" and shows raw order enums on the page where she pays

`/Users/rajakumar/track/apps/web/src/app/app/billing/page.tsx:35`

**What the code does.** Line 35 PageHeader description: `Platform subscription + generation credits. 1 credit ≈ ₹5. Provider: ${b.provider === "RAZORPAY" ? "Razorpay" : "Mock checkout (Razorpay keys not set)"}.` Orders table: line 151 <div>{o.provider}</div> renders "MOCK"/"RAZORPAY" raw; line 154 "{labelize(o.kind)} · {o.itemKey}" renders "PACK_100" (packs defined at /Users/rajakumar/track/packages/shared/src/plans.ts:109-113); line 158 <Badge>{o.status}</Badge> renders CREATED/PAID/FAILED raw while the neighbouring Reason column on line 106 does use labelize(). Line 94 the delta column header is the literal glyph "Δ". Line 82-84 "Credit ledger" / "Every grant, purchase, consumption, refund and adjustment." mock-checkout/page.tsx:28 also prints the raw itemKey, and :31-32 reads "With Razorpay keys configured this page is replaced by Razorpay Checkout and fulfilment happens via signed webhook."

**What the owner experiences.** This is the page where money changes hands. "Provider: Mock checkout (Razorpay keys not set)" tells the owner our payment integration is misconfigured, in our engineers' words, right above five plan buttons she can click. "Δ", "PACK_100" and "CREATED" in the history make her unable to reconcile what she was charged. Any confusion here costs the sale outright.

**Fix.** Line 35: "Your plan and your credits. 1 credit is about ₹5. " and, when billing is not live, a separate amber notice: "Card payments aren't switched on for your pilot yet — plan changes are free while we're testing." Never surface "Razorpay keys not set" to a customer. Line 151: drop the provider line or show "Paid by card" / "Pilot — no charge". Line 154: map pack keys to "100 credits" / "500 credits" / "2,000 credits". Line 158: labelize(o.status), or map to "Paid" / "Not completed" / "Started". Line 94: rename "Δ" to "Change". Line 84: "Every credit added or used, and why." mock-checkout:31-32: "No money will be taken. This is a test checkout for the pilot."

### P1 — Export panel leads with an "Export-first" badge and explains Meta App Review to the owner

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/studio/[contentId]/export-panel.tsx:122`

**What the code does.** Line 121-127: <div>Post it yourself</div> <Badge variant="secondary">Export-first</Badge> followed by "Instagram API publishing needs Meta approval. Until then this path works today and keeps full attribution — the tracking link does the work, not the integration." Line 94 toast: "Marked as published — attribution is now live". Line 108 error card title "Export not ready"; line 114 "Preparing export package…"; line 193 button "Mark exported"; line 209 dialog copy "Confirm you posted it. Attribution starts from the tracking link, so this works even without a connected account."

**What the owner experiences.** "Post it yourself" on line 121 is exactly right — and then the badge next to it says "Export-first", our internal strategy name, and the paragraph under it explains our Meta App Review status. The owner does not need to know why; she needs to know what to do. "Attribution is now live", "export package" and "Mark exported" then make the three buttons ambiguous — she cannot tell whether "Mark exported" or "Mark as published" is the one that matters.

**Fix.** Delete the "Export-first" badge. Replace lines 124-127 with: "Download the Reel, paste the caption, and post it from your phone. The link in the caption is what tells us which bookings came from this Reel." Line 94 toast: "Great — we'll now track bookings from this Reel." Line 108: "Reel isn't ready yet"; line 114: "Getting your Reel ready…". Line 193: rename "Mark exported" to "I've downloaded it" or remove it — two similar buttons is one too many. Line 209: "Tell us you've posted it, and we'll start counting the bookings from its link. You don't need a connected account for this."

### P1 — Dashboard header uses growth-team vocabulary and prints the raw insight kind enum

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/page.tsx:52`

**What the code does.** Line 52 PageHeader description: "Last 30 days. North-star metrics first; vanity metrics second." Line 142: <CardDescription>Explainable insights from your performance dataset</CardDescription>. Line 155: {i.kind} · {i.sampleSize} posts · {Math.round(i.confidence * 100)}% confidence — i.kind comes from /Users/rajakumar/track/packages/analytics/src/insights.ts:5 and is "FORMAT" | "HOOK" | "LANGUAGE" | "TIMING" | "TREND" | "COHORT", printed verbatim in uppercase. Line 113-114 stat card "Content ROI" with hint "{c.creditsUsed} credits ≈ {generationCostInr}". Line 201 "{needsApproval} item(s) need approval in Studio" — the "(s)" pluralisation shows through.

**What the owner experiences.** The dashboard is the first screen after login. "North-star metrics", "vanity metrics" and "performance dataset" are growth-team words that mean nothing to her, and "COHORT · 4 posts · 62% confidence" under an insight is a debug line. She has five stat cards, one of which is called "Content ROI", and no sentence telling her what to do next.

**Fix.** Line 52: "Last 30 days for {brand name}." Line 142: "What we've noticed about your posts." Line 155: map the kind (FORMAT "Format", HOOK "Opening line", LANGUAGE "Language", TIMING "Best time to post", TREND "Trends", COHORT "Salons like yours") and drop the confidence percentage in favour of plain hedging inside i.explanation. Line 113: rename "Content ROI" to "Return on what you spent" with hint "₹{revenue} back for ₹{cost} of AI credits". Line 201: use a proper plural (needsApproval === 1 ? "1 Reel needs your OK" : `${needsApproval} Reels need your OK`).

### P1 — Competitors page buries "this data is synthetic" inside an engineering sentence

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/competitors/page.tsx:26`

**What the code does.** Line 26 PageHeader description: "Posting cadence, formats, hooks, themes and gaps across the accounts you track. Live Graph API sync activates with Meta credentials; until then posts are synthesized deterministically per handle." Line 42: "Generated from tracked posts vs your own published formats." Line 47: "Sync to compute insights." Line 116: "avg eng."

**What the owner experiences.** The second half of line 26 is the most important fact on the page — the competitor posts shown are invented, not real — and it is expressed in words ("Graph API", "credentials", "synthesized deterministically per handle") that guarantee the owner will not understand it. She will look at fabricated competitor view counts and believe they are real, then make posting decisions on them. That is a data-honesty failure dressed as a caveat, and it is inconsistent with the strong provenance badges used elsewhere in the app.

**Fix.** Split it. Description: "How often the salons you track post, what formats they use, and where the gaps are." Then render the existing <SimulatedDataNotice> component (components/app/provenance-badge.tsx:107) at the top of the page whenever Meta credentials are absent, with: "These competitor posts are examples, not real data from their accounts. Use them for ideas, not for numbers." Line 47: "Add a competitor and tap Sync to see patterns." Line 116: "avg. likes + comments".

### P1 — Provenance tooltip prints the raw verification enum and describes "a development/mock provider"

`/Users/rajakumar/track/apps/web/src/components/app/provenance-badge.tsx:54`

**What the code does.** Line 53-55: verification && verification !== "UNVERIFIED" ? `Verification: ${verification.toLowerCase()}.` : null — produces "Verification: curated." / "Verification: verified." in the tooltip. Line 51 concatenates PROVENANCE[sourceClass].description from /Users/rajakumar/track/packages/shared/src/provenance.ts, whose text includes MOCK: "Produced by a development/mock provider while credentials are not configured." (:56), REAL: "Fetched from an authorized platform API, live webhook or verified payment event." (:31) and CURATED: "Human-verified entry or licensed dataset." (:37). These tooltips render on trend cards, trend detail, and every revenue event row (revenue/page.tsx:156).

**What the owner experiences.** The badge labels themselves ("Real", "Curated", "You supplied", "Simulated", "Demo data") are genuinely well chosen — this is the one part of the honesty system that is customer-ready. But the tooltip that explains them undoes it: "development/mock provider", "credentials are not configured", "platform API", "live webhook", "licensed dataset" and a bare enum. The owner hovers to find out whether she can trust a number and gets a sentence about our deployment configuration.

**Fix.** Keep the labels; rewrite the descriptions in provenance.ts. REAL: "Taken straight from Instagram, YouTube or a real payment — this is a real number." CURATED: "Checked by our team before it reached you." USER_SUPPLIED: "You or your team entered this. We haven't checked it." SYNTHETIC: "An example, not something we saw happen. Don't treat it as a real number." MOCK: "Sample data shown while your accounts aren't connected. Not a real number." Line 53-55: replace with "Checked by our team." for CURATED and "Confirmed with the platform." for VERIFIED, and show nothing for UNVERIFIED.

### P1 — WhatsApp panel prints raw message status and offers "Simulate reply" to the owner

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/integrations/actions.tsx:174`

**What the code does.** Line 173-175: <div className="mt-1 text-[10px] opacity-60">{m.status} · {formatDateTime(m.createdAt)}</div> — renders the message status enum raw under every chat bubble. Line 206 renders a customer-facing button labelled "Simulate reply" next to a free-text input pre-filled with "approve 1" (line 123), and line 148 toasts "Inbound reply processed". Line 190-191: "Send today's digest" + " (set WhatsApp number in Brand Brain)". Line 38 toast: "Account connected (mock publisher)".

**What the owner experiences.** The WhatsApp panel is the owner's window onto the channel she actually lives in. Raw status constants under each bubble, plus a "Simulate reply" button that lets her fake her own incoming messages, make the whole feature read as a developer test harness. "Inbound reply processed" is not a sentence she would ever write or say.

**Fix.** Line 174: map the status to "Sent" / "Delivered" / "Read" / "Couldn't send", or drop it and show only the time. Move the Simulate reply control (lines 193-208) behind the super-admin check or into /admin/real-customer-mode — it should not exist in a customer build. Line 148: "Reply received". Line 190-191: "Send today's ideas to WhatsApp" + " — add your WhatsApp number in Brand Brain first". Line 38: "Account added. We can't post for you yet, so you'll download and post Reels yourself."

### P1 — Salon setup explains asset uploads in terms of "the router" and attribution

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/salon/setup.tsx:236`

**What the code does.** Line 234-237: <CardTitle>Visual proof you already have</CardTitle> / "Real assets keep Reels off premium generation credits — the router prefers them." Line 182-184: <CardTitle>Bookings & offers</CardTitle> / "Every tracked CTA sends customers to this number. Attribution depends on it." Line 325: "Pilot readiness". Line 276-277 (claims card): "Anything used in a creative must be verifiable or it is labelled as supplied by you." The generic equivalent at setup/page.tsx:30 has the same problem: "Your {offerings}, prices and tracked destination drive every recommendation, CTA and rupee we attribute back to a post."

**What the owner experiences.** This is the setup page for the actual pilot customer. "The router", "premium generation credits", "tracked CTA", "Attribution depends on it", "a creative" — she is being asked to do work (upload before/after photos, enter her WhatsApp number) and the reason given is expressed in our architecture. The WhatsApp number in particular is the highest-value field in the product, and its explanation is the least readable sentence on the page.

**Fix.** Line 236: "Your own photos and videos make Reels cheaper and more believable — we'll use them before any AI footage." Line 183: "Every 'Book now' button in your Reels sends customers to this number. Without it we can't tell you which Reel brought which booking." Line 325: "Setup progress" (drop "Pilot" — it's our word for the programme, not hers). Line 276: "If you want a customer quote in a Reel, put it here. We'll show it as something your salon says, never as a fact we've checked." setup/page.tsx:30: "Your {offerings} and prices. We name them in your posts, and we use them to work out how much money each post brought in."

### P2 — Header status chip exposes the raw LLM provider name in a tooltip

`/Users/rajakumar/track/apps/web/src/components/app/shell.tsx:309`

**What the code does.** Line 308-310: <Hint label={`AI providers: ${ai.mode === "mock" ? "mock/demo mode (no API keys)" : ai.mode === "live" ? "live" : "partially live"} · LLM: ${ai.llm}`}> wrapping the chip that reads "Demo mode" / "Live AI" / "Partial AI" (line 320). ai.llm is the raw provider name from /Users/rajakumar/track/packages/ai/src/registry.ts:59 (e.g. "mock", "anthropic"). Line 272 in the same file renders {org?.plan} raw (PlanKey enum: FREE, STARTER, BUSINESS, GROWTH, AGENCY — schema.prisma:1213-1219). Line 221 renders {activeBrand.industry} raw lowercase, so the brand switcher subtitle reads "d2c · Mumbai".

**What the owner experiences.** The chip is visible on every single screen, so this is the most-seen tooltip in the app. "AI providers", "no API keys" and a bare vendor name tell the owner nothing she can act on, and "Partial AI" is genuinely alarming without explanation. The raw plan key and lowercase industry in the sidebar are small but constant reminders that the UI is showing database values.

**Fix.** Line 309: "Demo mode — ideas and previews are samples so you can explore safely. Nothing is charged." for mock; "Live — ideas and Reels are generated for your salon." for live; and for partial, name what is limited in plain terms ("Live, except video — those are samples for now"). Never expose the vendor. Line 272: labelize(org.plan) or a PLAN_LABELS map. Line 221: labelize(activeBrand.industry), matching what b/[brandId]/page.tsx:50 already does.

### P2 — Analytics cost card is framed as credits and generation cost rather than money

`/Users/rajakumar/track/apps/web/src/app/app/b/[brandId]/analytics/page.tsx:100`

**What the code does.** Lines 100-101: <CardTitle>Cost of content</CardTitle> / <CardDescription>Credits consumed on this brand's content</CardDescription>. Line 105 row label "Credits used"; line 109 "≈ Generation cost". Line 46 PageHeader: "Filter by date, platform, language and format. North-star metrics stay on top." Line 67-69 stat card "Content ROI" with hint "{revenue} revenue vs {generationCostInr} generation cost". Credits also surface as the abbreviation "cr" in studio/[contentId]/editor.tsx:397, :419 and :895 ("Approve preview & render final (12 cr)").

**What the owner experiences.** "Credits", "consumed", "generation cost" and especially the unexplained abbreviation "cr" on the render button ask the owner to hold a second currency in her head at the exact moment she is deciding whether to spend. She thinks in rupees. Nothing on the render button tells her that 12 cr is roughly ₹60.

**Fix.** Card title "What your posts cost" / description "AI credits used to make this brand's content — about ₹5 each." Row labels: "Credits used", "Roughly, in rupees", "Money back per post", "Cost per lead". Line 46: "Filter by date, platform, language and format." Line 67: "Return on what you spent". In editor.tsx:895 spell it out and add rupees: "Approve preview & make the final Reel (12 credits ≈ ₹60)"; same at :397 and :419 — never abbreviate to "cr".

### P2 — Landing page sells the architecture, including an "Attribute" step chip and "cost observability"

`/Users/rajakumar/track/apps/web/src/app/page.tsx:26`

**What the code does.** The LOOP array (lines 17-28), rendered as step chips at line 133-142, ends with "Attribute" and "Learn". FEATURES bodies: line 44 "A creative router prefers your assets, templates and deterministic rendering before any generative video."; line 49 "Tamil, Telugu, Bengali, Marathi and more are a flag flip away."; line 59 "first-touch and last-touch, multi-touch ready"; line 63 title "North-star analytics" with body line 64 "...not vanity AI generation counts."; line 69 "Organizations → workspaces → brands → accounts with central permissions, credit ledger, cost observability and an admin panel." Lines 172-176 render the eyebrow "North-star metric" three times above the three metric explainers.

**What the owner experiences.** This is the first page a prospective salon owner sees, and the hero line ("Tell a business what to post today. Then prove it made money.") is excellent. Everything below it switches register into an internal architecture pitch. "Attribute" as a step in the loop, "creative router", "deterministic rendering", "a flag flip away", "cost observability" and "North-star metric" repeated three times tell her this product is for someone else.

**Fix.** LOOP: replace "Attribute" with "Trace the money" and "Learn" with "Get better". Line 44: "We use your own photos and videos first, and only pay for AI video when it's worth it — so a Reel costs tens of rupees, not thousands." Line 49: "English, Hindi and Hinglish today, written the way people actually speak. Tamil, Telugu, Bengali and Marathi coming soon." Line 59: drop "multi-touch ready". Line 63: "The numbers that matter" / "How many bookings and how many rupees each post brought in — not how many AI videos we made." Line 69: "Built for agencies" / "Run many client brands from one login, with separate permissions, budgets and reports for each." Line 174: change the repeated eyebrow to "What we measure".

### P2 — Error boundaries render the raw exception message to the customer

`/Users/rajakumar/track/apps/web/src/app/app/error.tsx:22`

**What the code does.** app/app/error.tsx:20-22: "Something went wrong" followed by <p>{error.message}</p>. app/error.tsx:17-18 does the same. The messages that reach these come straight from the engine — e.g. studio/[contentId]/editor.tsx:205 throws new Error(done.error ?? "Job failed"), and every toast.error in the app falls back to e.message (blitz.tsx:194, revenue/actions.tsx:63, integrations/actions.tsx:42, salon/setup.tsx:55, leads/actions.tsx:51 and ~20 more).

**What the owner experiences.** When something breaks, the owner is shown whatever string an exception happened to carry — "Job failed", "Forbidden", a Prisma or fetch message. There is no indication of whether her work was saved, whether she was charged, or who to contact. On a phone, this is the moment she gives up on the product.

**Fix.** Show a fixed, plain message and keep the technical detail for logs: "Something went wrong on our side. Nothing you entered was lost, and you haven't been charged. Try again, or message us on WhatsApp if it keeps happening." Add a support contact and keep {error.digest} in small text for the support team rather than {error.message}. Separately, replace the bare fallback strings — "Job failed" (editor.tsx:205) should be "We couldn't finish making this Reel. Your credits weren't used — try again.", and "Failed" (used as the toast fallback in a dozen files) should name the action that failed.

---

## Opportunity / Blitz approval experience

`P0 1 · P1 9 · P2 5`

Blitz is a swipe deck: one card at a time showing hook, concept, audience, CTA, format/language/objective badges, an estimated credit cost, and a link to the source trend; a right-hand column explains why the idea was recommended and how the Reel is composed. The bones are genuinely good — the card is skimmable (not a wall of text), "why recommended" exists in mostly-plain English, rejection is a light 8-button one-tap grid, and the two-stage cost model is explained honestly. But it fails the phone, which is where a Mumbai salon owner actually lives: the entire "why" panel sits below the fold on mobile, cost is quoted in credits with no rupee value and no visible balance (the credit chip is missing from the mobile drawer entirely), and the swipe gesture — unlike the buttons — has no in-flight guard, so a laggy double-swipe fires two approvals and charges twice. Several developer-facing strings ("BRD §9.3", "premium envelope", raw enums, language code "Hi") leak straight onto the owner's screen, and the strongest available trend evidence (the trending Reel's thumbnail and creator) is fetched from the DB, shipped to the client, and never rendered.

### P0 — Swipe-to-approve has no in-flight guard, so a double swipe charges credits twice

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:209`

**What the code does.** onPointerUp is `function onPointerUp() { if (!startRef.current || !current) return; const dx = drag?.dx ?? 0; startRef.current = null; if (dx > 120) void decide(current, "APPROVE"); ... }` — it never checks `busy`. Every other entry point does: the on-card buttons all carry `disabled={busy || !canDecide}` (lines 334, 345, 355, 364). `current` is `proposed[0]` (line 116) and only changes once the POST resolves and setOpps runs (line 129), so during the ~1s round trip the same opportunity is still under the finger. Each POST unconditionally enqueues a fresh job: the route does `if (opportunity.status === "APPROVED") { const job = await enqueueJob("SCRIPT_GENERATION", ...) }` with no dedupe (apps/web/src/app/api/brands/[brandId]/opportunities/[oppId]/decide/route.ts:11-17), enqueueJob has no idempotency key (packages/jobs/src/service.ts:45-54), and generatePreview accepts status GENERATING as a valid entry state (packages/core/src/content/generation.ts:132) then calls consumeCredits again (generation.ts:262-270).

**What the owner experiences.** On a phone on 4G, a swipe that feels unresponsive gets swiped again — the universal human response to a laggy screen. The owner is silently billed twice for the same idea, gets two script versions on one content item, and has no way to see or reverse it. Money leaving the account for nothing is the fastest way to lose a pilot customer.

**Fix.** Add the same guard the buttons already have: `if (busy) { setDrag(null); return; }` at the top of onPointerUp, and set `setBusy(true)` synchronously before the swipe dispatch. Belt-and-braces on the server: in the decide route, skip enqueueJob when the opportunity was already APPROVED/GENERATING before this call, or pass a `referenceKey` of `script:${opportunityId}` through to consumeCredits so the ledger dedupes (credits.ts:36-41 already supports this).

### P1 — Preview-generation failures can vanish silently — the job poller has no catch

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:138`

**What the code does.** `void waitForJob(res.jobId).then((job) => { ... else toast.error(job.error ?? "Preview generation failed"); });` — a `.then` with no `.catch`. waitForJob rejects rather than resolves on two common paths: `if (Date.now() - started > (opts.timeoutMs ?? 180_000)) throw new ApiError("Job timed out", "TIMEOUT", 504)` and any failed poll fetch inside the loop (apps/web/src/lib/fetcher.ts:56-61). Both produce an unhandled rejection and zero UI feedback. The card has already left the deck (status is APPROVED, line 129-131) and the success toast "Approved — generating a cheap preview" has already fired (line 133).

**What the owner experiences.** The owner approves an idea, is told it is being generated, and then nothing ever happens — no error, no spinner, no row that says 'failed'. On a phone that dips into a lift or a basement, this is the normal case, not the edge case. They wait, conclude the product is broken, and stop approving.

**Fix.** Add `.catch((e) => toast.error(e instanceof Error ? e.message : "We could not confirm your preview — check the Approved tab"))` to the chain, and on failure set that opportunity's local status back to APPROVED so the Approved tab shows a real 'Try again' affordance instead of an ambiguous row.

### P1 — "Why this recommendation" is entirely below the fold on a phone — the owner decides blind

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:254`

**What the code does.** The layout is `<div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">`. Below the lg breakpoint (1024px — i.e. every phone) this collapses to a single column: the swipe card renders first (lines 255-375), and the entire explanation column — the "Why this recommendation" card (376-416), the Reel-composition card (417-469) and the two-stage cost card (470-477) — stacks underneath it. The card itself is tall (badges, 2xl hook, a 3-5 sentence concept per the generator prompt at packages/core/src/opportunities.ts:167, two stat tiles, the trend link, the button row, the hint line), so the 'why' is roughly a full screen-height of scrolling away, below the Approve button.

**What the owner experiences.** The one thing a non-technical owner needs before saying yes — 'why are you showing me this?' — is the one thing they cannot see while their thumb is on the Approve button. To read it they scroll down, then scroll back up to act. In practice they will skip it and approve on vibes, which is exactly the behaviour that makes them distrust the spend later.

**Fix.** Put a one-line 'why' inside the card itself, above the button row — e.g. the first sentence of `current.explanation` prefixed with a small Info icon — and keep the full panel below for detail. Alternatively render the reason card first in DOM order on mobile (`order-first lg:order-none` on the explanation column) so it is read before the card is acted on.

### P1 — Internal engineering strings — including a BRD section number — are rendered verbatim to the owner

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:405`

**What the code does.** `{Array.isArray(current.scoreBreakdown.routing) ? (<div ...><b>Creative router:</b> {(current.scoreBreakdown.routing as string[]).join(" · ")}</div>) : null}` prints the router's internal reason array unfiltered. Those strings are written for developers: `notes.push("Fully generative format is a premium exception (BRD §9.3) and bills every second.")` (packages/shared/src/reel-architecture.ts:146), `"Standard premium envelope: a premium hook only."` (:154), `"Justification below the premium threshold — composed entirely from assets and templates."` (:157), `"Plan exceeds the standard premium envelope and requires explicit approval."` (:275), and `"AI UGC requires a consented identity record; downgraded."` (packages/core/src/creative-router.ts:140). The label "Creative router" is itself the internal module name (packages/core/src/creative-router.ts).

**What the owner experiences.** A salon owner reads 'BRD §9.3', 'premium envelope', 'justification below the premium threshold' and 'consented identity record' and concludes the product is not for her. It is the single loudest signal on this screen that she is looking at an engineer's tool, and it sits directly under the panel that is supposed to build her trust in the recommendation.

**Fix.** Split the router's reasons into a machine-facing `reasons` array (kept for logs/admin) and an owner-facing `ownerNotes` array in plain language — 'We used your own photos, so this costs nothing extra', 'This one earns a short AI opening shot', 'Your AI-video seconds for this month are used up, so we built it from your assets'. Render only ownerNotes here and retitle the block 'How we built this'.

### P1 — Cost is quoted only in credits, with no rupee value, no balance, and no label saying which stage the number is for

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:293`

**What the code does.** The card's cost chip is `<Coins ... /> ~{current.estimatedCredits} credits` — nothing else. `estimatedCredits` is the FINAL render cost (packages/core/src/creative-router.ts:121, `meta.baseCredits + premiumCredits`), not what approving charges; approving charges roughly 1 credit (generation.ts:204 `minCredits: 1`). The clarification only appears in the third card of the right-hand column (blitz.tsx:470-477), which is off-screen on mobile per the finding above. The rupee rate exists and is used elsewhere — `1 credit ≈ ₹5` (apps/web/src/app/app/billing/page.tsx:35) and the dashboard already does `${c.creditsUsed} credits ≈ ${formatInr(c.generationCostInr, ...)}` (apps/web/src/app/app/b/[brandId]/page.tsx:114) — and `formatInr` is exported from apps/web/src/lib/format.ts:3. The balance is also unavailable here: the credits chip lives only in the desktop sidebar (apps/web/src/components/app/shell.tsx:263-274) and is deliberately absent from the mobile drawer, which renders only `{brandSwitcher}` and `{nav}` (shell.tsx:287-288).

**What the owner experiences.** The owner is asked to spend money and shown a unit that means nothing to her, attached to a number that is not what she is about to be charged, with no way on a phone to see what she has left. She either over-hesitates ('is this ₹28 or ₹280?') or approves until the balance hits zero and generation starts failing. 'What will it cost' is one of the five questions this product exists to answer.

**Fix.** Change the chip to two explicit lines: `Approve now: ~1 credit (≈ ₹5)` and `Full video later: ~{estimatedCredits} credits (≈ {formatInr(estimatedCredits * 5)})`. Pass the org balance into Blitz from the server component and show `₹X left this month` beside it, greying the Approve button with an explanatory message when the balance cannot cover the preview. Also add the credits chip to the mobile drawer in shell.tsx.

### P1 — A right-swipe irreversibly spends credits with no confirmation and no undo

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:213`

**What the code does.** `if (dx > 120) void decide(current, "APPROVE");` fires the spend directly from the gesture. The resulting success toast has no undo action — `toast.success("Approved — generating a cheap preview", { description: "Script, caption and storyboard frames..." })` (line 133-136) — and there is no un-approve path anywhere in the component: the Approved tab (lines 483-556) offers only 'Open in Studio' and 'Generate preview'. Server-side the approval has already run consumeCredits by the time the toast is dismissed (generation.ts:262-270). By contrast, rejection — the cheap, reversible decision — is the one gated behind a confirmation dialog (line 214 `setRejecting(current)`).

**What the owner experiences.** The friction is backwards: the free action asks 'are you sure?', the paid action does not. On a phone, a scroll that drifts horizontally past 120px is an accidental purchase. With no undo the owner's only recovery is to email support, and the learning loop also records a fake approval that biases tomorrow's deck toward whatever she swiped by mistake.

**Fix.** Add an undo window: show `toast.success(..., { action: { label: "Undo", onClick: () => decide(opp, "SAVE") } })` and delay the enqueueJob call by ~5s (enqueueJob already accepts `delayMs`, packages/jobs/src/service.ts:64) so undo genuinely cancels the spend. Raise the swipe threshold and require a predominantly-horizontal gesture (`Math.abs(dx) > Math.abs(dy) * 2`) so vertical scrolling cannot trigger it.

### P1 — Reject dialog preselects "Too generic", so untouched rejections invent a reason the owner never gave

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:614`

**What the code does.** `const [reason, setReason] = useState<RejectionReason>("TOO_GENERIC");` — TOO_GENERIC starts selected and highlighted (line 626, `reason === r ? "border-primary bg-primary/5"`), even though it is the 4th of 8 options (packages/shared/src/enums.ts:51-60). Tapping the red 'Reject' button without touching a tile submits TOO_GENERIC as if chosen (line 646). That value is a real training signal, not decoration: it is surfaced back to the owner as an insight — `if (topReason && topReason[1] >= 3) out.push({ title: \`Most rejections: ${labelFormat(topReason[0])}\`, explanation: \`${topReason[1]} of ${rejects.length} rejections cited "...". The recommender now down-weights matching trends.\` })` (packages/analytics/src/insights.ts:108-117), and rejection reasons are loaded into brand signals (packages/core/src/recommendation-service.ts:36, 48, 87). Note the honest alternative already exists: 'Skip reason' stores OTHER (blitz.tsx:576-579 → packages/core/src/opportunities.ts:313).

**What the owner experiences.** Fast rejection is the whole point of Blitz, so most rejections will be exactly this untouched path. Within days the owner is shown 'Most rejections: Too Generic — the recommender now down-weights matching trends' about a reason she never gave, and the recommender genuinely acts on it. The product is now confidently wrong about her taste, and it tells her so.

**Fix.** Initialise to `null`, disable the Reject button until a tile is tapped, or better: make each reason tile submit immediately (a true one-tap reject) with 'Skip reason' as the no-reason escape hatch. Either way, never persist a reason the owner did not select.

### P1 — The Approved tab offers "Generate preview" on an opportunity that is already generating

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:539`

**What the code does.** `{o.status === "APPROVED" && !o.contentItems[0] && canDecide ? (<Button ... onClick={() => decide(o, "APPROVE")}><Sparkles /> Generate preview</Button>) : null}`. Immediately after an approval both conditions hold: decide() merges `res.opportunity` (status APPROVED) into local state at line 130, and the API's decideOpportunity returns `include: { trend: true }` with no contentItems (packages/core/src/opportunities.ts:323-327), so the spread leaves `contentItems` as the original empty array. The optimistic status is only upgraded to GENERATED much later, when waitForJob resolves (line 145-150). During that whole window the button is live, and pressing it runs the full approve path again — a second job, a second script version, a second consumeCredits (generation.ts:132 explicitly allows re-entry while status is GENERATING). The 'Generating…' indicator that would prevent this only renders for `o.status === "GENERATING"` (line 549), a status the client never sets.

**What the owner experiences.** An owner who approves and then taps over to the Approved tab to check on it sees a button that says 'Generate preview' — reasonably concluding nothing has started — and presses it. She pays twice and gets a confusing second version in Studio.

**Fix.** Set the local status to "GENERATING" optimistically inside decide() when a jobId comes back, so the existing 'Generating…' branch at line 549 renders and the button is suppressed. Add `disabled={busy}` semantics keyed to the specific opportunity rather than a single global flag.

### P1 — The card never says which of the owner's services the idea sells — and the field is never populated

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:43`

**What the code does.** The `Opp` interface (lines 43-88) has no offering field, and nothing in the card renders one. The data layer has the hook but never fills it: ContentOpportunity carries `offeringId String?` (packages/db/prisma/schema.prisma, ContentOpportunity model) and it is read downstream when the content item is created — `offeringId: opp.offeringId` (packages/core/src/content/generation.ts:151) — but generateOpportunities never sets it (the create block at packages/core/src/opportunities.ts:194-241 omits it entirely), and createManualOpportunity omits it too (:345-359). A grep across packages shows no writer for ContentOpportunity.offeringId at all. The Offering model itself is rich — name, category, priceMin/priceMax, popular, priority — and offerings do flow into revenue attribution elsewhere (packages/core/src/conversions.ts:145).

**What the owner experiences.** The salon owner's real question is 'is this selling my ₹3,000 hair colour or my ₹300 threading?' — that determines whether it is worth a rupee of generation spend. She cannot tell from a hook and a concept paragraph. It also breaks the promise of the product downstream: because offeringId is always null on the opportunity, it is always null on the content item, so 'this Reel made money on this service' can never be reported.

**Fix.** Have generateOpportunities pick the offering it is building around (it already loads the brand and could rank by `priority`/`popular`) and persist offeringId; add an `offering` relation to ContentOpportunity so listOpportunities can include `{ offering: { select: { name: true, priceMin: true, priceMax: true } } }`. Then render it on the card as a prominent chip — 'Features: Hair colour · ₹2,500-4,000' — next to the format badge.

### P1 — The trend's thumbnail and creator are fetched and shipped to the browser, then never rendered

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:312`

**What the code does.** The trend evidence block renders only text: `Based on trend · score {Math.round(current.trend.overallTrendScore)} · {current.trend.sourcePlatform} · {current.trend.region}` plus the trend title (lines 318-322). Yet listOpportunities already selects `thumbnailUrl: true` and `sourceCreator: true` (packages/core/src/opportunities.ts:268-269), so both are serialised into the page payload; the client type even declares `sourceCreator` and `hook` (blitz.tsx:84-85) and neither is used. The Trend model also carries views, viewVelocity (per hour), publishedAt and sourceCreatorFollowers (packages/db/prisma/schema.prisma, Trend model lines 26-32) — none surfaced. What the owner gets instead is 'score 78', an unexplained 0-100 number.

**What the owner experiences.** This is the 'trend evidence' half of the screen's job, and it currently asks the owner to trust an abstract score. A thumbnail of the actual Reel that is trending, plus '2.1L views in 3 days · @creatorname', is understood in under a second and requires no numeracy — it is the difference between 'the computer says 78' and 'oh, I've seen this one'. The asset is already paid for and already on the wire.

**Fix.** Add `thumbnailUrl` to the Opp['trend'] type and render it as a small thumbnail inside the trend block, with `{sourceCreator}` and a humanised velocity line ('2.1L views · trending since Tuesday') replacing the bare score. Keep the score only in the detail panel, with a plain-language legend.

### P2 — Badge row shows raw machine tokens: the objective enum and two-letter language codes

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:290`

**What the code does.** Line 291 is `<Badge variant="outline">{current.objective}</Badge>` — the raw enum, printed unlabelised while the neighbouring badges do use labelize() (lines 289-290). Objective values are SHOUTING_SNAKE_CASE: "AWARENESS", "ENGAGEMENT", "FOLLOWERS", "LEADS", "SALES", "FOOTFALL", "BOOKINGS", "APPOINTMENTS" (packages/shared/src/enums.ts:141-153). Line 290 is `labelize(current.language)`, and labelize only title-cases (apps/web/src/lib/format.ts:23-29), so the three supported values from the edit form — "en", "hinglish", "hi" (blitz.tsx:698-701) — render as "En", "Hinglish" and "Hi". The same treatment repeats on the list cards (line 496).

**What the owner experiences.** 'FOOTFALL' in capitals reads as a system code, not a goal. Worse, a Hindi Reel is badged "Hi" — which a reader parses as a greeting, not a language. Language is the one attribute on this card the owner will care about most viscerally (her customers speak Marathi/Hindi/Hinglish), and getting it wrong means a video she cannot post.

**Fix.** Wrap the objective in labelize() for consistency, and add an explicit LANGUAGE_LABELS map — `{ en: "English", hinglish: "Hinglish", hi: "हिंदी Hindi" }` — used both on the badge and in the EditForm select.

### P2 — Three unexplained 0-100 numbers, one labelled "rec. score", with inconsistent units

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:383`

**What the code does.** The reason card renders three tiles: `{Math.round(current.confidence * 100)}%` labelled 'confidence', `{Math.round(current.commercialRelevance * 100)}` labelled 'commercial' — same 0-100 scale but with no % sign — and `{Math.round(Number((current.scoreBreakdown.recommendationScore as number) ?? 0))}` labelled 'rec. score' (lines 384-403). None has a scale, a target, or a tooltip. 'rec. score' is developer shorthand for the composite from packages/analytics/src/recommendation.ts:344-348.

**What the owner experiences.** Three bare numbers with no frame of reference are noise to a non-technical reader — is 62 good? is it out of 100? is 'commercial' 62% or 62 rupees? They occupy the most prominent position in the panel that is supposed to justify the recommendation, and they crowd out the sentence (`current.explanation`, line 382) that actually does the justifying.

**Fix.** Replace the three tiles with one plain-language verdict — 'Strong match for your salon' / 'Worth a try' — derived from the composite score, with the numeric breakdown behind a 'Show details' disclosure. If the numbers stay, give all three the same unit and rename 'rec. score' to 'Overall match' with a Hint explaining the 0-100 scale.

### P2 — Save and Edit are unlabelled icon circles, and the only hint text describes swiping

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:340`

**What the code does.** Four circular icon-only buttons sit in a row: X (reject), Bookmark with `aria-label="Save for later"` (lines 340-349), Pencil with `aria-label="Edit"` (350-359), and Check (approve). Only screen readers get the labels — sighted users see bare glyphs. The single instructional line beneath is `Drag right to approve, left to reject · {proposed.length - 1} more` (line 372), which documents only the two gestures and says nothing about the middle two buttons. Note the same line is shown to viewers who cannot decide at all: the buttons carry `disabled={busy || !canDecide}` but the hint text is unconditional.

**What the owner experiences.** EDIT is one of the three answers this screen exists to collect, and it is hidden behind an unlabelled pencil next to an unlabelled bookmark. A non-technical owner who wants to say 'yes, but in Hindi and mention the ₹999 offer' will not find it — she will reject the idea instead, which teaches the recommender the wrong lesson. Read-only teammates are also told to drag a card that will not move.

**Fix.** Add short visible labels under or beside the two middle buttons ('Later', 'Edit') — there is room at this size — and extend the hint line to name all four actions. Swap the hint to 'Ask an editor to approve — you have view-only access' when canDecide is false.

### P2 — A first-time owner who has never generated anything is told "You're all caught up"

`apps/web/src/app/app/b/[brandId]/opportunities/blitz.tsx:243`

**What the code does.** The swipe tab's only empty state is `<EmptyState icon={<Sparkles />} title="You're all caught up" description="Generate new ideas from today's trends, or check saved ideas." action={<Button onClick={generateMore}>Generate ideas</Button>} />` (lines 243-252), gated solely on `!current` (line 242) — i.e. on `proposed.length === 0`. It cannot distinguish 'finished today's deck' from 'this brand has never had a single opportunity', even though the component holds `opps` and could check `opps.length === 0` (line 100). The other three tabs get the even barer `<EmptyState title={\`No ${tab} ideas\`} />` (line 488) with no description and no action.

**What the owner experiences.** The very first thing a new pilot user sees on the screen the product is built around is a congratulation for work she has not done, and an instruction to 'check saved ideas' that do not exist. It reads as a bug and wastes the one moment where a clear 'Tap here to get your first 6 ideas — takes about a minute, costs nothing' would activate her.

**Fix.** Branch on `opps.length === 0`: show a first-run state ('No ideas yet — let's find today's trends for {brand}. Free to generate; you only spend when you approve one.') versus the caught-up state. Give the Approved/Saved/Rejected empty states a one-line description explaining what lands there.

### P2 — Dialogs have no max-height or scroll, so the Edit form's Save button can be off-screen

`apps/web/src/components/ui/dialog.tsx:20`

**What the code does.** DialogContent is `fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border p-6 shadow-xl` — no max-height and no overflow-y. Because it is centred with a -50% translate, content taller than the viewport is clipped equally at top and bottom with no way to scroll to it. The Edit dialog (blitz.tsx:584-602) widens this to max-w-xl and stacks a header, a Hook input, a 4-row Concept textarea, a two-up Format/Language grid, a CTA input and the 'Save & approve' button (lines 670-711) — comfortably over 450px, which exceeds a phone's landscape viewport (~390px) and is tight on a small phone with large system text.

**What the owner experiences.** The owner opens Edit to fix a hook, types, and cannot reach 'Save & approve' — the edit is lost and the idea goes unapproved. It fails exactly in the situations a phone user hits: landscape, or accessibility text sizes, which an SMB owner is more likely than average to have turned on.

**Fix.** Add `max-h-[calc(100dvh-2rem)] overflow-y-auto` to the DialogContent base class. In the Edit dialog specifically, pin the 'Save & approve' button in a sticky footer so it is always reachable while the fields scroll.

---

## Design system and component consistency

`P0 1 · P1 7 · P2 7`

The system is real and better than most: one token file (globals.css oklch tokens plus @theme inline), a cva Button with 7 variants and 5 sizes, a Card family, and genuinely good shared app-level pieces — PageHeader is used by 22 of 30 pages, EmptyState by 9 surfaces, StatCard by 6, and toast (sonner), Skeleton and a native-select-based Select (the right call for Indian phones) already exist. There is no Tailwind config file; everything is Tailwind v4 CSS tokens, and there is not a single inline colour hex in any route. The weakness is not missing pieces, it is that the pieces stop at the desktop boundary: nothing in the system is built for a thumb. Tooltips are the only explanation mechanism and they never fire on touch; inputs are 14px so iOS zooms the page on every field; dialogs have no scroll containment; and the "is this real data or simulated" chip degrades to a 12px unlabelled icon in the Revenue table. Underneath that, four separate badge implementations and five separate status-colour vocabularies have grown in parallel, and there is no documented type or spacing scale anywhere in the 24-file docs directory.

### P0 — Compact provenance badge is a 12px unlabelled icon — simulated revenue is indistinguishable from real revenue on a phone

`apps/web/src/components/app/provenance-badge.tsx:70`

**What the code does.** Line 70 renders `{compact ? null : p.label}`, so with `compact` the only remaining content is `<Icon className="size-3" />` (line 69): a 12px glyph with no text, no aria-label, no title. Its sole explanation is the `<Hint label={detail}>` wrapper at line 60 — a Radix tooltip on a non-focusable `<span>`, which Radix deliberately does not open on touch. apps/web/src/app/app/b/[brandId]/revenue/page.tsx:156-161 uses exactly this on every row of the revenue-events table, beside `formatInr(Number(e.amount))` at line 169. Worse, ICON at lines 23-24 maps both SYNTHETIC and MOCK to the same `FlaskConical`, and TONE at lines 15-16 gives both the identical amber, so the two are not even distinguishable to a mouse user.

**What the owner experiences.** The salon owner opens Revenue on her phone to answer 'did it make money'. A ₹4,500 row sourced from MOCK/SYNTHETIC data looks identical to a real ₹4,500 row — a tiny amber flask she cannot tap, hover, or focus to decode. This is the exact confusion BR-004/RULE-05 exists to prevent, and the component's own docstring at lines 27-31 claims it prevents it.

**Fix.** Never let provenance degrade to icon-only. In compact mode keep a 2-4 character text label (REAL / SIM / MOCK) alongside the icon, and always emit an accessible name: add `aria-label={detail}` and `title={detail}` to the span at line 61 so the explanation survives on touch. Separately, give MOCK its own icon and tone so it is not visually merged with SYNTHETIC.

### P1 — Every explanation in the product is a hover-only tooltip on a non-focusable span — unreachable on a phone and by keyboard

`apps/web/src/components/ui/tooltip.tsx:27`

**What the code does.** `Hint` (lines 27-34) wraps children in `TooltipTrigger asChild`. All three owner-facing callers pass a plain `<span>`: provenance-badge.tsx:61 (what this data source means, when it was fetched, verification status), provenance-badge.tsx:93 (`${band.description} Evidence confidence ...%`), and shell.tsx:311 (which AI providers are live vs mock). Radix Tooltip does not open on touch, and a `<span>` with no tabIndex is not keyboard-focusable, so none of these ever open on a phone or via keyboard. There is no other tooltip mechanism in the system — `Tooltip` is imported by 0 route files and `Hint` by 1 (admin/pilot/widgets.tsx).

**What the owner experiences.** The owner's core questions — 'why is this recommended' and 'can I trust this number' — are answered only in tooltips. On the device she actually uses, tapping the confidence chip or the provenance chip does nothing at all, so the reasoning is simply absent.

**Fix.** Make `Hint` touch-capable: render a Radix Popover on coarse pointers (or add `tabIndex={0}` plus onClick-to-open), and always mirror `label` into `aria-label`/`title` on the trigger so the text is retrievable even if the overlay never opens. Since `@radix-ui/react-popover` is already a dependency (apps/web/package.json) and currently unused, this is a wiring change, not a new dependency.

### P1 — All form controls are 14px, so iOS Safari zooms the page on every field focus

`apps/web/src/components/ui/input.tsx:9`

**What the code does.** Input (line 9), Textarea (line 25) and Select (line 38) all set `text-sm` = 0.875rem = 14px. iOS Safari auto-zooms when a focused form control has a computed font-size below 16px. apps/web/src/app/layout.tsx:12 declares `viewport = { width: "device-width", initialScale: 1 }` with no maximumScale, so the zoom sticks and the user must pinch back out. These three components are used across 19 files (Brand Brain editor, salon setup, offerings editor, lead entry, revenue entry, schedule dialog, signup/login).

**What the owner experiences.** Every single time the salon owner taps a text field — entering a service price, logging a booking, typing a lead's name — the page lurches to 150% zoom and she has to pinch back out to see the rest of the form. Across a multi-field form like Brand Brain (15 fields) this makes phone data entry actively unpleasant.

**Fix.** Set the mobile font size to 16px and scale down only at sm and above: `text-base sm:text-sm` on all three controls in input.tsx (lines 9, 25, 38). Also raise the mobile control height from `h-9` (36px) to at least `h-11` (44px) at the same breakpoint so the fields meet minimum tap-target size.

### P1 — DialogContent has no max-height or overflow, so tall dialogs clip off-screen with no way to scroll

`apps/web/src/components/ui/dialog.tsx:20`

**What the code does.** Line 20: `fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border p-6 shadow-xl` — no `max-h-*`, no `overflow-y-auto`. A centred fixed element that exceeds the viewport is unscrollable in both directions. There are 12 files using Dialog, and the tallest content includes blitz.tsx:585-598 ('Edit & approve': hook input, 4-row textarea, format+language selects, CTA input, submit ≈ 530px with the header and p-6) and editor.tsx:1019-1057 (Schedule: wrapping account chips plus datetime plus two buttons). Exactly one caller has already hand-patched the primitive: apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:176 uses `<DialogContent className="max-h-[92vh] overflow-y-auto">`.

**What the owner experiences.** On an iPhone SE-class screen, and on any phone once the keyboard opens, the bottom of 'Edit & approve' — including the 'Save & approve' button (blitz.tsx:708-710) — sits under the keyboard with no way to scroll to it. The owner cannot complete an edit-then-approve, the core Blitz action. The fact that one team member already patched this locally shows the bug was hit and papered over instead of fixed in the system.

**Fix.** Add `max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain` to the DialogContent base classes at dialog.tsx:20, then delete the local override at conversion-flow.tsx:176. For phone-shaped forms, add a `sheet` variant that pins to the bottom edge (`bottom-0 translate-y-0 rounded-b-none max-h-[85dvh]`) below the sm breakpoint — there is no drawer/sheet in the system at all today.

### P1 — Four parallel badge implementations render at three different sizes and heights, often side by side in one row

`apps/web/src/components/app/status-badge.tsx:15`

**What the code does.** Four independent chip implementations exist: ui/badge.tsx:6 (`border px-2 py-0.5 text-[11px]`, 8 cva variants), app/status-badge.tsx:15 (`px-2 py-0.5 text-[11px]`, NO border, tones from lib/format.ts STATUS_TONE), app/provenance-badge.tsx:63 and :95 (`px-1.5 py-0.5 text-[10px]`, own TONE map), and a fourth inline copy at app/admin/pilot/widgets.tsx:71 with its own tone map at lines 60-62. Because Badge carries `border` and StatusBadge does not, their boxes differ by 2px in height; ProvenanceBadge is a whole step smaller at 10px/px-1.5. apps/web/src/app/app/b/[brandId]/trends/trend-card.tsx:38-45 puts all three in one `flex flex-wrap items-center gap-1.5` row. The colour literal `bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200` is written out verbatim in 9 places across 4 files (badge.tsx:14, provenance-badge.tsx:12 and :87, format.ts:34, :44, :45, :58, :60, widgets.tsx:60).

**What the owner experiences.** Every trend card shows a ragged row of three mismatched chip sizes, which reads as unfinished rather than authoritative for a product asking a business owner to trust its recommendations. For the team it means a status colour change has to be made in four files, and the drift has already started — format.ts:58/60 lost their dark variants while :34 kept them, and widgets.tsx:61 uses amber-900 text where badge.tsx:16 uses amber-800.

**Fix.** Collapse to one `Badge` primitive with `tone` (success/warning/info/danger/neutral) and `size` (sm/md) props. Export a single `TONE` record from lib/format.ts, delete the duplicate maps in provenance-badge.tsx:11-17 and :86-90 and widgets.tsx:60-62, and rebuild StatusBadge and ProvenanceBadge as thin wrappers that map a domain value to a tone and pass it to Badge.

### P1 — 93 labels, 13 with htmlFor, 1 input with an id — labels are decorative text, not associated with their fields

`apps/web/src/components/ui/label.tsx:6`

**What the code does.** `Label` (lines 6-19) is a bare Radix label with no id-generation or field-context wiring. Across the routes there are 93 `<Label>` tags, only 13 of which pass `htmlFor`, and exactly 1 `<Input id=...>`. Every form hand-rolls the same wrapper — `<div className="space-y-1.5"><Label>X</Label><Input .../></div>` — 99 times across 19 files (brain/editor.tsx has 15, studio editor 13, leads/conversion-flow 10). Examples: brain/editor.tsx:124-125, offerings-editor.tsx:154-162, export-panel.tsx:214-221, team/actions.tsx:40-45. There is no Field/FormField component in components/ui at all.

**What the owner experiences.** Tapping 'Price from (₹)' or 'WhatsApp link / number' on a phone does not focus the field — a small but constant miss that makes forms feel broken, and the missed tap often lands on the wrong control in a dense grid like offerings-editor.tsx:154-226. Nothing is announced to a screen reader either, and there is no shared place to render required markers, hint text, or per-field errors, which is why validation errors are hand-rolled ad hoc (salon/setup.tsx:197).

**Fix.** Add `components/ui/field.tsx` exporting `<Field label hint error required>{children}</Field>` that generates an id with useId, passes it via context to a cloned control, wires `htmlFor`, `aria-describedby` and `aria-invalid`, and owns the `space-y-1.5` spacing. Migrate the 99 hand-rolled wrappers to it.

### P1 — No responsive table pattern — the Leads table hides Status and Revenue behind horizontal scroll on a phone

`apps/web/src/components/ui/table.tsx:6`

**What the code does.** Table's only responsive behaviour is `<div className="relative w-full overflow-x-auto">` at line 6 (and the div has no tabIndex, so it is not keyboard-scrollable either). apps/web/src/app/app/b/[brandId]/leads/page.tsx:102-110 declares 9 columns (Lead, Source, Status, First touch, Last touch, Touches, Revenue, Created, actions); revenue/page.tsx:139-144 declares 5 with Amount last. There is no card-list fallback anywhere in components/app.

**What the owner experiences.** On a 390px screen the owner sees roughly 'Lead | Source' and must discover a sideways swipe to reach Status and Revenue — the two columns that answer 'did it make money'. Leads and Revenue are two of the four things this product exists to tell her, and on her primary device they are half off-screen with no visual cue that more exists.

**Fix.** Add a shared `DataList` to components/app that takes the same row data and renders `<Table>` at sm and above but a stacked card list below it (primary label, then 2-3 key/value lines, with Status and Revenue always visible). Apply it to leads/page.tsx and revenue/page.tsx first. As a stopgap, add `tabIndex={0}` and a fade/shadow scroll affordance to the wrapper at table.tsx:6.

### P1 — The 'Demo mode' indicator is hidden on phones, so a mobile owner never learns the AI is running on mocks

`apps/web/src/components/app/shell.tsx:313`

**What the code does.** shell.tsx:312-321 renders the AI-mode chip with `className={cn("hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:flex", ...)}` — `hidden` with `sm:flex` means it does not render below 640px. Its text at line 320 is the only place in the app that says 'Demo mode' to an owner (grep for 'Demo mode' returns shell.tsx:320 and nothing else; integrations/page.tsx:56 mentions mock mode only in a page description on one settings page). Its tooltip at line 309 is also hover-only, so even on desktop the detail is unreachable by touch.

**What the owner experiences.** An owner on a phone sees generated ideas, scores and copy with no signal anywhere that the AI providers are mocked. She may act on, or pay for, output she believes came from a live model. That is the same honesty failure the provenance system was built to prevent, but for generation rather than metrics.

**Fix.** Drop `hidden`/`sm:flex` at shell.tsx:313 and instead shrink the chip on mobile (icon plus 'Demo' at sm, full label above). When `ai.mode === 'mock'`, also render a persistent Alert under the PageHeader on Studio and Blitz rather than relying on a header chip alone.

### P2 — No Alert/Callout component — the warning banner is hand-rolled five times with drifting colours

`apps/web/src/components/app/provenance-badge.tsx:114`

**What the code does.** `SimulatedDataNotice` (lines 107-127) is a general-purpose alert — icon, tinted panel, body text — but it lives inside provenance-badge.tsx and hardcodes amber, so it can only ever mean 'simulated'. Five other places rebuild the same banner by hand with different class strings: app/b/[brandId]/page.tsx:63 (`Card className="mb-6 border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/10"`), studio/[contentId]/export-panel.tsx:107, admin/page.tsx:53 (`border-amber-300/60`, no background), admin/real-customer-mode/page.tsx:32, and admin/pilot/page.tsx:91 (`border border-sky-300/60 bg-sky-50/70 p-3 text-xs text-sky-900 dark:bg-sky-900/10`). Only two of the five carry an icon; three have dark variants and two do not.

**What the owner experiences.** The Brand Brain nudge on the dashboard, the export warning in Studio and the pilot notice in admin are the same kind of message but look like three different things, so the owner has no learned pattern for 'this is a warning worth reading'.

**Fix.** Promote a generic `<Alert tone="info|warning|danger|success" icon title>` into components/ui/alert.tsx with the tone map shared with Badge, then reimplement `SimulatedDataNotice` as `<Alert tone="warning">` and replace the five hand-rolled banners.

### P2 — Dark mode is entirely dead code — nothing ever adds the .dark class

`apps/web/src/app/globals.css:37`

**What the code does.** globals.css:4 declares `@custom-variant dark (&:is(.dark *))` and lines 37-58 define 20 dark tokens. Nothing ever applies that class: app/layout.tsx:16 is `<html lang="en" suppressHydrationWarning>` with no theme class, `next-themes` is absent from apps/web/package.json, and grepping the whole src tree for ThemeProvider / classList dark returns nothing. Meanwhile 43 `dark:` utilities across 9 files and ~15 dark variants in lib/format.ts STATUS_TONE (lines 33-49) can never fire.

**What the owner experiences.** Roughly a fifth of the colour system is unreachable, and the team is still paying maintenance tax on it — which is why format.ts:58/60 already drifted (CONVERTED and CONNECTED lost their dark variants while APPROVED kept them). It also means an owner with her phone in dark mode gets a full-brightness white app, which is what she will actually experience.

**Fix.** Decide and commit. Either wire it up (add next-themes with `attribute="class"` in layout.tsx, plus a toggle in the shell's user dropdown at shell.tsx:329-342), or delete globals.css:37-58, the 43 `dark:` utilities and the dark halves of STATUS_TONE so the palette stops lying about what it supports.

### P2 — Tabs and the dialog close button remove the focus outline without providing a replacement

`apps/web/src/components/ui/tabs.tsx:30`

**What the code does.** TabsTrigger (line 30) includes `focus-visible:outline-none` with no ring or outline substitute; TabsContent (line 43) does the same. dialog.tsx:26 sets `focus:outline-none` on the close button with no substitute. This is inconsistent with the rest of the system, which does it correctly — button.tsx:8 pairs `focus-visible:outline-none` with `focus-visible:ring-2 focus-visible:ring-ring/60`, and input.tsx:9 with `focus-visible:ring-2`. The base rule in globals.css:99 only sets `outline-ring/50` (a colour), so it cannot restore a suppressed outline.

**What the owner experiences.** Keyboard users lose all focus feedback on the Blitz tab bar (blitz.tsx) and on dialog close buttons, so they cannot tell where they are. It also blocks basic keyboard-driven QA of the approval flow.

**Fix.** Append `focus-visible:ring-2 focus-visible:ring-ring/60` to tabs.tsx:30 and dialog.tsx:26, matching button.tsx:8.

### P2 — The `tone` prop means a semantic token on StatCard but a raw Tailwind class on Progress

`apps/web/src/components/ui/misc.tsx:37`

**What the code does.** Progress declares `{ tone?: string }` at misc.tsx:37 and splats it straight into the indicator's className at line 45. StatCard declares `tone?: "default" | "primary" | "success" | "warning"` (stat-card.tsx:17) and maps it to styles at lines 21 and 31-32. Ten of the eleven `tone=` call sites pass semantic tokens (page.tsx:102, :109, analytics/page.tsx:64, :70, revenue/page.tsx:54, leads/page.tsx:81, billing/page.tsx:46, :58, admin/page.tsx:146, :152), while trends/[trendId]/page.tsx:120 passes the raw class string `"bg-destructive/70"`.

**What the owner experiences.** Same prop name, two incompatible contracts, and the loose one is an untyped escape hatch straight past the token layer — so a colour can be introduced on the trend-score breakdown that no other surface uses, and TypeScript will not object.

**Fix.** Change Progress to `tone?: "default" | "success" | "warning" | "danger"` with an internal class map mirroring StatCard, and update trends/[trendId]/page.tsx:120 to `tone={key === "saturationPenalty" ? "danger" : undefined}`.

### P2 — Calendar encodes content status as a 6px colour dot with no label and no legend — a fifth status colour vocabulary

`apps/web/src/app/app/b/[brandId]/calendar/calendar-view.tsx:43`

**What the code does.** Lines 43-51 define a private `DOT` map (`NEEDS_APPROVAL: bg-amber-500`, `APPROVED: bg-emerald-500`, `SCHEDULED: bg-sky-500`, `PUBLISHING: bg-indigo-500`, `PUBLISHED: bg-violet-600`, `FAILED: bg-red-500`) — a fifth status palette alongside badge.tsx, format.ts STATUS_TONE, provenance-badge.tsx and widgets.tsx. It renders at line 175 as `<span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[i.status])} />` with no text, no aria-label and no title (line 173's `title` carries the post title, not the status), and at line 197 as `h-2 w-2`. Grepping the file for 'legend' returns nothing. There is no shared StatusDot in components/app.

**What the owner experiences.** On the month grid the owner sees rows of unlabelled 6px dots and has no way to learn that amber means 'waiting for your approval' and red means 'publishing failed' — the two states that need her action today. Colour-only encoding at 6px also fails for the roughly 8% of male viewers with red/green deficiency.

**Fix.** Add a shared `StatusDot` to components/app that derives its colour from the same tone map as StatusBadge and always emits `aria-label={labelize(status)}` plus `title`, and render a small legend row above the month grid. Use StatusBadge text directly in the agenda list at line 197, where there is room.

### P2 — No shared toggle-chip, so the same control is hand-rolled four ways at ~26px tall with no pressed state

`apps/web/src/app/app/b/[brandId]/brain/editor.tsx:311`

**What the code does.** The same on/off chip is written four times with three different shapes and no `aria-pressed` on any of them: brain/editor.tsx:311 and :352 (`rounded-full border px-3 py-1 text-xs` plus `border-primary bg-primary/10 text-primary`), studio/[contentId]/editor.tsx:1141-1143 (identical classes, retyped), salon/setup.tsx:143-148 (`rounded-md border px-2 py-1 text-[11px] font-medium`), blitz.tsx:624-627 (`rounded-lg border px-3 py-2 text-left text-sm`). The `px-3 py-1 text-xs` variants compute to roughly 26px tall (16px line-height plus 8px padding plus 2px border). Related: revenue/actions.tsx:143-149 uses a completely unstyled native `<input type="checkbox">`, even though `@radix-ui/react-checkbox` is already a dependency and unused.

**What the owner experiences.** These 26px chips are how the owner picks which Instagram account to publish to (editor.tsx:1137), which languages her content is written in, and which services are her popular ones — all well under the 44px minimum tap target, so mis-taps are frequent and a wrong tap on the account chip means the Reel posts to the wrong place. Three visual shapes for one interaction also means the pattern never becomes learnable.

**Fix.** Add `components/ui/toggle-chip.tsx` with a single shape, `min-h-11 sm:min-h-8` sizing, and `aria-pressed={selected}`; replace the four hand-rolled copies. Add a `Checkbox` wrapper over the already-installed Radix primitive and use it at revenue/actions.tsx:145.

### P2 — No documented type, spacing or radius scale — ten font sizes in use including sub-12px arbitrary values

`apps/web/src/app/globals.css:88`

**What the code does.** globals.css defines colour tokens and four radius tokens (lines 88-91) but no `--text-*` or `--spacing-*` scale, and there is no tailwind.config file. In practice ten distinct sizes are in use: text-xs (173), text-sm (118), text-[11px] (16), text-lg (9), text-xl (9), text-[10px] (8), text-2xl (7), text-base (5), text-3xl (1), text-4xl (1). The arbitrary values below the scale carry real content: provenance-badge.tsx:63 and :95 (the entire provenance and confidence chip system), trend-card.tsx:51, shell.tsx:220 and :239, page.tsx:154. Radius is similarly split — Card uses rounded-xl (card.tsx:9), Button rounded-lg (button.tsx:8), Badge rounded-md (badge.tsx:6) — and none of the three references the `--radius-*` tokens. None of the 24 files in docs/ mentions a design system, type scale or spacing scale.

**What the owner experiences.** The product's most important trust signals — the provenance chip and the confidence chip — are rendered at 10px uppercase, the smallest text on the page, which a 45-year-old salon owner squinting at a phone in a lit salon will not read. And with no written scale, the next contributor picks whatever looks right, which is how ten sizes and three radii accumulated.

**Fix.** Define the scale as tokens in globals.css (caption/body/title/display, and a 4px spacing rhythm) and write a short docs/DESIGN_SYSTEM.md listing them plus the badge tones and button variants. Raise the two chip components from text-[10px] to text-xs at minimum, and standardise radius on the existing --radius-* tokens.

---

## Responsive behaviour, forms and lists/tables

`P0 0 · P1 7 · P2 9`

This surface is a mix of one genuinely excellent form and a set of desktop-shaped lists. The booking/payment flow at leads/conversion-flow.tsx is the standout — 44px targets, inputMode on every numeric and tel field, sensible defaults, plain-language help text, and the only dialog in the app that can scroll — and the table primitive correctly scrolls inside its own container so no list-heavy page pushes the page sideways. Everything else is written for a 1440px screen: the Leads table is nine columns and ~1000px wide with no card fallback (only 316px of it is visible on a 390px phone), the Add-lead and Record-revenue dialogs inherit a DialogContent with no max-height and get clipped on smaller phones, inputs are 14px so iOS zooms on every tap, phone and email fields carry no type or inputMode, and validation failures reach the owner as a single word: "Invalid input". Two correctness-of-information problems compound this — filtering Leads or Studio to an empty result shows "No leads yet" directly beneath stat cards saying there are twelve, and Salon setup scrolls the whole page 196px horizontally at exactly 1024px (measured in Chromium).

### P1 — Leads table is ~1000px wide with 9 columns; a 390px phone shows only the first two

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:99`

**What the code does.** Lines 99-111 render a single <Table> with nine columns: Lead, Source, Status, First touch, Last touch, Touches, Revenue, Created, and an actions column. Several cells have their own floors: the Status cell embeds `<LeadStatusSelect>` which is `className="h-8 w-32"` (leads/actions.tsx:137, 128px fixed), and First/Last touch are `max-w-[160px]`. There is no `sm:hidden` / card variant anywhere in the file. I reproduced this exact markup in Chromium: the table's natural width is 998px, while the scroll viewport inside the card is 316px at a 390px viewport and 356px at 430px. The page itself does not overflow (table.tsx:6 wraps in `overflow-x-auto`), so the owner must swipe the table sideways through ~3 screens.

**What the owner experiences.** The salon owner opens Leads on her phone to answer "did this lead pay me?" and sees only the customer's name and the source badge. Revenue, Status and the Created date — the three things she came for — are two horizontal swipes away, inside a scroll region nested in a vertically scrolling page, which is the hardest gesture to discover on a touch screen. In practice she will conclude the page does not show revenue.

**Fix.** Render a card list below `sm` and keep the table from `sm` up: wrap the current `<Table>` in `<div className="hidden sm:block">` and add a `<div className="sm:hidden space-y-2">` that emits one card per lead with name + phone on line 1, status badge + source on line 2, and `Revenue · Created` on line 3, with the attribution touches behind a "details" disclosure. If a single layout is required, cut the phone table to Lead / Status / Revenue and move First touch, Last touch, Touches and Created into an expandable row.

### P1 — Filtering Leads to a status with no matches shows "No leads yet" while the stat cards above say there are leads

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:90`

**What the code does.** Line 41 fetches the filtered list (`listLeads(..., { status })`) and line 44 fetches the unfiltered list into `all`. The stat cards at lines 70-87 are computed from `all`, but the empty check at line 90 is `leads.length === 0`, and it renders `title="No leads yet"` with `description={`Leads arrive via tracking links, ${labels.destinationLabel} clicks, lead-form webhooks, or manual entry.`}`. The filter control (LeadFilters, line 89) stays rendered above it. The identical bug is in apps/web/src/app/app/b/[brandId]/studio/page.tsx:61, where `items.length === 0` after applying `sp.status`/`sp.format`/`sp.language` (lines 30-37) shows "No content yet — Approve an opportunity in Blitz to generate your first preview."

**What the owner experiences.** The owner picks "Lost" from the status dropdown, has no lost leads, and the page now reads "Total leads 12" directly above "No leads yet". Two contradictory facts on one screen destroys trust in every other number on the page, and she is sent off to create leads she already has. In Studio the same bug tells her to go generate her first Reel when she already has twelve.

**Fix.** Branch the empty state on whether a filter is active. When `status` is set and `all.length > 0`, render title "No leads with this status", description "You have {all.length} leads in total.", and an action button linking to `/app/b/{brandId}/leads` labelled "Show all leads". Do the same in studio/page.tsx using the presence of any of `sp.status`/`sp.format`/`sp.language`.

### P1 — Salon setup overflows the page horizontally by 196px at 1024px wide (iPad landscape and small laptops)

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:65`

**What the code does.** Line 65 opens `<div className="grid gap-6 lg:grid-cols-[1fr_320px]">` and line 97 puts each service row in `<div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_150px_110px_110px_auto]">` holding a full-width `<Input>` (line 99), a `<Select>`, two number inputs and a Popular/Trash button pair. An arbitrary `1fr` track is `minmax(auto, 1fr)`, so the outer left track cannot shrink below the row's min-content, and an `<input>` does not shrink below ~170px regardless of `w-full`. I reproduced the shell (256px `lg` sidebar from components/app/shell.tsx:252, `main` at `lg:px-8`) plus these two grids in Chromium: page scrollWidth 1220 vs clientWidth 1024 at a 1024px viewport (196px of horizontal page scroll), 120px at 1100, 40px at 1180, clean again from 1220 up. 390/430/768 are clean.

**What the owner experiences.** The pilot salon's setup screen — the one page that must be filled in before anything else works — has the whole page sliding left-right on an iPad in landscape and on 1280x800-class laptops with any browser chrome. The Pilot readiness checklist in the right column is pushed off screen, and the sticky Save button (line 316) drifts out of view as the owner scrolls sideways.

**Fix.** Change line 65 to `lg:grid-cols-[minmax(0,1fr)_320px]` so the left track can shrink, and add `min-w-0` to the service-row's first column (or change line 97 to `sm:grid-cols-[minmax(0,1fr)_150px_110px_110px_auto]`). Re-check at 1024 and 1100; the generic editor at setup/offerings-editor.tsx:155 already uses a `sm:grid-cols-12` layout that behaves better.

### P1 — Add-lead and Record-revenue dialogs have no max-height or scroll, so the save button is unreachable on small phones

`apps/web/src/components/ui/dialog.tsx:20`

**What the code does.** DialogContent's base class is `fixed left-1/2 top-1/2 ... w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 ... p-6` — no `max-h-*`, no `overflow-y-auto`. Only one caller adds them: leads/conversion-flow.tsx:176 uses `className="max-h-[92vh] overflow-y-auto"`. The Add-lead dialog (leads/actions.tsx:63) and Record-revenue dialog (revenue/actions.tsx:106) use the bare `<DialogContent>`. I measured the Add-lead dialog's markup (6 fields + a textarea + description + Save button): 624px tall. At a 375x553 usable viewport it is clipped 35px at the top and 36px at the bottom with no scroll container; at 390x430 (keyboard open) it is clipped 97px at each end. At 390x664 it fits with only 20px to spare.

**What the owner experiences.** On an older or smaller Android/iPhone, the salon owner taps "Add lead", fills in the name, and the "Save lead" button is simply below the edge of the screen with nothing that scrolls. She cannot complete the task at all — she will assume the feature is broken.

**Fix.** Move the guard into the primitive: add `max-h-[calc(100dvh-2rem)] overflow-y-auto` to the base className in dialog.tsx:20 (conversion-flow's local override then becomes redundant). Also switch the centering to `top-4 bottom-4 translate-y-0` style bounds, or keep the transform but rely on `dvh` so the keyboard-shrunk viewport is respected.

### P1 — Phone and email fields have no type/inputMode, so phones give an alphabetic keyboard for the booking number attribution depends on

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:189`

**What the code does.** Line 189-195 is the Booking WhatsApp number field: `<Input value={p.bookingWhatsapp} placeholder="98765 43210" disabled={!canEdit} onChange={...} data-testid="salon-whatsapp" />` — no `type="tel"`, no `inputMode="tel"`, no `autoComplete="tel"`, even though the card above it says "Every tracked CTA sends customers to this number. Attribution depends on it." The same omission is in the Add-lead dialog: leads/actions.tsx:82 `<Input value={f.phone} .../>` and leads/actions.tsx:86 `<Input value={f.email} .../>` carry no `type` at all. The codebase already knows better — leads/conversion-flow.tsx:239 sets `inputMode="tel"` and team/actions.tsx:43 sets `type="email"`.

**What the owner experiences.** The owner taps the single most important field in the product and gets a QWERTY keyboard, then hunts for the 123 key to type ten digits. Because email also has no `type="email"`, a typo like "priya@gmail" passes the browser silently and fails on the server with an unexplained toast (see the validation finding).

**Fix.** salon/setup.tsx:189 → add `type="tel" inputMode="tel" autoComplete="tel" maxLength={14}`. leads/actions.tsx:82 → same. leads/actions.tsx:86 → add `type="email" inputMode="email" autoComplete="email"`. Sweep the remaining bare Inputs the same way: brain/editor.tsx:161 and :165 (website / wa.me link) want `type="url"`, and integrations/actions.tsx:74 (`@yourbrand`) wants `autoCapitalize="none" autoCorrect="off"`.

### P1 — Every server validation failure surfaces as a bare "Invalid input" toast that never says which field

`apps/web/src/lib/api.ts:48`

**What the code does.** fail() maps a ZodError to `{ code: "VALIDATION", message: "Invalid input", details: error.issues }` (lines 42-54). On the client, api() throws `new ApiError(body.error?.message ?? ...)` (fetcher.ts:34) and passes `details` through, but grepping `\.details` across apps/web/src/**/*.tsx returns only an unrelated salon offers field — no screen ever reads it. Every caller does `toast.error(e instanceof Error ? e.message : "Failed")` (leads/actions.tsx:51, revenue/actions.tsx:63, team/actions.tsx:71, salon/setup.tsx:53). So a malformed email against createLeadSchema (packages/shared/src/schemas.ts:131) produces exactly one word of feedback: a red toast reading "Invalid input".

**What the owner experiences.** The dialog stays open and full of the owner's typing, one toast fades away in the corner, and nothing is marked red. She has six fields and no idea which one the computer disliked. The usual outcome is that she retypes everything, fails again, and calls support — the exact cost the pilot is trying to avoid.

**Fix.** Two changes. (1) In api.ts, build a human message from the issues: `message: issues.map(i => \`${fieldLabel(i.path)}: ${i.message}\`).join(", ")` so at minimum the toast names the field. (2) In the dialogs, catch ApiError, read `err.details` (a ZodIssue[]), key it by `issue.path[0]`, and render the message under the matching Input in `text-destructive text-xs` — the pattern salon/setup.tsx:191-194 already uses for the WhatsApp number. Never let a raw Zod string like "Expected string, received undefined" reach the toast.

### P1 — All inputs are 14px, so iOS Safari zooms the page in every time the owner taps a field

`apps/web/src/components/ui/input.tsx:9`

**What the code does.** Input, Textarea and Select all render at `text-sm` (14px) — input.tsx:9, :26 and :39 respectively — and Input is only `h-9` (36px) tall. apps/web/src/app/layout.tsx:12 declares `export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#5b21b6" }` with no maximumScale, which is correct for accessibility but means iOS Safari applies its auto-zoom-on-focus rule for any input under 16px.

**What the owner experiences.** On the phone the owner uses most, tapping into "Booking WhatsApp number" or the Add-lead name field jerks the page to a zoomed-in state; the layout no longer fits, she pinches back out, taps the next field, and it zooms again. Across a 10-field salon setup that is ten zoom cycles. The 36px input height is also below the 44px touch target iOS recommends.

**Fix.** Raise the mobile font size without changing the desktop look: in input.tsx change the shared classes to `text-base sm:text-sm` and the height to `h-11 sm:h-9` for Input and Select. leads/conversion-flow.tsx already opts individual fields up to `h-11` (lines 195, 228, 249, 286) — make that the default rather than a per-field override.

### P2 — Labels are not bound to their inputs anywhere inside the app shell

`apps/web/src/app/app/b/[brandId]/leads/actions.tsx:73`

**What the code does.** `<Label>Name</Label>` followed by `<Input value={f.name} .../>` (lines 73-78) — no `htmlFor` on the Label, no `id` on the Input. Grepping `htmlFor` across apps/web/src returns 13 hits, all in the three logged-out/onboarding forms ((auth)/login/login-form.tsx, (auth)/signup/signup-form.tsx, onboarding/wizard.tsx). Every in-app form is unbound: leads/actions.tsx (6 Labels), leads/conversion-flow.tsx (10), brain/editor.tsx (15), studio/[contentId]/editor.tsx (13), salon/setup.tsx (3), revenue/actions.tsx (3), team/actions.tsx (2), setup/offerings-editor.tsx (5).

**What the owner experiences.** Tapping a label does not focus its field, which on a phone means the owner has to hit the 36px input exactly. A screen-reader user hears "edit text, blank" for every field in the product. The pattern is already correct in the signup form, so the app is inconsistent with itself.

**Fix.** Give each field an id and point the Label at it, e.g. `<Label htmlFor="lead-name">Name</Label>` / `<Input id="lead-name" .../>`. For repeated rows use the index (`id={`service-name-${i}`}`, which already exists as a data-testid in salon/setup.tsx:104). A `useId()` prefix keeps them unique when a dialog can appear twice.

### P2 — Billing ledger labels a money-adjacent column "Δ", and shows raw order status enums

`apps/web/src/app/app/billing/page.tsx:94`

**What the code does.** Line 94: `<TableHead className="text-right">Δ</TableHead>` heads the credits-changed column (cells at lines 112-117 render `{e.delta > 0 ? "+" : ""}{e.delta}`). Line 157 renders the order status straight from the database: `<Badge variant={o.status === "PAID" ? "success" : "warning"}>{o.status}</Badge>` — no `labelize()`, even though it is imported on line 16 and used for `o.kind` on line 154.

**What the owner experiences.** A Mumbai salon owner reading her billing page sees a Greek letter as a column heading on the page that explains where her money went, and statuses in shouting capitals like PENDING_PAYMENT. Both read as "this screen was not written for me".

**Fix.** Line 94 → `<TableHead className="text-right">Credits changed</TableHead>` (or "Change"). Line 157 → `{labelize(o.status)}`. While there, the Reason column already uses labelize (line 106) — keep that consistent.

### P2 — Dates render without a year or timezone, including the subscription renewal date

`apps/web/src/lib/format.ts:15`

**What the code does.** `formatDateTime` is hardcoded to `formatDate(d, "d MMM, h:mm a", tz)` — day, month, time, no year and no timezone suffix. It is used for the billing renewal hint (billing/page.tsx:41: `renews ${formatDateTime(b.subscription?.currentPeriodEnd)}`), invitation expiry (team/page.tsx:101), join dates (team/page.tsx:82), lead creation (leads/page.tsx:163) and revenue event timestamps (revenue/page.tsx:150). formatDate defaults `tz = "Asia/Kolkata"` (line 8), which is right for India, but nothing on screen says the time is IST.

**What the owner experiences.** "renews 5 Oct, 12:00 am" on a billing page gives no year, so an annual renewal and a monthly one look identical. In the leads table a lead from last Diwali is indistinguishable from one from last week, which quietly corrupts the owner's sense of whether content is still producing leads. And a revenue event stamped "11:40 pm" with no zone is ambiguous the moment anyone checks it against a bank statement.

**Fix.** Add the year whenever the date is not in the current year (or always, for billing): `formatDateTime(d, tz, { withYear: true })` → pattern `"d MMM yyyy, h:mm a"`. Append the zone abbreviation once per surface — a column header of "When (IST)" on the revenue and ledger tables is cheaper than repeating it per row.

### P2 — Raw database enums are shown to the owner in the Leads touches column and in Team roles

`apps/web/src/app/app/b/[brandId]/leads/page.tsx:157`

**What the code does.** Line 157: `{l.touches.length ? l.touches.map((t) => t.touchType).join(" → ") : "—"}` — `touchType` is the Prisma enum `VIEW | CLICK | WHATSAPP | FORM | MANUAL` (packages/db/prisma/schema.prisma:1029-1035), printed verbatim, so a cell reads "CLICK → WHATSAPP → MANUAL". `labelize` is imported on line 18 and applied to source and status but not here. Team has the same problem: team/page.tsx:78 `<Badge variant="secondary">{m.role}</Badge>` and the role dropdowns at team/actions.tsx:52 and :113 render `<option key={r}>{r}</option>` for ORG_ROLES, so the owner picks between OWNER / ADMIN / EDITOR / VIEWER in capitals.

**What the owner experiences.** The touches column is the product's core promise — "here is the chain of events that brought you this customer" — expressed in database shouting. The owner cannot tell what "FORM" versus "MANUAL" means, so the attribution story that justifies the subscription goes unread.

**Fix.** leads/page.tsx:157 → map through a plain-language table rather than labelize: `{ VIEW: "Saw the post", CLICK: "Tapped the link", WHATSAPP: "Messaged on WhatsApp", FORM: "Filled the form", MANUAL: "Added by you" }`, joined with " → ". team/actions.tsx:52 and :113 → `<option key={r} value={r}>{labelize(r)}</option>`; team/page.tsx:78 → `{labelize(m.role)}`.

### P2 — Credit ledger renders bare column headers when there are no entries, while the Orders table beside it handles it

`apps/web/src/app/app/billing/page.tsx:99`

**What the code does.** Line 99 is `{ledger.map((e) => (` with no length check, so an empty `getCreditLedger(org.id, 40)` result leaves the When / Reason / Description / Δ / Balance header row sitting above nothing. The Orders table directly below does it correctly at lines 140-145: `{b.orders.length === 0 ? (<TableRow><TableCell colSpan={4} className="text-muted-foreground text-center">No orders</TableCell></TableRow>) : ...}`.

**What the owner experiences.** A brand-new pilot account lands on Billing and sees a headed table with no rows and no explanation, which reads as a loading failure rather than "nothing has happened yet".

**Fix.** Mirror the Orders pattern: `{ledger.length === 0 ? <TableRow><TableCell colSpan={5} className="text-muted-foreground text-center">No credit activity yet — your monthly credits appear here the day they are granted.</TableCell></TableRow> : ledger.map(...)}`.

### P2 — Remove-member button has no accessible name and confirms with a bare window.confirm

`apps/web/src/app/app/team/actions.tsx:122`

**What the code does.** Lines 121-136: `<Button variant="ghost" size="icon-sm" onClick={async () => { if (!confirm("Remove this member?")) return; ... }}><Trash2 /></Button>` — icon-only, no `aria-label`, and the confirm text does not name the person. The sibling erasure control in leads/actions.tsx:227 does it right: `aria-label={`Erasure request for ${name}`}`.

**What the owner experiences.** A screen reader announces "button" with no indication of what it removes, and a sighted user gets a browser dialog asking about "this member" with no name while the table row it belongs to is covered by the modal — easy to remove the wrong person.

**Fix.** Pass the member's name into RemoveMember (team/page.tsx:86 already has `m.user.name`), then `aria-label={`Remove ${name}`}` and `confirm(`Remove ${name} from the team?`)`. Better still, use the existing `<Dialog>` primitive so the row stays visible behind it.

### P2 — Salon service rows rely on placeholders alone, so the labels vanish as soon as the owner types

`apps/web/src/app/app/b/[brandId]/salon/setup.tsx:97`

**What the code does.** The row at lines 97-135 has no `<Label>` at all: the fields are identified only by `placeholder="Service name"` (line 101), `placeholder="₹ from"` (line 124) and `placeholder="₹ to"` (line 134), and the category `<Select>` has no label either. Below `sm` the row stacks into a single column (`grid gap-2` with the columns only applying at `sm:`), so four unlabelled boxes appear one under another. The generic equivalent at setup/offerings-editor.tsx:155-200 does this properly with `<Label>Name</Label>`, `<Label>Category</Label>`, `<Label>Price from (₹)</Label>`, `<Label>Price to (₹)</Label>`.

**What the owner experiences.** On the phone, after entering "Keratin / 3500 / 6000", the owner scrolls back up and sees three numbers in identical boxes with nothing saying which is the starting price. On a service menu of fifteen rows that is where wrong prices get saved — and prices are what every attributed-revenue number is built on.

**Fix.** Add a visually-hidden or `sm:sr-only` label per field, or copy the offerings-editor structure: on mobile show `<Label>` above each control and hide the labels from the second row onward at `sm:` where the column headers make them redundant. At minimum add `aria-label` to all four controls.

### P2 — Pilot ops cockpit packs 12 columns with operator jargon into one table

`apps/web/src/app/admin/pilot/page.tsx:123`

**What the code does.** Lines 123-134 declare twelve headers — Salon, Onboarding, Ready, Approved, Published, Clicks, Leads, Paid, Revenue, "Premium s", "COGS", Health — and the Salon cell (lines 140-147) additionally stacks city, join date and price, while the Ready cell (167-183) stacks three colour-coded words. Nothing collapses at any breakpoint; the table only scrolls inside table.tsx's `overflow-x-auto`.

**What the owner experiences.** This is the internal operator surface, so a non-technical owner never sees it — but the operator running the Mumbai pilot from a laptop still has to scroll sideways to reach Revenue and Health, the two columns that decide who to call today. "Premium s" and "COGS" are also unexplained abbreviations for anyone who joins the pilot team later.

**Fix.** Split into a compact identity+health table (Salon, Onboarding, Leads, Revenue, Health) with the funnel counters behind a per-row expand, or move Approved/Published/Clicks/Premium/COGS into the existing KpiGrid cards below. Rename the headers to "Premium seconds" and "AI cost", and put the definition in the CardDescription at line 115.

### P2 — The booking date defaults to the UTC date, not the salon's date

`apps/web/src/app/app/b/[brandId]/leads/conversion-flow.tsx:72`

**What the code does.** Line 72 seeds the form with `scheduledFor: new Date().toISOString().slice(0, 10)` — `toISOString()` is always UTC, so between 00:00 and 05:30 IST the pre-filled date is yesterday. Every other date in the app is rendered through the brand timezone (lib/format.ts:8 defaults to Asia/Kolkata and leads/page.tsx:163 passes `ctx.brand.timezone`), so the default here is inconsistent with how it will be displayed back.

**What the owner experiences.** A late-night walk-in recorded after midnight is filed under the previous day, so the daily booking counts and the revenue-by-day attribution the pilot is measured on drift by one. The owner has no reason to double-check a date the app pre-filled.

**Fix.** Derive the default from the brand timezone the page already loads, e.g. `new TZDate(new Date(), brandTimezone)` formatted as `yyyy-MM-dd` (the `@date-fns/tz` TZDate helper is already a dependency, used in lib/format.ts:2), and pass `brand.timezone` into ConversionFlow from leads/page.tsx:55 alongside `labels`.

---
