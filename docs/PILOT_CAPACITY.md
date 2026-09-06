# Capacity and scale limits

Honest limits for V1 at pilot scale. This is not an architecture for ten million users, and
pretending otherwise would waste the pilot.

## Sizing points

| Active brands | Verdict | What has to change |
|---|---|---|
| **20** | Comfortable | Nothing. One web instance, one worker, smallest managed database |
| **100** | Workable | Two web instances, worker concurrency 5–8, database with 2 vCPU, object storage lifecycle rules on |
| **500** | Needs work | Read replica for analytics, queue partitioning by job type, per-tenant rate limits, media CDN, trend snapshot archival |

## Throughput

**Renders.** A 30s Reel render is sharp frame composition plus one ffmpeg pass, measured at
roughly 10–20 seconds of CPU on a development machine. With `WORKER_CONCURRENCY=3` that is
~9–18 renders/minute in the best case, and renders are bursty (approvals cluster in the
evening). At 20 salons publishing 12 pieces/month — about 240 renders/month — the worker is idle
almost always. At 500 brands (6,000 renders/month) a single worker still fits on paper, but the
evening burst would queue; that is when a second worker earns its place.

**Premium video** is provider-bound, not CPU-bound: 30–120 seconds of waiting per clip. The job
holds a worker slot for that time, which is why video generation should get its own queue before
500 brands.

**Web.** Every page is server-rendered against Postgres. The heavy pages are analytics and the
pilot cockpit; both are now indexed on their join columns.

## Data growth

| Table | Per brand per month | 20 brands / year | 500 brands / year |
|---|---|---|---|
| `ContentItem` + versions | ~12 + ~19 | ~7k rows | ~190k rows |
| `MediaAsset` | ~60 (frames, previews, finals) | ~14k rows | ~360k rows |
| `ClickEvent` | 50–500 | up to 120k rows | up to 3M rows |
| `TrendSnapshot` | shared, ~4/trend/day | ~35k rows | ~35k rows (not per brand) |
| `Job` | ~80 | ~19k rows | ~480k rows |
| `ContentPerformanceRecord` | ~12 | ~3k rows | ~72k rows |

Postgres handles all of this comfortably. The one to watch is `ClickEvent`, which is the only
table with unbounded external write volume — a tracking link is public, so bots inflate it. The
rate limiter caps it per IP, and rows are small.

**Object storage** is the real growth: roughly 2 GB per brand per month before cleanup. The
media sweep reclaims previews and intermediates after 30 days, which removes most of it. At 500
brands that is ~1 TB/year retained, and lifecycle rules become mandatory rather than optional.

## Provider quotas to check before scaling

- **Anthropic**: tokens per minute at the account tier. 100 brands generating in an evening
  window is the first place a rate limit would bite; the router already backs off on 429.
- **fal.ai**: concurrent generation limit — the reason premium video wants its own queue.
- **YouTube Data API**: 10,000 units/day. Trend ingestion is shared across all brands, so this
  does not scale with brand count.
- **WhatsApp Cloud API**: per-number messaging tiers, only relevant once Cloud messaging is on.

## Known single points of failure at pilot size

1. **One worker.** If it dies, nothing renders or publishes. The `worker_not_processing` alert
   catches it; recovery is a restart.
2. **One database.** No read replica. A long analytics query competes with request traffic.
3. **No CDN.** Media is served from the bucket via signed URLs.
4. **One region.** Everything in one place, close to Indian users. An outage is an outage.

All four are acceptable for 10–20 salons with a founder on hand, and all four are on the list
before 100.

## What has actually been measured

Render timings and COGS come from real local runs. Everything else in this document is
arithmetic and reasoning about known component behaviour — **no load test has been run**, and
the numbers above should be treated as planning estimates, not benchmarks.
