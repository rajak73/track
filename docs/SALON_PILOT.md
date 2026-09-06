# Salon pilot readiness

Traceability from the GrowthOS BRD v1.0 to what is implemented, tested and still blocked.
Written for the pilot team: what a salon can actually do today, and what is honestly not real yet.

## 1. What changed for the pilot

The V1 foundation was broad and demo-capable. The pilot increment narrows it to one vertical
and makes three things trustworthy rather than merely present:

| Area | Before | Now |
|---|---|---|
| Reel economics | A "30s reel" could route to fully generative video | Hybrid composition planned segment-by-segment; premium footage metered in **seconds** and normally 3–7s per Reel (BR-011, RULE-01) |
| Plan limits | Generative video capped by a per-month **count** | Capped by **premium seconds** on every plan, enforced at render time (RULE-03) |
| Data honesty | Synthetic competitor/mock metrics looked like real data | Every external fact carries a `DataSourceClass` and is badged in the UI (BR-004, BR-028, RULE-05) |
| Trend evidence | Score only | Source, fetch time, snapshot count and an evidence-confidence band (BR-006) |
| Salon inputs | Generic Brand Brain | Service menu with real prices, booking WhatsApp, offers, asset inventory, claims (BR-003) |
| WhatsApp journey | Generic click redirect | Touch committed **before** redirect, wa.me prefilled with a quotable booking reference (BR-017) |
| Offline revenue | Manual revenue entry | Booking recorder tying an offline payment to the tracked click, with recorder identity and provenance (BR-019, BR-020) |
| Revenue wording | "Revenue" | Always names the attribution model; degrades to "indicative" on thin samples (BR-022, RULE-06) |
| Pricing | Placeholder tiers | BRD §11.1 hypothesis: Free / Starter ₹999 / Business ₹2,499 / Growth ₹5,999 / Agency ₹14,999 |

## 2. The 30-second Reel, concretely

`packages/shared/src/reel-architecture.ts` is the single source of truth. The default
blueprint follows BRD §9.2:

| Time | Segment | Preferred source | Premium eligible |
|---|---|---|---|
| 0–3s | Hook | Premium AI video → brand video → AI image | Yes |
| 3–7s | Problem/setup | Brand video → AI image → premium | Yes |
| 7–14s | Service/demo | Brand video → brand image → b-roll | No |
| 14–20s | Proof | Before/after → brand video | No |
| 20–25s | Benefits | B-roll → image → text card | No |
| 25–30s | CTA | Template → text card | No |

The router allocates premium seconds only while justification (confidence × commercial
relevance × objective fit) clears the threshold **and** budget remains. The CTA segment can
never consume premium footage. A fully generative Reel is an explicit exception that bills
every second against the same allowance.

**Worked example** — Business plan, 48s/month allowance, BRD §9.4 mix of 30 Reels:
6 AI-UGC hybrids (~5s each = 30s) + 6 hook+demo (~3s each = 18s) + 18 zero-premium formats
= 48 premium seconds producing ~900 seconds of finished content.

## 3. Provenance model

| Class | Where it comes from | Shown as | Claim-safe |
|---|---|---|---|
| `REAL` | YouTube Data API, verified payment webhook | green "Real" badge + fetch time | yes |
| `CURATED` | Human-verified trend entries, licensed data | blue "Curated" badge | yes |
| `USER_SUPPLIED` | Salon's own menu, manual bookings, testimonials | grey "You supplied" badge | no |
| `SYNTHETIC` | Generated competitor patterns | amber "Simulated" badge + banner | no |
| `MOCK` | Development providers with no credentials | amber "Demo data" badge | no |

`isClaimSafe()` gates whether a number may appear inside a customer-facing performance claim.
Competitor posts are `SYNTHETIC` until Graph API business-discovery credentials exist — the UI
says so rather than implying observed platform metrics.

## 4. Attribution chain for a salon

```
Reel published → tracking link /r/<code>
   → viewer taps CTA
   → resolveWhatsappClick(): ClickEvent + visitor cookie committed to Postgres
   → 302 to wa.me/<salon> with "…(Ref AB12CD)" prefilled
   → customer books over chat, pays by UPI/cash at the chair
   → staff opens Leads → Record booking, quotes the reference
   → Lead + Conversion (+ RevenueEvent when payment was collected)
   → attributed to the content item under first- or last-touch
   → ContentPerformanceRecord feeds the next ranking round
```

The touch is written **before** the redirect, so attribution survives a failed redirect.
Revenue is only recorded when staff confirm money was collected; a booking without payment
records the conversion but no rupees.

## 5. Requirement traceability (P0)

| BR | Requirement | Status | Evidence |
|---|---|---|---|
| BR-001 | Tenant isolation & central roles | Done | `tenancy.itest.ts` |
| BR-002 | Brand Brain | Done | `brand-brain.ts` |
| BR-003 | Salon inputs | Done | `salon.ts`, `salon-profile.ts`, `salon-pilot.itest.ts` |
| BR-004 | Data provenance | Done | `provenance.ts`, trend columns, `ProvenanceBadge` |
| BR-005 | Trend feed scoring | Done | `trends/scoring.ts` |
| BR-006 | Trend evidence & confidence | Done | evidence panel, `evidenceConfidence()` |
| BR-007 | Opportunity engine | Done | `opportunities.ts` |
| BR-008 | Approve/reject/edit + reasons | Done | Blitz |
| BR-009 | Cheap preview first | Done | two-stage generation |
| BR-010 | Creative router | Done | `creative-router.ts` |
| BR-011 | Hybrid 30s Reel | Done | `reel-architecture.ts`, Blitz composition panel |
| BR-012 | En/Hi/Hinglish localization | Done | `content/localization.ts` |
| BR-013 | Studio editing | Done | Studio |
| BR-014 | IG/YT publishing + export fallback | Partial | publishers implemented; **live credentials unavailable** |
| BR-015 | Idempotent publishing | Done | `pipeline.itest.ts` |
| BR-016 | Tracking identifier per publication | Done | `attribution.ts` |
| BR-017 | WhatsApp touch before redirect | Done | `whatsapp-attribution.ts`, E2E |
| BR-018 | Lead + touches | Done | `attribution.ts` |
| BR-019 | Booking/conversion incl. manual | Done | `recordSalonBooking` |
| BR-020 | Revenue events | Done | schema + provenance |
| BR-021 | First/last touch separately | Done | `analytics/attribution.ts` |
| BR-022 | ROI naming the model | Done | `claims.ts`, revenue page |
| BR-023 | Full lineage | Done | `ContentPerformanceRecord` |
| BR-024 | Learning from history | Done | `recommendation.ts` |
| BR-025 | Disclosed cohort priors | Done | `dataBasisNote()` |
| BR-026 | Cost per generation | Done | `Generation` rows |
| BR-027 | Credit ledger + limits | Done | `credits.ts` |
| BR-028 | Mock separation | Done | provenance badges + banners |

## 6. Known gaps and blockers

1. **No live platform credentials.** Instagram Graph, YouTube Data, WhatsApp Cloud, Razorpay,
   Sarvam and fal.ai adapters are written against the official APIs but have never executed a
   real call here. Publishing in the pilot must start with **export + manual upload**, which is
   supported and still attributes correctly through the tracking link.
2. **Competitor data is synthetic.** Labelled as such. Real competitor observation needs Graph
   API business discovery.
3. **Premium footage is mocked.** With no `FAL_KEY`, "premium" segments render deterministically.
   The budgeting, metering and enforcement are real; the pixels are not.
4. **Localization quality in mock mode** is dictionary-based. Cultural adaptation needs a live
   LLM key to be judged.
5. **DPDP and SGI compliance** (BRD §12.2–12.4) has product hooks — consent records, AI
   disclosure, provenance — but has **not** had a legal review. That is a gate before real
   customer data enters the system.
6. **Multi-touch attribution** remains a helper only, per BRD §10.3.

## 7. Pilot operating checklist

Before onboarding a real salon:

- [ ] Legal review of DPDP notices, consent and retention (blocker, external)
- [ ] Decide publishing mode: export-and-upload vs. apply for Instagram Content Publishing
- [ ] Set `WEBHOOK_SHARED_SECRET`, `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY` to real values
- [ ] Seed the salon's real service menu and booking WhatsApp number (Salon setup page)
- [ ] Upload at least 3 before/after sets so Reels avoid premium generation
- [ ] Agree the pilot success metric: bookings attributed per published Reel over 30 days
- [ ] Brief staff on quoting the booking reference when a customer books over WhatsApp
