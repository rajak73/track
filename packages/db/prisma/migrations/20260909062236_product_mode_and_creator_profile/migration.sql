-- CreateEnum
CREATE TYPE "ProductMode" AS ENUM ('BUSINESS', 'CREATOR');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PlanKey" ADD VALUE 'CREATOR_FREE';
ALTER TYPE "PlanKey" ADD VALUE 'CREATOR';
ALTER TYPE "PlanKey" ADD VALUE 'CREATOR_PRO';

-- AlterTable
ALTER TABLE "Brand" ADD COLUMN     "mode" "ProductMode" NOT NULL DEFAULT 'BUSINESS';

-- AlterTable
ALTER TABLE "ContentOpportunity" ADD COLUMN     "contentPillarId" TEXT,
ADD COLUMN     "destination" TEXT;

-- AlterTable
ALTER TABLE "ContentPerformanceRecord" ADD COLUMN     "contentPillar" TEXT,
ADD COLUMN     "followersGained" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "subscribersGained" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "OnboardingDraft" ADD COLUMN     "mode" "ProductMode" NOT NULL DEFAULT 'BUSINESS';

-- CreateTable
CREATE TABLE "CreatorProfile" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL DEFAULT '',
    "handle" TEXT NOT NULL DEFAULT '',
    "niche" TEXT NOT NULL DEFAULT 'OTHER',
    "subNiche" TEXT NOT NULL DEFAULT '',
    "primaryPlatform" TEXT NOT NULL DEFAULT 'INSTAGRAM',
    "secondaryPlatforms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "audienceDescription" TEXT NOT NULL DEFAULT '',
    "goals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "postingFrequency" TEXT NOT NULL DEFAULT 'TWICE_A_WEEK',
    "preferredCta" TEXT NOT NULL DEFAULT 'FOLLOW',
    "existingHandles" JSONB NOT NULL DEFAULT '{}',
    "contentStyle" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreatorProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentPillar" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT 'CUSTOM',
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentPillar_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CreatorProfile_brandId_key" ON "CreatorProfile"("brandId");

-- CreateIndex
CREATE INDEX "ContentPillar_brandId_active_idx" ON "ContentPillar"("brandId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ContentPillar_brandId_name_key" ON "ContentPillar"("brandId", "name");

-- AddForeignKey
ALTER TABLE "CreatorProfile" ADD CONSTRAINT "CreatorProfile_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentPillar" ADD CONSTRAINT "ContentPillar_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
