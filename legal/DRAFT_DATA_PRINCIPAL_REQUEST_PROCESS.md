# DRAFT — REQUIRES LEGAL REVIEW

**Data principal request process (working draft)**

> Prepared by an engineering process. **Not legal advice.** This describes a proposed process
> and states honestly what the product can and cannot do today.

## Current capability — read this first

| Request type | Can GrowthOS do it today? |
|---|---|
| Access (copy of data) | **Manually only.** Requires an engineer running database queries. |
| Correction | **Partially.** A business user can edit their own and their brand's data. Lead records can be edited through the UI. |
| Erasure of one lead | **Manually only.** No self-service endpoint exists. |
| Erasure of a whole account | **Yes**, by deleting the organization, which cascades. |
| Portability | **Manually only.** |
| Withdraw consent | **`[Depends on the lawful basis, which is undecided.]`** |

**`[LEGAL REVIEW: which of these must be self-service before the first real customer?]`**

## Who receives a request

A request may reach us from:

1. **A business user** about their own account — we handle it directly.
2. **A customer of a business** about data the business entered — **`[LEGAL REVIEW: does this route to us, to the business, or both? The answer follows from the controller/processor characterisation.]`**

## Proposed process

### Step 1 — Receipt
Requests arrive at `[PRIVACY CONTACT EMAIL]`. Log the date, requester, and request type.

### Step 2 — Verification
Verify the requester actually is the data principal, without collecting more personal data than
necessary. **`[LEGAL REVIEW: acceptable verification standard?]`**

For a lead, the practical identifiers are the phone number or email address the business recorded,
and possibly a booking reference such as `GOS-7K4M`.

### Step 3 — Locate
Data for one person may exist in: leads, attribution touches, conversions, revenue events,
click events (via the visitor identifier), and WhatsApp message records.

### Step 4 — Act

| Request | Action |
|---|---|
| Access | Export the located records, excluding other people's data |
| Correction | Update the records and note the change in the audit log |
| Erasure | Delete personal fields; **`[decide whether aggregate counts may be preserved without identifiers]`** |
| Portability | Provide a machine-readable export |

### Step 5 — Respond
Respond within `[STATUTORY PERIOD — TO CONFIRM]`. Record the outcome.

## Engineering work required

1. A lookup that finds every record for one person within one brand
2. An export endpoint producing a machine-readable file
3. An erasure path that removes personal fields while keeping attribution counts intact
4. Audit entries proving the request was actioned
5. A way for a business to raise a request on behalf of its customer

**None of this exists yet.** It is listed so the gap is visible rather than assumed away.

## Records to keep

For each request: date received, type, requester, verification method, action taken, date completed,
and who performed it.
