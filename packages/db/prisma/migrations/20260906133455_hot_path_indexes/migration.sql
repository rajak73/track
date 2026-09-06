-- Foreign keys that sit on hot query paths (production activation §26).
-- Prisma does not index foreign keys on PostgreSQL, so these joins were sequential scans.
-- Purely additive: no column or index is dropped.
--
-- On a large production table prefer CREATE INDEX CONCURRENTLY, which cannot run inside the
-- transaction a Prisma migration uses. At pilot size (tens of thousands of rows) the plain
-- form takes milliseconds and the lock is not material.

-- CreateIndex
CREATE INDEX "AttributionTouch_trackingLinkId_idx" ON "AttributionTouch"("trackingLinkId");

-- CreateIndex
CREATE INDEX "AttributionTouch_publicationId_idx" ON "AttributionTouch"("publicationId");

-- CreateIndex
CREATE INDEX "ContentItem_opportunityId_idx" ON "ContentItem"("opportunityId");

-- CreateIndex
CREATE INDEX "ContentPerformanceRecord_contentItemId_idx" ON "ContentPerformanceRecord"("contentItemId");

-- CreateIndex
CREATE INDEX "Conversion_leadId_idx" ON "Conversion"("leadId");

-- CreateIndex
CREATE INDEX "Conversion_contentItemId_idx" ON "Conversion"("contentItemId");

-- CreateIndex
CREATE INDEX "Generation_contentItemId_idx" ON "Generation"("contentItemId");

-- CreateIndex
CREATE INDEX "Job_organizationId_status_idx" ON "Job"("organizationId", "status");

-- CreateIndex
CREATE INDEX "Lead_firstTouchContentId_idx" ON "Lead"("firstTouchContentId");

-- CreateIndex
CREATE INDEX "Lead_lastTouchContentId_idx" ON "Lead"("lastTouchContentId");

-- CreateIndex
CREATE INDEX "RevenueEvent_conversionId_idx" ON "RevenueEvent"("conversionId");
