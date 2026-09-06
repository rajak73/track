-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "lifecycle" TEXT NOT NULL DEFAULT 'READY',
ADD COLUMN     "purgedAt" TIMESTAMP(3);

-- Existing rows are all finished artefacts, so READY (the column default) is correct for them.
-- Intermediates written by a failed render were never recorded, so nothing needs reclassifying.
CREATE INDEX "MediaAsset_lifecycle_createdAt_idx" ON "MediaAsset"("lifecycle", "createdAt");
