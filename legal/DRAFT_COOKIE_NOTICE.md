# DRAFT — REQUIRES LEGAL REVIEW

**Cookie and tracking notice (working draft)**

> Prepared by an engineering process. **Not legal advice. Not reviewed by a lawyer.**

## What GrowthOS sets

GrowthOS sets exactly one cookie, and only when someone clicks a tracked link in a business's
social post.

| Name | Purpose | Type | Lifetime | Contains |
|---|---|---|---|---|
| `gos_vid` | Connects a later booking or order back to the post that produced it | First-party, `httpOnly`, `SameSite=Lax` | `[180 days — ENGINEERING ASSUMPTION]` | A random identifier only |

The cookie contains no name, phone number, email address or any directly identifying value.

## What else is recorded at the moment of the click

Recorded **before** the redirect, so attribution survives a failed redirect:

- The tracked link that was clicked and the content it belongs to
- A one-way hash of the IP address (the raw address is not stored)
- The browser user-agent string and the referring page
- The time of the click
- A short human reference (for example `GOS-7K4M`) also shown in the pre-filled message

## What we do not do

- No third-party advertising or analytics cookies
- No cross-site tracking
- No profile is built across different businesses
- No fingerprinting beyond the user-agent recorded above

## Open questions for counsel

1. **`[Is prior consent required before setting `gos_vid` on a redirect, or does a legitimate-interest / functional characterisation apply?]`**
2. **`[Must a notice be displayed before the redirect, and if so, does an interstitial defeat the purpose of a click-to-chat link?]`**
3. **`[Is the hashed IP still personal data in this context?]`**
4. **`[Is 180 days defensible, or should it be shorter?]`**
5. **`[Whose notice is this — the business's or ours — given the business owns the customer relationship?]`**

## Where this is implemented

- Cookie is set in the tracked-redirect handler
- Click records are stored per tracking link
- Nothing here depends on a third-party tag or SDK
