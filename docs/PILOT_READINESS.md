# Pilot readiness

Whether GrowthOS can carry a real paying salon today, judged against the code. Updated at the end
of the pilot UX phase.

## Verdict

**Not yet.** The customer journey works end to end and the trust problems are fixed, but onboarding
does not collect the fields attribution depends on, and no real provider credentials exist.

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

## What is not ready

| Blocker | Why it matters | Kind |
|---|---|---|
| **Onboarding does not collect conversion-critical fields** | The vertical registry marks booking number, service menu and locality as "attribution depends on it"; no screen renders them. An owner can finish onboarding with no way for a rupee to be attributed. | Code |
| **Onboarding cannot be saved and resumed** | Nothing is persisted between steps. An interruption means starting again. | Code |
| **Mock publications can look real** | With mock publishers — the default until Instagram credentials exist — invented view counts appear as performance. | Code |
| **No per-content ROI view** | Clicking a top post lands in the script editor, not in "what did this earn". | Code |
| **No provider credentials** | LLM, video, TTS, YouTube, payments are all mock. The loop is real; the creative input is not. | External |
| **Instagram publishing** | Blocked on Meta App Review. Export-first is the working path. | External |
| **No email provider** | Password reset links cannot be delivered in production. | External |
| **Legal artefacts unapproved** | Privacy notice, cookie notice, lawful basis, retention, DPR process, pilot agreement all need counsel. | External |
| **No staging environment** | Config and smoke test are ready; no host exists. | External |

## The one-line answer

Everything from a tracked click to an attributed rupee is real and works on a phone. What stands
between here and a paying pilot is onboarding that collects the right fields, and credentials that
only a human can obtain.
