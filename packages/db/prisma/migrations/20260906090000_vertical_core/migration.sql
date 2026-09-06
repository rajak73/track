-- Vertical core: GrowthOS becomes vertical-agnostic; SALON becomes the first vertical pack.
-- Every change here preserves existing salon pilot data.

-- AlterTable
ALTER TABLE "Brand" ADD COLUMN     "vertical" TEXT NOT NULL DEFAULT 'OTHER';

-- AlterTable
ALTER TABLE "ContentItem" ADD COLUMN     "ctaType" TEXT,
ADD COLUMN     "offeringId" TEXT;

-- AlterTable
ALTER TABLE "ContentOpportunity" ADD COLUMN     "ctaType" TEXT,
ADD COLUMN     "offeringId" TEXT;

-- AlterTable
ALTER TABLE "ContentPerformanceRecord" ADD COLUMN     "audience" TEXT,
ADD COLUMN     "conversionType" TEXT,
ADD COLUMN     "ctaType" TEXT,
ADD COLUMN     "offeringCategory" TEXT,
ADD COLUMN     "offeringName" TEXT,
ADD COLUMN     "vertical" TEXT NOT NULL DEFAULT 'OTHER';

-- AlterTable
-- Data-preserving rename: existing salon bookings keep their service name and date.
ALTER TABLE "Conversion" RENAME COLUMN "serviceName" TO "offeringName";
ALTER TABLE "Conversion" RENAME COLUMN "bookingDate" TO "scheduledFor";
ALTER TABLE "Conversion" ADD COLUMN "offeringId" TEXT;

-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "assetType" TEXT;

-- CreateTable
CREATE TABLE "Offering" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "priceMin" DECIMAL(12,2),
    "priceMax" DECIMAL(12,2),
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "durationMin" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "popular" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Offering_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Offering_brandId_active_idx" ON "Offering"("brandId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Offering_brandId_name_key" ON "Offering"("brandId", "name");

-- CreateIndex
CREATE INDEX "ContentPerformanceRecord_vertical_city_language_idx" ON "ContentPerformanceRecord"("vertical", "city", "language");

-- AddForeignKey
ALTER TABLE "Offering" ADD CONSTRAINT "Offering_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: classify existing brands into verticals from their legacy industry.
UPDATE "Brand" SET "vertical" = CASE
  WHEN lower("industry") IN ('salon','beauty')            THEN 'SALON'
  WHEN lower("industry") IN ('restaurant','cafe','food')  THEN 'RESTAURANT'
  WHEN lower("industry") IN ('fitness','wellness','healthcare') THEN 'FITNESS'
  WHEN lower("industry") IN ('d2c','fashion','ecommerce') THEN 'D2C'
  WHEN lower("industry") IN ('saas','agency')             THEN 'SAAS'
  WHEN lower("industry") IN ('education','realestate')    THEN 'LOCAL_SERVICE'
  ELSE 'OTHER'
END;

-- Backfill the vertical dimension of the performance dataset from each record's brand.
UPDATE "ContentPerformanceRecord" r SET "vertical" = b."vertical"
FROM "Brand" b WHERE b.id = r."brandId";

-- Promote each brand's existing salon service menu (BrandBrain.services JSON) into
-- first-class Offering rows. Nothing is deleted; the JSON stays until the code stops reading it.
INSERT INTO "Offering" ("id", "brandId", "name", "description", "category", "priceMin", "priceMax", "durationMin", "active", "priority", "popular", "metadata", "createdAt", "updatedAt")
SELECT
  'ofr_' || substr(md5(bb."brandId" || COALESCE(s->>'name','')), 1, 20),
  bb."brandId",
  s->>'name',
  COALESCE(s->>'description', ''),
  COALESCE(s->>'category', 'OTHER'),
  NULLIF(s->>'priceMin','')::decimal,
  NULLIF(s->>'priceMax','')::decimal,
  NULLIF(s->>'durationMin','')::int,
  true,
  CASE WHEN (s->>'popular')::boolean THEN 10 ELSE 0 END,
  COALESCE((s->>'popular')::boolean, false),
  '{}'::jsonb,
  now(),
  now()
FROM "BrandBrain" bb, jsonb_array_elements(bb."services"::jsonb) s
WHERE jsonb_typeof(bb."services"::jsonb) = 'array' AND COALESCE(s->>'name','') <> ''
ON CONFLICT ("brandId", "name") DO NOTHING;

-- Give existing media assets a semantic type inferred from their tags and labels.
UPDATE "MediaAsset" SET "assetType" = CASE
  WHEN "kind" = 'LOGO'                                                    THEN 'LOGO'
  WHEN 'before-after' = ANY("tags") OR lower(COALESCE("label",'')) LIKE '%before%' THEN 'BEFORE_AFTER'
  WHEN "kind" = 'VIDEO'                                                   THEN 'PROCESS_VIDEO'
  WHEN 'product' = ANY("tags")                                            THEN 'PRODUCT_IMAGE'
  WHEN "kind" = 'IMAGE'                                                   THEN 'SERVICE_IMAGE'
  ELSE 'OTHER'
END
WHERE "assetType" IS NULL;
