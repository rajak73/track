-- Reach provenance on performance records (pilot UX §18).
--
-- A mock publisher invents views, likes and watch time. Those numbers reached the dashboard and
-- Analytics with nothing marking them, so the screen an owner opens to ask "did my Reel work?"
-- reported thousands of views that never happened. MOCK is the safe default: an existing row was
-- written before provenance was tracked, and every one of those came from the mock publisher.
ALTER TABLE "ContentPerformanceRecord"
  ADD COLUMN "sourceClass" "DataSourceClass" NOT NULL DEFAULT 'MOCK';

CREATE INDEX "ContentPerformanceRecord_brandId_sourceClass_idx"
  ON "ContentPerformanceRecord"("brandId", "sourceClass");
