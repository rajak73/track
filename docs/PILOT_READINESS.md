# Pilot readiness

Whether GrowthOS can carry a real paying salon today, judged against the code. Updated at the end
of the pilot UX closure phase.

## Verdict

**Ready in code; blocked on credentials and counsel.** Every customer-blocking defect we could
reproduce is fixed. Setup now collects the fields attribution depends on, survives being left, and
is driven by the vertical rather than by a salon script. What remains between here and a paying
pilot is entirely external: provider credentials, Meta App Review, an email sender, legal sign-off
and a host.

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
| Who may edit what | Every screen asks the shared permission matrix. A unit test fails the build if a screen writes its own role list again. |

## What is not ready

| Blocker | Why it matters | Kind |
|---|---|---|
| **No provider credentials** | LLM, video, TTS, YouTube, payments are all mock. The loop is real; the creative input is not. | External |
| **Instagram publishing** | Blocked on Meta App Review. Export-first is the working path. | External |
| **No email provider** | Password reset links cannot be delivered in production. The sender is implemented (Resend or Postmark, plus `EMAIL_FROM`); without both halves the product reports the channel as unconfigured rather than claiming a link was sent. | External |
| **Legal artefacts unapproved** | Privacy notice, cookie notice, lawful basis, retention, DPR process, pilot agreement all need counsel. | External |
| **No staging environment** | Config and smoke test are ready; no host exists. | External |

## The one-line answer

Everything from a tracked click to an attributed rupee is real, works on a phone, and says where
its numbers came from. What stands between here and a paying pilot is credentials, approvals and a
host — none of which is code.
