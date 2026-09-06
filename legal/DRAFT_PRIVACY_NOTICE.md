# DRAFT — REQUIRES LEGAL REVIEW

**Privacy Notice (working draft)**

> This document was prepared by an engineering process as a starting point for counsel. It is
> **not legal advice**, has **not been reviewed by a lawyer**, and must not be published in this
> form. Bracketed items `[LIKE THIS]` require a decision before review.

---

## 1. Who we are

`[LEGAL ENTITY NAME]` ("GrowthOS", "we") operates the GrowthOS platform, which helps businesses
in India plan, produce and publish organic social content and measure the customers it produces.

- Registered address: `[ADDRESS]`
- Contact for privacy questions: `[PRIVACY CONTACT EMAIL]`
- Grievance officer: `[NAME, CONTACT]` — **`[LEGAL REVIEW: is a grievance officer required at our scale?]`**

## 2. Two different groups of people

This notice covers two distinct groups, and the roles differ. **`[LEGAL REVIEW: confirm the
controller/processor characterisation for each group.]`**

| Group | Who they are | Our likely role |
|---|---|---|
| **Business users** | Salon owners, staff and operators with a GrowthOS login | We determine purposes — likely a Data Fiduciary |
| **Business customers (leads)** | People who click a business's tracked link and become that business's customer | The business determines purposes; we likely process on their behalf — **`[LEGAL REVIEW]`** |

## 3. What we collect

### From business users
- Name, email address, password hash, and Google account identifier if you sign in with Google
- Your business details: name, city, services or products, prices, brand voice, contact numbers
- Media you upload: photographs, video, logos
- Usage of the product, for support and billing

### From people who click a business's tracked link
- A randomly generated visitor identifier stored in a cookie named `gos_vid` (see §7)
- A hashed version of the IP address, the browser user-agent, and the referring page
- The time of the click and which content it came from
- A short booking reference (for example `GOS-7K4M`) shown in the pre-filled message

### Entered by the business about its own customers
- Name, phone number, email address where supplied
- Bookings or orders, the offering purchased, amounts and payment method
- Notes the business chooses to record

> **We do not obtain consent directly from a business's customers.** The business supplies that
> data. **`[LEGAL REVIEW: what is the lawful basis, and what must the business warrant to us?]`**

## 4. Why we process it

| Purpose | Data used |
|---|---|
| Providing the service | Business user and business data |
| Generating content | Business details, offerings, uploaded media |
| Measuring which content produced customers | Click data, lead and conversion records |
| Billing | Account and subscription data |
| Support and dispute resolution | Audit logs |
| Security and abuse prevention | Authentication and request metadata |

**We do not use one customer's data to improve results for another customer.** Cross-customer
benchmarking is not enabled. **`[LEGAL REVIEW: confirm before any change.]`**

## 5. AI processing and third parties

Generating content may send business context — brand description, offerings, prices, tone — to
third-party AI providers. Depending on configuration these may include `[LIST ACTIVE PROVIDERS]`.

- We do not send a business's customer personal data to AI providers.
- Providers may process data outside India. **`[LEGAL REVIEW: cross-border transfer analysis.]`**
- AI-generated media is labelled as AI-assisted where the business enables disclosure.

## 6. Sharing

We share data with: hosting and database providers, AI providers as above, payment providers when
configured, and social platforms when a business connects an account. We do not sell personal data.

## 7. Cookies and tracking

We set one cookie, `gos_vid`, when someone clicks a tracked link. It is a random identifier with
no name or contact details, is `httpOnly`, and lasts `[RETENTION: currently 180 days]`. Its only
purpose is to connect a later booking to the content that produced it.

**`[LEGAL REVIEW: is prior consent required before setting this cookie on the redirect?]`**

## 8. Retention

**`[ALL VALUES BELOW ARE ENGINEERING ASSUMPTIONS AWAITING A DECISION.]`**

| Data | Proposed retention |
|---|---|
| Account data | Life of account + 30 days |
| Business data and media | Life of contract + 90 days |
| Lead and customer data | `[UNDECIDED — engineering assumption is 24 months]` |
| Click and tracking data | 180 days for the cookie; click records with the brand |
| Payment and revenue records | `[UNDECIDED — may be a financial record with a statutory period]` |
| Audit logs | 24 months |

## 9. Your rights

Subject to applicable law you may request access, correction, erasure, or a copy of your data,
and may withdraw consent where processing relies on it.

> **Current limitation, stated plainly:** GrowthOS does not yet have a self-service flow for
> access or erasure requests. They are handled manually at `[PRIVACY CONTACT EMAIL]`.
> **`[LEGAL REVIEW: is a self-service flow required before the pilot?]`**

## 10. Security

Passwords are hashed. Social account tokens are encrypted at rest. Access is restricted by
organization and role. Webhooks are signature-verified. No system is perfectly secure.

## 11. Changes

We will update this notice as the product changes and record the date of the last revision.

_Last revised: DRAFT — never published._
