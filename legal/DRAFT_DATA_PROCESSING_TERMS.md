# DRAFT — REQUIRES LEGAL REVIEW

**Data processing terms (working draft)**

> Prepared by an engineering process as an accurate description of what the system does, so
> counsel can draft proper terms. **Not legal advice. Not a contract.**

## 1. Roles

**`[LEGAL REVIEW — this is the foundational open question.]`**

Working assumption for discussion only:

| Data | Business's role | GrowthOS's role |
|---|---|---|
| Business user accounts | — | Fiduciary |
| Business profile and media | Owner | Processor |
| The Business's customers (leads, bookings, revenue) | Likely Fiduciary | Likely Processor |

## 2. Subject matter and duration

Processing lasts for the term of the agreement plus the retention periods in the retention policy.

## 3. Nature and purpose

| Purpose | Personal data involved |
|---|---|
| Generating content | Business data only; no customer personal data |
| Tracked links and attribution | Visitor identifier, hashed IP, user-agent |
| Lead and conversion records | Customer name, phone, email as entered by the Business |
| Reporting | Aggregates derived from the above |
| Support | Audit records |

## 4. Categories of data principals

1. Business users (owners, staff, operators)
2. Customers of the Business who click a tracked link or are recorded as a booking

## 5. Sub-processors

| Sub-processor | Purpose | Personal data sent | Location |
|---|---|---|---|
| `[HOSTING PROVIDER]` | Application and database hosting | All stored data | `[REGION]` |
| `[OBJECT STORAGE]` | Media storage | Uploaded and generated media | `[REGION]` |
| Anthropic / OpenAI | Content generation | **Business data only** | Outside India |
| fal.ai | Video and image generation | Prompt text only | Outside India |
| Sarvam AI | Translation and speech | Content text only | India |
| Meta | Publishing, when connected | Content and account tokens | Outside India |
| Google | Publishing and trend data, when connected | Content and account tokens | Outside India |
| Razorpay | Payments, when connected | Payment metadata | India |

**`[LEGAL REVIEW: cross-border transfer analysis, and whether each sub-processor's standard terms are acceptable.]`**

> **Design note:** the system does not send a Business's customer personal data to any AI
> provider. Only business context — brand description, offerings, prices, tone — is sent.

## 6. Security measures actually implemented

- Passwords hashed with bcrypt
- Social platform tokens encrypted at rest with AES-256-GCM
- Tenant isolation enforced server-side on every request; cross-tenant access returns "not found"
- Role-based permissions from a single definition
- Inbound webhooks verified by HMAC signature
- Uploads validated by sniffed content type and size limit
- Storage keys rejected if they attempt path traversal
- IP addresses stored only as a one-way hash
- Audit log for sensitive operator actions

## 7. Assistance to the Business

GrowthOS will assist with data principal requests. **Current limitation: this assistance is
manual.** See the data principal request draft.

## 8. Breach notification

`[PLACEHOLDER — notification period and process to be set by counsel.]`

## 9. Deletion and return

On termination the Business may request an export. Deleting the organization cascades to all its
brands, content, leads, conversions, revenue and media.

## 10. Audit

`[PLACEHOLDER — audit rights to be determined.]`

---

## What counsel should focus on

1. The controller/processor characterisation in §1 — everything else follows from it
2. Cross-border transfers in §5
3. Whether manual data principal assistance is sufficient (§7)
4. Breach notification obligations (§8)
5. Whether a separate agreement is needed between the Business and its own customers
