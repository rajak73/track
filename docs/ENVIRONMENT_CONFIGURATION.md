# Environment configuration

Every environment variable GrowthOS reads, what breaks without it, and which combinations are
refused. The authority is `packages/shared/src/config.ts`; this document explains it.

Nothing here — and nothing the code prints — ever contains a value. Config output says
`CONFIGURED` / `NOT_CONFIGURED` and names the key, never the secret.

---

## 1. Which environment am I in

`APP_ENV` is the answer, and it is explicit: `development` | `test` | `staging` | `production`.

`NODE_ENV` is a **fallback only** (`production` → production, `test` → test, otherwise
development). It is not authoritative because it carries build semantics as well as deployment
semantics — `next build` needs `NODE_ENV=production` in every environment, so a deployment that
used it alone could not tell staging from production.

One function answers this — `currentEnvironment()` — and `isProductionLike()` means staging **or**
production. Nothing else in the codebase compares `APP_ENV` itself. That rule exists because
breaking it caused a real defect: password reset used a raw `APP_ENV === "production"` check, so a
deployment that set only `NODE_ENV` read as production everywhere else while that one flow printed
a working reset link on screen to anyone who typed a known address.

**Always set `APP_ENV` explicitly in a deployment.** Do not rely on the fallback.

## 2. How variables are classified

`ConfigTier` in `config.ts`. The brief's vocabulary maps onto it exactly:

| Tier | Meaning | Brief's name |
|---|---|---|
| `REQUIRED_FOR_BOOT` | Process refuses to start without it | REQUIRED_ALWAYS |
| `REQUIRED_FOR_BOOT` + `productionOnly` | Required once `isProductionLike()` | REQUIRED_STAGING / REQUIRED_PRODUCTION |
| `REQUIRED_FOR_REAL_CUSTOMER_MODE` | Required only once `REAL_CUSTOMER_MODE=true` | — |
| `REQUIRED_FOR_LIVE_PUBLISHING` | Required only for platform API publishing | — |
| `OPTIONAL_PROVIDER` | Absence degrades one capability, truthfully | OPTIONAL_PROVIDER |
| `TEST_ONLY` | Only meaningful for the test suite or a demo deployment | TEST_ONLY |

Staging and production share a tier deliberately: staging exists to be production-shaped. A
variable required in one and not the other would make staging prove less than it claims to.

## 3. Required to boot

| Key | Where | Notes |
|---|---|---|
| `DATABASE_URL` | all | Must be a `postgres://` URL |
| `AUTH_SECRET` | all | ≥32 chars, not the example placeholder |
| `APP_URL` | all | Must be `https://` in staging and production. Tracking links and exports embed it |
| `TOKEN_ENCRYPTION_KEY` | staging, production | 32 bytes base64. Without it, stored provider tokens fall back to a key derived from `AUTH_SECRET`, which is refused outside development |
| `REDIS_URL` | staging, production | Job queue and distributed rate limits |

## 4. Providers are configured as sets, not as keys

Half a provider is worse than none: it passes a key-presence check, reads as configured on every
status board, and then does nothing at the moment it is needed. `PROVIDER_GROUPS` says which keys
travel together.

| Group | Set any of | Then you must also set | Otherwise |
|---|---|---|---|
| Object storage | `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | all three | `getStorage()` silently returns the local-disk driver — media does not survive a restart. **Blocks a production-like boot** |
| Transactional email | `RESEND_API_KEY`, `POSTMARK_API_KEY` | `EMAIL_FROM` | Every provider rejects a message with no sender, so password reset has no delivery |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | both, plus `RAZORPAY_WEBHOOK_SECRET` | Checkout cannot complete, or a payment webhook cannot be verified. **Blocks a production-like boot** |
| Meta publishing | `META_APP_ID`, `META_APP_SECRET` | both | The Instagram publisher cannot authenticate and falls back to the mock |
| WhatsApp **Cloud messaging** | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | both, plus `WHATSAPP_APP_SECRET` | Digests cannot be sent, or an inbound webhook cannot be verified |

> **WhatsApp click attribution uses none of these and works today.** A tracked link is our own
> redirect to `wa.me`, recorded before the customer ever reaches WhatsApp. Cloud messaging is a
> separate capability. Do not read one as the other.

Two more checks, because credentials that exist but are switched off are their own kind of lie:

- `STORAGE_DRIVER=s3` with an incomplete S3 set → blocker in staging/production.
- A complete S3 set with `STORAGE_DRIVER` unset → warning: object storage is not in use.

## 5. Optional providers

Absence never stops a boot. It degrades exactly one capability, and `getProviderHealth()` reports
that state to the operator and, in owner-facing words, on Connections.

| Key | Capability without it |
|---|---|
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | All copy is deterministic mock text |
| `FAL_KEY` | No premium video or AI images; reels are built from the business's own photos and no premium seconds are charged |
| `SARVAM_API_KEY` | No Indic TTS or translation |
| `YOUTUBE_API_KEY` | No live trend ingestion; curated trends still work |
| `RESEND_API_KEY` / `POSTMARK_API_KEY` + `EMAIL_FROM` | No password-reset delivery; an operator must reset by hand |
| `S3_*` | Local disk storage |
| `S3_PUBLIC_URL` | Private media is proxied through the app's `/media` route instead of a CDN |
| `RAZORPAY_*` | Mock checkout; manual revenue entry stays `USER_SUPPLIED` |
| `META_*` | Export-first publishing |
| `WHATSAPP_*` | Digests are mocked; click attribution unaffected |

## 6. Combinations that are refused

`validateConfig()` blocks a boot on any of these:

- `DEMO_MODE` on in staging or production — the demo login and seeded data would be reachable.
- `PAYMENT_MODE` resolving to `LIVE` outside production.
- Any non-`MOCK` payment mode under `APP_ENV=test`.
- Local disk storage in staging or production.
- Inline jobs in staging or production (`JOB_DRIVER` must be `bullmq` with `REDIS_URL`).
- Mocked AI providers in staging or production **unless** `ALLOW_MOCK_PROVIDERS=true`, which
  downgrades it to a loud warning. That escape hatch exists so an export-first pilot can run
  visibly degraded on purpose; it is not a way to hide the state.
- `REAL_CUSTOMER_MODE` and `DEMO_MODE` both on.
- A `DATABASE_URL` that looks like production while `APP_ENV` says otherwise.

## 7. Where to see it

- `pnpm run doctor` — runs the same validation the entrypoints boot against, plus disk, Postgres,
  Redis, ffmpeg and every provider's health. Run it before anything expensive.
- `/admin` provider health — the operator view.
- Connections — the same truth in the owner's words.

## 8. Secrets

`.gitignore` ignores `.env` and `.env.*`, with `.env.example` the single exception. Anything
named `.env.staging` or `.env.production` is therefore ignored by default; the narrower list it
replaced would have committed both.

Config output, logs and error responses never contain a value. `config.test.ts` asserts that
directly: it puts a known string in as a secret and fails if it appears anywhere in the report.
