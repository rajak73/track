#!/usr/bin/env bash
# Production-like verification: the half of the gate that needs a running application.
#
# `pnpm verify` covers everything that can be checked without booting the stack. This script
# covers the rest, in the order a failure is cheapest to diagnose:
#   1. environment preflight (disk, Postgres, Redis, ffmpeg)
#   2. a production build exists
#   3. the full Playwright suite against `next start` (Playwright boots and stops the server)
#   4. the realistic pilot classifier, which reports what is genuinely live vs standing in
#   5. proof that the run cleaned up its own scratch directories
#
# Jobs run inline during E2E (JOB_DRIVER=inline in playwright.config.ts), so a separate worker
# process is not required; Postgres is.
set -euo pipefail

cd "$(dirname "$0")/.."

echo "== 1. environment preflight =="
pnpm run doctor # plain `pnpm doctor` is pnpm's own command

echo
echo "== 2. production build =="
# Playwright boots the STANDALONE server, so gate on that bundle — not on .next/BUILD_ID, which
# exists for a `next start` build too. The static tree must be there as well: without it the
# server boots, answers health checks, and 404s every chunk, which reads as twenty broken tests.
STANDALONE=apps/web/.next/standalone/apps/web/server.js
STATIC=apps/web/.next/standalone/apps/web/.next/static
if [ ! -f "$STANDALONE" ] || [ ! -d "$STATIC" ]; then
  echo "no complete standalone bundle — building"
  pnpm build
else
  echo "using existing standalone bundle (BUILD_ID $(cat apps/web/.next/BUILD_ID))"
fi

echo
echo "== 3. playwright end-to-end =="
# Playwright reuses a server already listening on the E2E port. That is a trap here: a server
# left over from an earlier build serves HTML referencing chunk hashes that the rebuild just
# replaced, and every page dies with "Loading chunk N failed". Retire it so Playwright always
# starts one against the build we just verified.
E2E_PORT="${E2E_PORT:-3100}"
if STALE_PIDS=$(lsof -ti:"$E2E_PORT" 2>/dev/null) && [ -n "$STALE_PIDS" ]; then
  echo "retiring server(s) on port $E2E_PORT: $STALE_PIDS"
  # shellcheck disable=SC2086
  kill $STALE_PIDS 2>/dev/null || true
  for _ in $(seq 1 30); do
    lsof -ti:"$E2E_PORT" >/dev/null 2>&1 || break
    sleep 1
  done
fi
pnpm test:e2e

echo
echo "== 4. realistic pilot classification =="
pnpm e2e:realistic

echo
echo "== 5. scratch directory cleanup =="
# The crawl audit's screenshot directory is deliberate output, so it does not count as a leak.
LEAKED=$(find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'growthos-*' -type d 2>/dev/null \
  | grep -v 'growthos-e2e-audit-latest$' || true)
if [ -n "$LEAKED" ]; then
  echo "warning: GrowthOS scratch directories remain — run pnpm clean:temp"
  echo "$LEAKED"
else
  echo "no scratch directories left behind"
fi

echo
echo "== verify:full complete =="
