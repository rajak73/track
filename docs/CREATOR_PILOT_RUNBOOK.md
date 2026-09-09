# Creator pilot runbook

How to run the first creator through GrowthOS, and what to refuse to do.

## Before you invite anyone

| Gate | State today |
|---|---|
| Creator Mode works end to end | ✅ 17/17 E2E |
| Business Mode unaffected | ✅ full batched suite green |
| Provider credentials | ❌ none configured — all providers MOCK |
| Staging host | ❌ `HOST_NOT_AVAILABLE` |
| Counsel approval covering creators | ❌ **not obtained** — see Legal below |

**Creator Mode is BETA and must be described as such to anyone you invite.** It has been through
no real creator pilot.

## Legal — read before onboarding a real creator

The existing counsel gate is intact and unchanged: real-customer mode still requires every legal
artefact in state `APPROVED_BY_COUNSEL`, and `APPROVED_BY_OPERATOR` does not satisfy it.

**Do not assume the business drafts cover creators.** They were written for a salon processing its
own customers' data. Creator Mode introduces materially different processing:

1. **The creator is the data subject, not a business's customer.** Their handle, niche, audience
   description and posting behaviour are personal data about an individual, held under a different
   basis than a salon's booking records.
2. **Creator-supplied performance data** about their own audience — even in aggregate — is new.
3. **Creator footage** frequently shows the creator's own face and voice. The identity-consent
   model was built for a salon photographing a customer; here the subject and the account holder
   are the same person, which changes what consent means and who can withdraw it.
4. **Content produced in the creator's name and voice** raises attribution and misrepresentation
   questions the business drafts do not address.
5. **Platform terms.** Export-first keeps GrowthOS out of automated posting, but the terms of
   service for a creator's own account should be reviewed for tooling restrictions.

Required before real creator onboarding: counsel review and approval of the privacy notice, the
terms, the DPA, and the identity-consent language extended to cover a creator as their own subject.

Until then, Creator Mode is for the demo workspace and internal testing only.

## The demo workspace

`pnpm db:seed` creates **Ananya Codes** in the demo organization: a technology creator with four
pillars, seven ideas, three approved, two rendered and published, and clearly-labelled demo
metrics. Every seeded number carries `sourceClass: SYNTHETIC` — never `USER_SUPPLIED`, because
nobody typed them.

Login: `demo@growthos.in` / `demo1234`, then switch workspace to Ananya Codes.

## The dry run

1. Sign up → **I create content**
2. Niche (+ sub-niche in their own words)
3. Name and handle
4. Platforms and posting rhythm
5. Who they are making it for
6. Goals — the first one picked is what Performance leads with
7. Content pillars — two minimum, pre-filled from the niche
8. Style, footage, readiness
9. Home → next action
10. Ideas → approve one
11. Storyboard → check the segments and the premium seconds
12. Edit hook/script/CTA if needed
13. Estimate → render
14. Video preview
15. Export: download, copy caption and title
16. Post it themselves, then **Mark published**
17. Performance → **Add results** from their own app
18. Confirm the numbers are badged *Entered by you*
19. Confirm the learning tier updates

## What to refuse

- Do not describe Creator Mode as generally available
- Do not promise automatic Instagram publishing
- Do not promise brand deals, sponsorships or income
- Do not enter a creator's numbers on their behalf and let them read as theirs
- Do not onboard a real creator before counsel approves the artefacts above
- Do not use a creator's footage for anything outside their own workspace

## Operating notes

- Providers are MOCK. Reels are real ffmpeg renders from real footage; nothing is AI-generated
  until `FAL_KEY` exists.
- Premium seconds are metered but currently unusable (no provider), so every creator reel is a
  deterministic render today.
- Manual metrics are the only real performance data that exists. Treat the demo workspace's
  numbers as illustrations, never as evidence.
