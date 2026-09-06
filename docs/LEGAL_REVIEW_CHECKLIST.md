# Legal review checklist

**GrowthOS does not claim legal compliance.** This checklist states what the product supports
and what a qualified reviewer must decide. Nothing here is legal advice.

Status vocabulary:

- `PRODUCT SUPPORT EXISTS` — the product has the mechanism; the policy decision is still needed.
- `LEGAL REVIEW REQUIRED` — a human with authority must decide before real customer data flows.
- `BLOCKED` — cannot proceed without an external approval or artefact.
- `NOT APPLICABLE` — out of scope for the salon pilot.

| # | Item | Status | What exists in the product | What a reviewer must decide |
|---|---|---|---|---|
| 1 | **DPDP applicability** | `LEGAL REVIEW REQUIRED` | Tenant isolation, encrypted tokens, audit logs, an operational gate that blocks real customer data until acknowledged. | Whether GrowthOS is a Data Fiduciary, the salon is, or both jointly; and which phased obligations apply. |
| 2 | **Privacy notice** | `BLOCKED` | Nothing published. The gate requires an operator to confirm one exists. | Draft and publish a notice covering leads, tracking cookies and AI processing. |
| 3 | **Consent / lawful processing basis** | `BLOCKED` | Leads are stored with `sourceClass` and the identity of the staff member who entered them. | The lawful basis for storing a salon customer's phone number without collecting consent from that customer directly. |
| 4 | **Processor / vendor terms** | `LEGAL REVIEW REQUIRED` | Provider adapters are isolated and individually switchable; `LIVE_PROVIDER_ACTIVATION.md` lists every processor. | Whether Anthropic/OpenAI/fal/Sarvam/Meta/Google/Razorpay terms are acceptable, and whether DPAs are needed. |
| 5 | **Retention and deletion** | `LEGAL REVIEW REQUIRED` | Cascade deletes on brand/org removal. Retention values are documented assumptions only. | Actual retention periods per data class, and whether automated deletion is required. |
| 6 | **Data principal requests** | `BLOCKED` | **No access/erasure endpoint exists.** Manual DB work only. | Whether a request flow is required before the pilot, and its SLA. |
| 7 | **Cross-border processing** | `LEGAL REVIEW REQUIRED` | Providers are configurable; region pinning is not implemented. | Whether prompt content and media may leave India, and whether any provider must be India-hosted. |
| 8 | **Customer data for model improvement** | `LEGAL REVIEW REQUIRED` | **Default is no.** OD-08 defaults to no cross-customer use; nothing trains on customer data; the gate has an explicit acknowledgement. | Whether pilot outcomes may be used for benchmarks, and what the contract must say. |
| 9 | **Aggregated benchmarking rights** | `LEGAL REVIEW REQUIRED` | Cohort priors are static industry constants in code, **not** derived from customer data. | Whether future cohort benchmarks from real customers are permitted. |
| 10 | **AI-generated media disclosure** | `PRODUCT SUPPORT EXISTS` | Per-brand `aiDisclosureEnabled`; disclosure appended to captions and included in the export package; provenance stored on the content item. | Whether the current wording satisfies the amended IT Rules on synthetically generated information, and whether visible on-media labelling is required. |
| 11 | **Virtual influencer disclosure** | `PRODUCT SUPPORT EXISTS` | AI UGC requires a consented identity record; disclosure applies. | Whether ASCI guidance requires stronger or differently-worded disclosure. |
| 12 | **Face consent** | `PRODUCT SUPPORT EXISTS` | `IdentityConsent` with `faceConsent`, `commercialUseConsent`, granted/revoked timestamps; AI UGC is unroutable without it. | Whether a recorded boolean is a sufficient artefact, or a signed document is required. |
| 13 | **Voice consent** | `PRODUCT SUPPORT EXISTS` | `IdentityConsent.voiceConsent`; TTS uses synthetic stock voices, not cloned ones. | Whether stock TTS needs disclosure at all. |
| 14 | **Salon marketing claims** | `PRODUCT SUPPORT EXISTS` | `findUnsafeClaims()` blocks invented counts, ratings, superlatives, guarantees, award and medical claims unless the business supplied them; supplied claims render as USER_SUPPLIED. | Whether the blocked-pattern list is sufficient for ASCI, and who is liable for a supplied claim. |
| 15 | **Before/after image consent** | `PRODUCT SUPPORT EXISTS` | `MediaAsset.containsIdentifiablePerson` + `customerConsentConfirmed` + `commercialUseConfirmed`; the router excludes unconfirmed identifiable media. | Whether a salon's checkbox is adequate evidence of a customer's consent. |
| 16 | **Customer testimonial consent** | `PRODUCT SUPPORT EXISTS` | Testimonials stored as `BrandClaim` with `verified` and `evidenceUrl`; unverified ones are labelled supplied. | Whether testimonials may be used in paid-style creatives without written consent. |
| 17 | **Platform terms** | `LEGAL REVIEW REQUIRED` | No scraping anywhere. Trends come from official APIs, user-submitted URLs or human curation. Export-first publishing is the owner posting their own content. | Whether curated trend references and the export workflow comply with Instagram/YouTube terms. |
| 18 | **WhatsApp policies** | `LEGAL REVIEW REQUIRED` | Click-to-chat `wa.me` links only (no Cloud API messaging without credentials). Prefilled text is a booking enquiry from the customer. | Whether prefilled click-to-chat text and the Cloud API digest flow comply with WhatsApp Business policy. |
| 19 | **Cookie notice** | `BLOCKED` | `gos_vid` is httpOnly, 180 days, set on redirect. | Whether a notice or consent banner is required before the redirect. |
| 20 | **Contract with pilot salons** | `BLOCKED` | Pilot pricing and cohort tracking exist. | The pilot agreement itself: term, price, data rights, termination. |

## Bottom line

Nine items have product support waiting on a decision. **Five are blocked on artefacts only a
human can produce**: privacy notice, lawful basis, data-principal request flow, cookie notice
and the pilot contract. Real customer mode stays off until those are resolved.
