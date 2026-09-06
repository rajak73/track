# DRAFT — REQUIRES LEGAL REVIEW

**Data retention policy (working draft)**

> Prepared by an engineering process. **Not legal advice.** Every period below is an
> **engineering assumption** and needs a decision. Nothing is enforced automatically yet.

## Current reality, stated plainly

1. **No automated deletion exists.** Data is removed only when a brand or organization is deleted, which cascades.
2. **Every period below is a proposal**, not an approved policy.
3. **There is no per-record erasure flow** for a single lead.

## Proposed schedule

| Data class | Proposed retention | Rationale | Status |
|---|---|---|---|
| Account and login | Life of account + 30 days | Recovery window | `[DECIDE]` |
| Business profile, offerings | Life of contract + 90 days | Reactivation | `[DECIDE]` |
| Uploaded media | Life of contract + 90 days | Owned by the business | `[DECIDE]` |
| Generated media | Life of contract + 90 days | Deliverable | `[DECIDE]` |
| **Lead / customer personal data** | **`[UNDECIDED — assumption 24 months]`** | Attribution needs history; minimisation argues for less | **`[BLOCKING]`** |
| Click and tracking records | Retained with the brand | Attribution integrity | `[DECIDE]` |
| `gos_vid` cookie | 180 days | Typical consideration window | `[DECIDE]` |
| Conversions and revenue | **`[UNDECIDED — possibly a statutory financial record]`** | May be governed by tax law | **`[BLOCKING]`** |
| AI generation logs (prompt summary, model, cost) | 24 months | Cost control, debugging | `[DECIDE]` |
| Audit logs | 24 months | Dispute resolution | `[DECIDE]` |
| Performance dataset | Life of contract | The learning loop | `[DECIDE]` |

## What must be built once periods are approved

1. A scheduled deletion job per data class
2. A per-lead erasure path that preserves aggregate counts without personal data
3. An export path for a data-principal request
4. Evidence that deletion actually occurred

**`[LEGAL REVIEW: which of these must exist before the first real customer, and which may follow?]`**

## Deletion behaviour today

- Deleting a brand cascades to its content, assets, leads, conversions, revenue and performance records
- Deleting an organization cascades to its brands
- Media files on disk or object storage are removed when the asset row is deleted
- Platform-level AI generation records survive organization deletion, because they carry no customer personal data
