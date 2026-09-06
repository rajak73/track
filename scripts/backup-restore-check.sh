#!/usr/bin/env bash
# Backup and restore rehearsal (production activation §28).
#
# A documented restore procedure that has never been run is a hypothesis. This runs it:
# dumps the source database, restores into a throwaway one, and compares row counts.
# It never writes to the source database.
set -euo pipefail

SOURCE_URL="${BACKUP_CHECK_SOURCE_URL:-${DATABASE_URL:-}}"
[ -n "$SOURCE_URL" ] || { echo "Set DATABASE_URL or BACKUP_CHECK_SOURCE_URL"; exit 1; }

BASE_URL="${SOURCE_URL%/*}"
RESTORE_DB="growthos_restore_check"
OUT_DIR="${BACKUP_DIR:-/tmp/growthos-backups}"
STAMP=$(date +%Y%m%d-%H%M%S)
DUMP="$OUT_DIR/growthos-$STAMP.dump"

mkdir -p "$OUT_DIR"
cleanup() { psql "$BASE_URL/postgres" -q -c "DROP DATABASE IF EXISTS $RESTORE_DB;" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

echo "== 1. backup =="
pg_dump --format=custom --no-owner --no-acl --file "$DUMP" "$SOURCE_URL"
SIZE=$(du -h "$DUMP" | cut -f1)
echo "   wrote $DUMP ($SIZE)"

echo "== 2. restore into a throwaway database =="
psql "$BASE_URL/postgres" -q -c "CREATE DATABASE $RESTORE_DB;"
pg_restore --no-owner --no-acl --dbname "$BASE_URL/$RESTORE_DB" "$DUMP" >/dev/null 2>&1 || true

echo "== 3. compare row counts =="
FAILED=0
for T in Organization Brand ContentItem MediaAsset Lead Conversion RevenueEvent ClickEvent TrackingLink ContentPerformanceRecord; do
  A=$(psql "$SOURCE_URL" -t -c "select count(*) from \"$T\";" | tr -d ' ')
  B=$(psql "$BASE_URL/$RESTORE_DB" -t -c "select count(*) from \"$T\";" | tr -d ' ')
  STATUS="ok"
  if [ "$A" != "$B" ]; then STATUS="MISMATCH"; FAILED=1; fi
  printf "   %-28s source=%-7s restored=%-7s %s\n" "$T" "$A" "$B" "$STATUS"
done

echo "== 4. spot-check attribution integrity =="
ORPHANS=$(psql "$BASE_URL/$RESTORE_DB" -t -c "
  select count(*) from \"Conversion\" c left join \"Lead\" l on l.id = c.\"leadId\" where c.\"leadId\" is not null and l.id is null;" | tr -d ' ')
echo "   conversions with a missing lead after restore: $ORPHANS"
[ "$ORPHANS" = "0" ] || FAILED=1

[ "$FAILED" = "0" ] || { echo "BACKUP_RESTORE_CHECK_FAILED"; exit 1; }
echo "BACKUP_RESTORE_CHECK_OK  (dump kept at $DUMP)"
