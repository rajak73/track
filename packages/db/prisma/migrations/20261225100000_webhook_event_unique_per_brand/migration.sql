-- DropIndex
DROP INDEX "WebhookEvent_source_externalId_key";

-- CreateIndex
CREATE UNIQUE INDEX "WebhookEvent_brandId_source_externalId_key" ON "WebhookEvent"("brandId", "source", "externalId");
