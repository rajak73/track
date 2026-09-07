-- Media URL portability (production activation §2A).
--
-- "MediaAsset"."url" held an absolute URL built from APP_URL when the row was written, so changing
-- origin (localhost -> staging -> production) orphaned every existing row while the bytes stayed
-- perfectly intact. The URL is now derived at read time from "storageKey".
--
-- Dropping the column is safe: it was fully derived from "storageKey", which is NOT NULL and is
-- retained. No independent information is lost. The guard below refuses to run if that assumption
-- is ever false, rather than dropping data on an assumption.
DO $$
DECLARE
  orphan_count integer;
BEGIN
  SELECT count(*) INTO orphan_count
  FROM "MediaAsset"
  WHERE "storageKey" IS NULL OR btrim("storageKey") = '';

  IF orphan_count > 0 THEN
    RAISE EXCEPTION
      'Refusing to drop "MediaAsset"."url": % row(s) have no storageKey to derive a URL from.', orphan_count;
  END IF;
END $$;

ALTER TABLE "MediaAsset" DROP COLUMN "url";
