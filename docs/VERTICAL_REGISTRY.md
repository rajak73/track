# Vertical registry reference

One authoritative source: `packages/shared/src/verticals/`.

```ts
import { verticalRegistry } from "@growthos/shared";

const v = verticalRegistry.get("RESTAURANT");
v.offeringLabel.plural;                              // "Menu"
v.conversionLabel.plural;                            // "Orders"
verticalRegistry.defaultCta("RESTAURANT");           // "ORDER_NOW"
verticalRegistry.conversionLabel("RESTAURANT", "ORDER"); // "Order"
verticalRegistry.availablePatterns("RESTAURANT", ["FOOD_IMAGE"]);
```

## API

| Method | Returns |
|---|---|
| `get(key)` | The definition. Unknown or null keys fall back to `OTHER` — never throws |
| `all()` | Every definition |
| `selectable()` | Ordered for onboarding, most ready first, `OTHER` last |
| `fromIndustry(industry)` | Maps a legacy `Brand.industry` onto a vertical |
| `defaultConversionType(key)` | First conversion type |
| `defaultCta(key)` | First CTA |
| `conversionLabel(key, type)` | Vertical label, falling back to title case |
| `keyAssets(key)` | Asset types that most improve creative quality |
| `availablePatterns(key, assets)` | Patterns whose required assets the brand actually has |

## Registered verticals

| Key | Label | Status | Offering | Conversion | Default CTA |
|---|---|---|---|---|---|
| `SALON` | Salon & beauty | **Pilot ready** | Services | Bookings | `WHATSAPP` |
| `RESTAURANT` | Restaurant & cafe | Beta | Menu | Orders | `ORDER_NOW` |
| `D2C` | D2C & ecommerce | Architecture ready | Products | Purchases | `BUY_NOW` |
| `SAAS` | SaaS & startups | Architecture ready | Plans | Signups | `START_TRIAL` |
| `FITNESS` | Fitness & wellness | Coming soon | Programmes | Memberships | `START_TRIAL` |
| `LOCAL_SERVICE` | Local services | Coming soon | Services | Enquiries | `WHATSAPP` |
| `OTHER` | Other business | Coming soon | Offerings | Conversions | `LEARN_MORE` |

**Status is shown to customers in onboarding.** Only `SALON` is pilot ready; the others are
honestly labelled so nobody is told a vertical is production-ready when only its architecture is
proven.

## Shared vocabularies

A vertical selects from these; it may not invent new values, so analytics stay comparable.

- **Conversion types** — `BOOKING, APPOINTMENT, RESERVATION, PURCHASE, ORDER, SIGNUP, TRIAL, DEMO_REQUEST, MEMBERSHIP, SUBSCRIPTION, ENQUIRY, STORE_VISIT, OFFER_REDEMPTION, CUSTOM`
- **CTAs** — `BOOK_NOW, WHATSAPP, BUY_NOW, ORDER_NOW, RESERVE_TABLE, START_TRIAL, SIGN_UP, REQUEST_DEMO, CALL_NOW, VISIT_STORE, LEARN_MORE, CUSTOM`
- **Attribution destinations** — `WHATSAPP, WEBSITE, STORE, LEAD_FORM, RESERVATION, CALL, CUSTOM`
- **Asset types** — `PRODUCT_IMAGE, SERVICE_IMAGE, BEFORE_AFTER, TRANSFORMATION, PROCESS_VIDEO, UGC, TESTIMONIAL, SCREEN_RECORDING, LOCATION, INTERIOR, MENU, FOOD_IMAGE, TEAM, LOGO, BRAND_ASSET, OTHER`
- **Objectives** — the platform-wide `CONTENT_OBJECTIVES` list

`registry.test.ts` asserts every pack's values come from these vocabularies.

## Claim policy

Platform rules always apply: fabricated ratings, customer counts, superlatives, guarantees,
awards, medical claims and unsupported virality. A vertical **adds** restrictions:

| Vertical | Extra restriction |
|---|---|
| `SALON` | Treatment outcome guarantees |
| `RESTAURANT` | Food health/purity claims; comparative hygiene claims |
| `D2C` | Efficacy and regulatory-approval claims |
| `SAAS` | Security and compliance certifications |
| `FITNESS` | Health outcome guarantees |

Rules are declarative data (`pattern`, `flags`, `kind`, `why`), so regulatory logic never lives
in one vertical's code.
