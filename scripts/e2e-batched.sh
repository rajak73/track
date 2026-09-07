#!/usr/bin/env bash
# Runs the Playwright suite one spec file at a time, restarting the server between files.
#
# The single-process run keeps one standalone Next server alive for the whole suite. On a
# memory-constrained machine that server accumulates until the OS kills it, and every test after
# that point fails with ECONNREFUSED — which reads as a broken product and is not one. Restarting
# per file bounds the memory and makes a failure mean what it says.
#
# Slower than `pnpm test:e2e`. Use that when the machine has room; use this when it does not.
set -uo pipefail

cd "$(dirname "$0")/.."

FAILED=()
PASSED=0

for spec in e2e/tests/*.spec.ts; do
  name=$(basename "$spec" .spec.ts)
  echo ""
  echo "== $name =="
  node scripts/free-e2e-port.mjs >/dev/null 2>&1 || true
  if npx playwright test "$spec"; then
    PASSED=$((PASSED + 1))
  else
    FAILED+=("$name")
  fi
done

node scripts/free-e2e-port.mjs >/dev/null 2>&1 || true

echo ""
echo "== spec files: $PASSED passed, ${#FAILED[@]} failed =="
if [ ${#FAILED[@]} -gt 0 ]; then
  printf 'failed: %s\n' "${FAILED[@]}"
  exit 1
fi
