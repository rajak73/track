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

### Required

| Variable | Why |
|---|---|
| `APP_ENV=staging` | Authoritative environment name. |
| `APP_URL` | Origin the app is served from. Media URLs derive from it at read time, so changing it needs no database rewrite. |
| `DATABASE_URL` | Staging Postgres. Never the development database. |
| `AUTH_SECRET` | 32+ bytes. Not the example value. |
| `TOKEN_ENCRYPTION_KEY` | Refuses to derive one outside development. |
| `WEBHOOK_SHARED_SECRET` | Boot warns while it is the example placeholder. |

### Optional, and honest when absent

| Variable | Absent behaviour |
|---|---|
| `REDIS_URL` | Jobs run inline. |
| `STORAGE_DRIVER=s3` + `S3_*` | Local disk; Connections shows storage as **Needs attention**. |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Deterministic mock copy, labelled Demo mode. |
| `FAL_KEY` | Reels render from the business's own photos; premium seconds are not charged. |
| `RESEND_API_KEY` / `SMTP_URL` | **Password reset links cannot be delivered.** In staging the link is shown on screen; in production nothing is sent and the user is told. |
| `RAZORPAY_*` | Mock checkout. |
| `META_APP_ID` etc. | Instagram publishing stays **Waiting on approval**; export-first is the live path. |

Every one of these is reported by `pnpm doctor` and on the Connections page. A missing credential
degrades a capability and says so; nothing silently pretends to work.

## Health

- `GET /api/health` — database, job driver, AI mode
- `GET /api/health/live` — process liveness
- `GET /api/health/ready` — critical dependencies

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
8. Confirm `pnpm doctor` reports the provider states you expect.

## What staging deliberately does not do

- It does not enable real customer mode. That needs counsel-approved artefacts and a human
  decision; no operator can self-approve.
- It does not use production credentials.
- It does not receive real customer personal data.
