# Deployment

What runs, what it needs, and how to bring up a staging environment. Nothing here has been
deployed yet — there is no host configured. This is the manifest that makes the first deploy a
mechanical exercise.

## Runtime components

| Component | Command | Port | Health | Scales |
|---|---|---|---|---|
| **web** | `pnpm start:web` (`node apps/web/.next/standalone/apps/web/server.js`) | 3000 | `/api/health/live`, `/api/health/ready` | Horizontally |
| **worker** | `pnpm start:worker` | `WORKER_HEALTH_PORT` (3001) | `/health/live`, `/health/ready` | 1 to start; concurrency via `WORKER_CONCURRENCY` |
| **postgres** | Managed PostgreSQL 16 with `pgvector`, `pgcrypto` | 5432 | Provider | Vertically |
| **redis** | Managed Redis 7 | 6379 | Provider | Single instance is fine at pilot size |
| **object storage** | S3 or Cloudflare R2 bucket, **private** | — | `/api/health/ready` storage check | Provider |

Build: `pnpm install --frozen-lockfile && pnpm build` (generates the Prisma client, then builds
Next in standalone mode). The included `Dockerfile` builds one image that runs either process;
the command decides which, so the worker can never drift from the web code.

`next build` leaves the standalone bundle without its static assets by design, so the web build
finishes by copying `.next/static` and `public/` into `.next/standalone/apps/web/`
(`apps/web/scripts/copy-standalone-assets.mjs`). Skip that step and the server still boots and
answers health checks while 404-ing every stylesheet and client chunk — an unstyled, inert app
that looks like a CDN problem. Any deployment that builds without running the full `pnpm build`
must perform the same copy.

Migrations are **not** run by the app at boot. Run `pnpm db:deploy` as an explicit release step,
before the new version starts.

`MediaAsset.url` is stored as an **absolute** URL, built from `APP_URL` at the moment the asset
is written. Changing the host — a port, a staging domain, the first production cut-over —
leaves every previously stored row pointing at the old origin, and that media 404s while the
files themselves are untouched on disk. Plan a rewrite of `MediaAsset.url` as part of any
origin change, or move to S3/R2 first so the canonical URL is the bucket's rather than the
app's. The storage `key` column is authoritative and unaffected.

## Environment variables

`APP_ENV` is authoritative and must be set explicitly in every deployment. `NODE_ENV=production`
alone is not enough: `next start` sets it on a laptop too, and the boot guard would then judge a
developer's machine to be production.

### Required to boot

| Variable | Notes |
|---|---|
| `APP_ENV` | `staging` or `production` |
| `DATABASE_URL` | `postgresql://…`; add `?connection_limit=5` per web instance |
| `AUTH_SECRET` | ≥ 32 chars, unique per environment |
| `APP_URL` | Public https URL; used in tracking links and exports |
| `TOKEN_ENCRYPTION_KEY` | 32 bytes base64. Required in staging/production — provider tokens are no longer encrypted with a derived key |
| `REDIS_URL` | Required in staging/production; inline jobs are refused there |

### Required before real customers

`WEBHOOK_SHARED_SECRET`, `STORAGE_DRIVER=s3` with `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
`S3_SECRET_ACCESS_KEY` (and `S3_ENDPOINT` for R2), plus `DEMO_MODE=false`.

### Optional providers

`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`, `FAL_KEY`, `SARVAM_API_KEY`, `YOUTUBE_API_KEY`,
`RAZORPAY_*`, `META_*`, `WHATSAPP_*`. Each missing key degrades exactly one capability, which
`/admin` reports; none of them stops a boot.

### Spend and safety

`MAX_DAILY_PROVIDER_COST_USD`, `MAX_MONTHLY_BRAND_PROVIDER_COST_USD`,
`MAX_MONTHLY_ORG_PROVIDER_COST_USD`, `MAX_PREMIUM_SECONDS_PER_RENDER`,
`MAX_PREMIUM_COST_PER_RENDER`. Defaults outside production are deliberately small ($5).

`ALLOW_MOCK_PROVIDERS=true` is the only way to run a production-like environment on mocked AI,
and it must be a deliberate choice — the UI then shows the degraded state.

## The boot guard

Both processes call `assertBootConfig()` before serving anything, and refuse to start on a
forbidden combination:

- demo mode in a production-like environment
- live payment keys outside production; any non-mock payment mode in tests
- local disk storage, or inline jobs, in staging or production
- mocked AI providers in production without `ALLOW_MOCK_PROVIDERS`
- `REAL_CUSTOMER_MODE` sharing a deployment with demo data
- a production-looking `DATABASE_URL` in a development environment

The failure names every blocker at once and never prints a secret.

## Staging

Staging must share nothing with production:

| Resource | Rule |
|---|---|
| Database | Separate instance. **Never** a copy of production customer data |
| Redis | Separate instance or at least a separate database index |
| Object storage | Separate bucket, or a `staging/` prefix on a separate key pair |
| OAuth | Separate callback URLs registered with Meta/Google |
| Secrets | Separately generated; no reuse |
| Payments | Razorpay **test** keys only; live keys are refused outside production |
| Data | Seeded demo data only, `DEMO_MODE=true`, `REAL_CUSTOMER_MODE=false` |

### Bring-up order

1. Provision Postgres, Redis and a private bucket.
2. Set the required variables above, with `APP_ENV=staging`.
3. `pnpm db:deploy` — then `pnpm db:seed` **only** on staging (the seed refuses production).
4. Deploy web, then worker.
5. `pnpm check:queue` — proves a job enqueued by web is consumed by the worker, fails visibly and
   replays idempotently. Inline execution proves none of that.
6. For every credential set, run `pnpm smoke:provider:<name>`. A provider is not activated because
   a key exists, only because its smoke run passed.
7. Smoke test: `/api/health/ready` returns ok; log in; open `/admin` and confirm provider
   health matches the keys you set; create a tracking link and click it; confirm the click was
   recorded.
8. Run `pnpm check:backup` against the staging database to rehearse recovery on the real provider.
   Note that this rehearses the **database** only — object-storage recovery is a separate
   procedure and has never been exercised.

## Probes

Point them at the right thing; the difference matters under a partial outage.

| Probe | Endpoint | Fails when |
|---|---|---|
| Restart / liveness (web) | `/api/health/live` | never, short of the process being gone. Dependency-free on purpose: a database outage must not make an orchestrator kill and restart healthy web processes |
| Traffic / readiness (web) | `/api/health/ready` | database, storage, or — when Redis is the driver — the queue is unreachable |
| Restart / liveness (worker) | `:3001/health/live` | process gone |
| Traffic / readiness (worker) | `:3001/health/ready` | database or Redis unreachable |

Readiness also returns a `degraded` list of providers that are unconfigured, mocked or blocked
externally. **It is informational and never fails the probe.** An export-first pilot runs
perfectly well with Instagram `BLOCKED_EXTERNAL`, and a deployment that reported itself dead over
that would be stopping traffic that was serving fine, and pointing an operator at something they
cannot fix.

## Failure behaviour worth knowing before it happens

| Dependency | What happens |
|---|---|
| Redis unreachable | Enqueue fails fast (10s ceiling) rather than hanging the request. The Job row survives and records why. The worker re-dispatches stranded jobs every 5 minutes, so a blip self-heals without an operator |
| Storage unreachable | Renders fail loudly rather than recording an asset that is not there |
| LLM unreachable | Generation fails, credits are not consumed for work that did not happen, the opportunity stays retryable |
| Premium video unreachable | The reel is built from the business's own photos, no premium seconds are charged, and the creative says so |
| Email unreachable | Password reset reports that nothing was sent, never "check your inbox" |

## Release checklist

1. `pnpm verify` (format, lint, typecheck, all tests, build) is green.
2. `scripts/migration-check.sh` passes if the release contains a migration.
3. Back up the database.
4. `pnpm db:deploy`.
5. Deploy web and worker from the same image.
6. Check `/api/health/ready`, then `/admin` for new alerts.
7. Watch the `worker_not_processing` and `generation_error_rate` alerts for the first hour.

## Rollback

The application is stateless; roll the image back. **Migrations are the constraint** — every
migration so far is additive or a rename, so an older image keeps working against a newer
schema in almost every case. If a migration is genuinely incompatible, restore per
`BACKUP_AND_RECOVERY.md` instead of guessing.

## Not yet done

- No host is configured, so nothing has been deployed and no deploy has been rehearsed.
- No CDN in front of object storage; media is served through signed URLs from the bucket.
- No blue/green or canary; a deploy is a restart.
- Log shipping is stdout-only. Any platform that ingests JSON lines will work as-is.
