# Staging setup

Everything needed to stand GrowthOS up outside a laptop. No hosting account exists yet, so this is
the manifest that makes the first deploy mechanical rather than exploratory.

**Staging must never hold real customer personal data.** The real-customer gate is enforced
server-side (see below) and is off by default; leave it off in staging.

## Components

| Component | Command | Notes |
|---|---|---|
| web | `node apps/web/.next/standalone/apps/web/server.js` | The standalone artefact. `next start` is unsupported with `output: "standalone"`. |
| worker | `pnpm start:worker` | Needed only when `JOB_DRIVER=bullmq`. |
| postgres | Managed PostgreSQL 16 (`pgvector`, `pgcrypto`) | Separate database from development. |
| redis | Managed Redis 7 | Optional; without it jobs run inline. |
| object storage | S3 or Cloudflare R2, **private** | Optional; local disk works but does not survive a restart. |

## Build

```bash
pnpm install --frozen-lockfile
pnpm build          # prisma generate → next build → copy-standalone-assets.mjs
pnpm db:deploy      # explicit release step; the app never migrates at boot
```

The copy step is not optional. Next's standalone output omits `.next/static` and `public/`, and
the ffmpeg binary ships only because `outputFileTracingIncludes` names it. Skip either and the
server boots, answers health checks, and serves an unstyled app that cannot render video.

## Environment

`APP_ENV=staging` must be set explicitly. `NODE_ENV=production` is not enough — `next build` sets
that on a laptop too, and the boot guard would then judge a developer's machine to be production.

### Required — the boot refuses to start without these

Staging is production-like, so `validateConfig()` holds it to production rules. These are not
recommendations; the process exits.

| Variable | Why |
|---|---|
| `APP_ENV=staging` | Authoritative environment name. |
| `APP_URL` | Must be `https://`. Media URLs derive from it at read time, so changing it needs no database rewrite. |
| `DATABASE_URL` | Staging Postgres. Never the development database, and never production's. |
| `AUTH_SECRET` | 32+ bytes. Not the example value. |
| `TOKEN_ENCRYPTION_KEY` | 32 bytes base64. Refuses to derive one outside development. |
| `DEMO_MODE=false` | Demo login and seeded data must not be reachable. |
| `JOB_DRIVER=bullmq` + `REDIS_URL` | Inline jobs in the web process are refused. |
| `STORAGE_DRIVER=s3` + `S3_BUCKET` + `S3_ACCESS_KEY_ID` + `S3_SECRET_ACCESS_KEY` | Local disk is refused: media would not survive a restart. All four or none — a partial set silently falls back to local disk, and that is refused too. |
| `WEBHOOK_SHARED_SECRET` | Warns while it is the example placeholder; required once real-customer mode is on. |

### AI providers: real, or visibly degraded on purpose

Mocked AI providers in a production-like environment are **refused by default**. Either set real
keys, or set `ALLOW_MOCK_PROVIDERS=true`, which downgrades it to a loud warning so an export-first
staging run can proceed with deterministic copy. That flag is an admission, not a workaround —
the UI still reports every provider as MOCK.

### Optional, and honest when absent

| Variable | Absent behaviour |
|---|---|
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Deterministic mock copy. Needs `ALLOW_MOCK_PROVIDERS=true` to boot here. |
| `FAL_KEY` | Reels render from the business's own photos; premium seconds are not charged. |
| `EMAIL_FROM` + `RESEND_API_KEY` or `POSTMARK_API_KEY` | **Password reset cannot be delivered** and says so rather than claiming an email was sent. Both halves or neither; SMTP is not supported. |
| `RAZORPAY_*` | Mock checkout. All three keys or none. |
| `META_APP_ID` etc. | Instagram publishing stays **Waiting on approval**; export-first is the live path. |
| `WORKER_HEALTH_PORT` | Worker probes default to 3001. |
| `QUEUE_SWEEP_INTERVAL_MS` | Stranded jobs are re-dispatched every 5 minutes. |

Every one of these is reported by `pnpm run doctor` and on the Connections page. A missing credential
degrades a capability and says so; nothing silently pretends to work.

## Health

**Web**

- `GET /api/health` — database, job driver, AI mode
- `GET /api/health/live` — process liveness, dependency-free. Point the orchestrator's restart
  probe here: a database outage must not cause healthy web processes to be killed and restarted.
- `GET /api/health/ready` — database, storage, and the queue when Redis is the driver. Point the
  load balancer here.

**Worker** (on `WORKER_HEALTH_PORT`, default 3001)

- `GET /health/live`
- `GET /health/ready` — database and Redis

Readiness carries a `degraded` list of providers that are unconfigured, mocked or externally
blocked. It is informational and never fails the probe: an export-first pilot runs perfectly well
with Instagram `BLOCKED_EXTERNAL`, and a deployment that called itself dead over that would be
stopping traffic that was serving fine.

Public health output carries no secrets.

## Smoke test

```bash
BASE=https://staging.growthos.in pnpm smoke:staging
```

Checks the homepage, login page, health endpoints, database reachability, a tracking redirect and
the critical API surface. Read-only: it writes nothing.

## First deploy checklist

1. Provision Postgres and Redis; record the URLs as secrets.
2. Set the required environment above, with `APP_ENV=staging`.
3. `pnpm install --frozen-lockfile && pnpm build`
4. `pnpm db:deploy`
5. Optionally `pnpm db:seed` for a demo workspace — **never** against a database that will hold
   real customer data.
6. Start web (and worker if `JOB_DRIVER=bullmq`).
7. `pnpm smoke:staging`
8. `pnpm check:queue` — proves a job enqueued by the web side is consumed by the worker, fails
   visibly, replays idempotently and stays visible to the operator. Inline execution proves none
   of that.
9. Confirm `pnpm run doctor` reports the provider states you expect, and that its config section is
   clean.
10. For each credential you set, run its smoke target (`pnpm smoke:provider:<name>`). A provider
    is not activated because a key exists — only because the smoke run passed.

## What staging deliberately does not do

- It does not enable real customer mode. That needs counsel-approved artefacts and a human
  decision; no operator can self-approve.
- It does not use production credentials.
- It does not receive real customer personal data.
