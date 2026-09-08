# Backup and recovery

A restore procedure nobody has run is a hypothesis. This one has been run — see **Rehearsal**
at the bottom for the actual output.

## What has to survive

| Data | Where | Recreatable? |
|---|---|---|
| Postgres: tenants, brands, content, leads, conversions, revenue, attribution, credits | Managed Postgres | **No.** This is the product's memory and the proprietary dataset |
| Object storage: uploads, renders, exports | S3 / Cloudflare R2 | Uploads **no** (the customer's own photos). Renders yes, at credit and provider cost |
| Redis: queue state | Managed Redis | Yes. Jobs are persisted as `Job` rows and re-enqueued |
| Secrets | Deployment platform | No, but they are re-issuable from each provider |

The asymmetry matters: losing Postgres loses the business. Losing Redis costs a re-queue.

## Backup strategy

**Postgres.** Use the managed provider's automated daily backup plus point-in-time recovery
where the plan offers it. On top of that, `scripts/backup-restore-check.sh` performs a logical
`pg_dump` in custom format, which is what makes a restore into a *different* provider possible.

| Setting | Pilot value | Why |
|---|---|---|
| Automated snapshot | Daily | Provider-managed, no operator action |
| PITR window | 7 days | Enough to catch a bad migration discovered a few days later |
| Logical dump | Weekly, retained 4 weeks | Portability; a snapshot is useless if you leave the provider |
| Encryption | Provider-managed at rest | Dumps contain customer personal data — never leave one on a laptop |

**Object storage.** Enable bucket versioning and a lifecycle rule so an accidental delete is
recoverable. GrowthOS itself only ever deletes render intermediates (see
`MEDIA_RETENTION_RULES`); customer uploads are never auto-deleted.

**Secrets.** Not backed up. Rotate rather than restore.

## Objectives (pilot hypothesis, not an SLA)

| Objective | Target | Basis |
|---|---|---|
| RPO — data we accept losing | ≤ 24 h, ideally ≤ 5 min with PITR | Daily snapshot is the floor; PITR closes it |
| RTO — time to restore service | ≤ 4 h | One operator, one managed database, a documented procedure |

For 10–20 salons these are honest and achievable. They are **not** a customer commitment, and
no availability promise appears in the pilot agreement.

## Restore procedure

1. **Stop writes.** Scale the web and worker services to zero, or put the app in maintenance.
   A restore into a database that is still being written to produces a mess.
2. **Restore the database.**
   - Managed snapshot: restore to a *new* instance, never in place, so the damaged database is
     still available for forensics.
   - Logical dump: `createdb growthos_restored && pg_restore --no-owner --no-acl -d <url> <dump>`
3. **Verify before switching.** Run `scripts/backup-restore-check.sh` against the restored
   database, then confirm: brand count, the last week of conversions, and that no conversion
   points at a missing lead.
4. **Point the app at it.** Update `DATABASE_URL`, redeploy web and worker.
5. **Reconcile media.** If object storage was also affected, restore the bucket version;
   `MediaAsset` rows whose bytes are gone show as broken and can be re-rendered.
6. **Re-enqueue.** `Job` rows in QUEUED or PROCESSING can be re-run; the handlers are
   idempotent and publishing is guarded against duplicates (RULE-09).
7. **Write down what happened** in `docs/OPEN_DECISIONS.md` if the cause needs a decision.

## Who does it

For the pilot: the founder. There is no on-call rotation and the runbook assumes one person
with database access and deployment credentials. That is a real constraint, and it is why the
RTO is measured in hours rather than minutes.

## Rehearsal

`scripts/backup-restore-check.sh` dumps the source database, restores it into a throwaway one,
compares row counts table by table, and checks referential integrity. It never writes to the
source.

Run it as `pnpm check:backup` (it needs `DATABASE_URL` in the environment).

Last run against the development database (8 September 2026):

```
== 1. backup ==      wrote growthos-20260908-123001.dump (356K)
== 2. restore into a throwaway database ==
== 3. compare row counts ==
   Organization      source=73   restored=73   ok
   Brand             source=34   restored=34   ok
   ContentItem       source=28   restored=28   ok
   MediaAsset        source=505  restored=505  ok
   Lead              source=70   restored=70   ok
   Conversion        source=51   restored=51   ok
   RevenueEvent      source=49   restored=49   ok
   ClickEvent        source=162  restored=162  ok
   TrackingLink      source=54   restored=54   ok
   ContentPerformanceRecord source=28 restored=28 ok
== 4. spot-check attribution integrity ==
   conversions with a missing lead after restore: 0
BACKUP_RESTORE_CHECK_OK
```

**What this proves:** the dump/restore path works and preserves attribution integrity — a
restored database still knows which content earned which rupee.

**What it does not prove, and must not be read as proving:**

- That a *managed provider snapshot* restores correctly. Only rehearsable once a staging database
  exists on the real provider.
- **Anything at all about object storage.** No object storage is configured, so bucket versioning,
  lifecycle rules and media recovery have never been exercised. A database restored today would
  reference `MediaAsset` rows whose bytes live on a developer's local disk. Treat media recovery
  as untested until a bucket exists and this section says otherwise.

Do not describe GrowthOS as having disaster recovery. It has a rehearsed database restore.

## Migration safety

`scripts/migration-check.sh` proves the two paths that matter, on throwaway databases:

1. an empty database reaches the current schema (49 tables);
2. a database with existing rows upgrades without losing any, and backfills correctly
   (verified: a pre-vertical brand comes out with `vertical=SALON`).

Production migrations never seed, never reset, and never drop a column that holds data — the
vertical migration renamed `Conversion.serviceName` rather than dropping it. `assertSeedAllowed`
and `assertDestructiveAllowed` refuse to run destructive commands outside development.
