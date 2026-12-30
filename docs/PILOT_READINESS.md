# Pilot readiness

Whether GrowthOS can carry a real paying salon today, judged against the code. Updated at the end
of the provider-activation phase.

## Verdict

**Pilot infrastructure ready; blocked on credentials and counsel.** Every customer-blocking defect
is fixed, and the machinery for switching providers on is built and proven: activation is a key
plus one command, with a smoke target per provider that proves the *product* works rather than
that the key parses.

**No provider credential exists in this repository.** Nothing could be activated in this phase, so
every provider remains MOCK or NOT_CONFIGURED and says so on every surface. That is the honest
state, not a failure of the phase — see [PROVIDER_ACTIVATION.md](PROVIDER_ACTIVATION.md) for what
each one becomes and how to prove it.

What remains between here and a paying pilot is entirely external: provider credentials, Meta App
Review, an email sender, legal sign-off and a hosting account.

## What is ready

| Area | State |
|---|---|
| Account recovery | Password reset works: single-use link, one-hour expiry, hashed token, rate-limited, audited. Delivery is honest when no email provider exists. |
| Knowing what to do | The home page leads with one action and a button, ordered deterministically: uncollected money, then a waiting customer, then a reel to post, then one to review, then unseen ideas. |
| Understanding a recommendation | Each idea carries concept, hook, why it was recommended, format, offering, language, CTA and the trend evidence. |
| Editing a creative | Every edit is a version; nothing is destroyed. Regenerate and Localize replace what is on screen; unsaved edits are saved first, not discarded. Saved/Unsaved is stated. |
| Knowing the cost | Creating a reel confirms the real estimate first — credits split by purpose, resulting balance, premium seconds, and any blocker. Nothing is charged by looking. |
| Honest fallback | With no video provider the reel is built from the business's own photos, no premium seconds are charged, and the creative says so. |
| Publishing | Assisted publishing: download, caption, tracking link, cover, mark published. Instagram API is blocked on Meta App Review and is labelled that way, not green. |
| Tracking a customer | Tracked click → WhatsApp with a quotable reference, recorded before the redirect. Live, no platform credential needed. |
| Recording the outcome | Each lead row shows its own next step. A booking can wait for payment and be settled later, on a phone, with a numeric keypad and UPI first. |
| Honest money | Attributed revenue means revenue traced to content; the till total is reported separately. ROI is computed from the attributed figure. |
| Honest data | Seeded revenue and the demo trend baseline are SYNTHETIC. An E2E test asserts no "Real" chip appears on demo money. |
| Customer vs operator | The demo account is a customer account; /admin needs a separate operator identity. |
| Personal data | The real-customer gate is enforced server-side on lead, conversion, payment and both public webhooks. Off by default; counsel approval cannot be self-granted. |
| Phone | Booked/paid flow tested at 390px. Navigation drawer is a proper modal with focus trap and Escape. Inputs are 16px so iOS does not zoom. |
| Setting up a business | Nine steps, all decided by the vertical: a salon is asked for its booking number and locality, a restaurant for its cuisine and ordering link and never for a locality. Saved on the server at every step boundary, so a closed tab costs nothing. See [ONBOARDING_ARCHITECTURE.md](ONBOARDING_ARCHITECTURE.md). |
| Adding a second business | "Add a business" starts a clean setup instead of reopening the finished one, which used to rename the first business rather than create a second. |
| Mock publications | A demo publication says so on the card, offers no "View post" link, and its link is not an instagram.com address. Reach from it is excluded from every total, the timeline, and what the learning loop is trained on. Clicks, enquiries, bookings and money stay real for every post. |
| Per-content ROI | A top post opens on what it earned: revenue, cost by kind, net, return, cost per enquiry, and reach only where a platform measured it. |
| A guess vs an answer | Brand Brain fields a model filled in are labelled "AI guess" and listed in a banner until she confirms them. Pressing Save does not silently confirm what she never read. |
| Premium seconds | Seconds bought in a credit pack survive a plan change and a period roll; the plan allowance is spent first. |
| Who may edit what | Every screen asks the shared permission matrix. A unit test fails the build if a screen writes its own role list again. An editor — the default invite role — can keep the service menu without being handed the Brand Brain, the booking number or asset uploads. |
| Turning a provider on | `pnpm smoke:provider:<name>` per provider, opt-in, outside CI, cost-bounded. A provider is not activated because a key exists, only because the smoke run passed. |
| Knowing the configuration is sane | One derivation — `validateConfig()` — shared by the boot guard, `pnpm run doctor` and every status surface. Half-configured providers are refused rather than left to read as configured and do nothing. |
| Being supervised | Web and worker both serve liveness and readiness. Readiness covers database, storage and the queue; unconfigured and externally blocked providers are listed as degraded and never fail the probe. |
| The queue under load and failure | Proven against a real worker process by `pnpm check:queue`. An unreachable Redis fails fast instead of hanging the request, the work stays on the record, and the worker re-dispatches it when Redis returns. |
| Getting the data back | `pnpm check:backup` dumps, restores into a throwaway database and compares row counts and attribution integrity. Object-storage recovery is **untested** — there is no object storage to test. |
| Deciding a salon is ready | Twelve items derived from stored state, shown per salon in the operator cockpit. Counsel approval cannot be substituted by an operator's; items only a human can establish never auto-pass. |

## What is not ready

| Blocker | Why it matters | Kind |
|---|---|---|
| **No provider credentials** | LLM, video, TTS, YouTube, payments are all mock. The loop is real; the creative input is not. | External |
| **Instagram publishing** | Blocked on Meta App Review. Export-first is the working path. | External |
| **No email provider** | Password reset links cannot be delivered in production. The sender is implemented (Resend or Postmark, plus `EMAIL_FROM`); without both halves the product reports the channel as unconfigured rather than claiming a link was sent. | External |
| **No staging host** | Configuration is proven — the exact environment STAGING_SETUP prescribes is a unit-test fixture asserted to boot, and five ways of getting it wrong are asserted to be refused. No hosting account exists, so nothing has been deployed. | External |
| **No Instagram OAuth flow** | Beyond App Review, there is no consent flow in this codebase: `META_APP_ID` and `META_APP_SECRET` alone connect nothing. Engineering work that follows a credential. Export-first is unaffected. | Code, blocked on External |
| **Legal artefacts unapproved** | Privacy notice, cookie notice, lawful basis, retention, DPR process, pilot agreement all need counsel. | External |
| **No staging environment** | Config and smoke test are ready; no host exists. | External |

## The one-line answer

Everything from a tracked click to an attributed rupee is real, works on a phone, and says where
its numbers came from. What stands between here and a paying pilot is credentials, approvals and a
host — none of which is code.
