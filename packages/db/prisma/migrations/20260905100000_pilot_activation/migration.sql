-- CreateEnum
CREATE TYPE "SupportIntensity" AS ENUM ('NO_MANUAL_HELP', 'LIGHT_EDIT', 'OPERATOR_EDIT', 'OPERATOR_CREATED', 'TECHNICAL_INTERVENTION');

-- CreateEnum
CREATE TYPE "CreativeVerdict" AS ENUM ('USE_AS_IS', 'MINOR_EDIT', 'MAJOR_EDIT', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('UPI', 'CARD', 'CASH', 'RAZORPAY', 'OTHER');

-- CreateEnum
CREATE TYPE "PilotStatus" AS ENUM ('PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OnboardingState" AS ENUM ('NOT_READY', 'PARTIAL', 'READY_TO_PUBLISH', 'PILOT_ACTIVE');

-- AlterEnum
ALTER TYPE "PublicationStatus" ADD VALUE 'EXPORTED';

-- AlterTable
ALTER TABLE "ClickEvent" ADD COLUMN     "reference" TEXT;

-- AlterTable
ALTER TABLE "ContentItem" ADD COLUMN     "cogsBreakdown" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "supportIntensity" "SupportIntensity" NOT NULL DEFAULT 'NO_MANUAL_HELP',
ADD COLUMN     "supportNote" TEXT,
ADD COLUMN     "verdict" "CreativeVerdict",
ADD COLUMN     "verdictAt" TIMESTAMP(3),
ADD COLUMN     "verdictById" TEXT,
ADD COLUMN     "verdictNote" TEXT,
ADD COLUMN     "verdictReasons" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Conversion" ADD COLUMN     "bookingDate" TIMESTAMP(3),
ADD COLUMN     "reference" TEXT,
ADD COLUMN     "serviceName" TEXT;

-- AlterTable
ALTER TABLE "Generation" ADD COLUMN     "actualDurationSec" DOUBLE PRECISION,
ADD COLUMN     "estimatedCostUsd" DOUBLE PRECISION,
ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "requestedDurationSec" DOUBLE PRECISION,
ADD COLUMN     "resultUrl" TEXT;

-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "aiEditAllowed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "commercialUseConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consentNote" TEXT,
ADD COLUMN     "consentRecordedAt" TIMESTAMP(3),
ADD COLUMN     "containsIdentifiablePerson" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "customerConsentConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "uploadedById" TEXT;

-- AlterTable
ALTER TABLE "Publication" ADD COLUMN     "exportedAt" TIMESTAMP(3),
ADD COLUMN     "markedPublishedById" TEXT,
ADD COLUMN     "publishMode" TEXT NOT NULL DEFAULT 'API';

-- AlterTable
ALTER TABLE "RevenueEvent" ADD COLUMN     "paymentMethod" "PaymentMethod",
ADD COLUMN     "paymentReference" TEXT;

-- AlterTable
ALTER TABLE "Trend" ADD COLUMN     "curatedById" TEXT,
ADD COLUMN     "curationReason" TEXT,
ADD COLUMN     "curatorName" TEXT,
ADD COLUMN     "niche" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PilotCohort" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "targetBusinessCount" INTEGER NOT NULL DEFAULT 15,
    "foundingPriceInr" INTEGER NOT NULL DEFAULT 1499,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PilotStatus" NOT NULL DEFAULT 'PLANNED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PilotCohort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PilotMembership" (
    "id" TEXT NOT NULL,
    "cohortId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "priceInr" INTEGER NOT NULL,
    "manualSupportLevel" "SupportIntensity" NOT NULL DEFAULT 'NO_MANUAL_HELP',
    "onboardingState" "OnboardingState" NOT NULL DEFAULT 'NOT_READY',
    "manualOnboardingSteps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "nextFollowUpAt" TIMESTAMP(3),
    "exitedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PilotMembership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PilotMembership_brandId_key" ON "PilotMembership"("brandId");

-- CreateIndex
CREATE INDEX "PilotMembership_cohortId_idx" ON "PilotMembership"("cohortId");

-- CreateIndex
CREATE INDEX "ClickEvent_reference_idx" ON "ClickEvent"("reference");

-- AddForeignKey
ALTER TABLE "PilotMembership" ADD CONSTRAINT "PilotMembership_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "PilotCohort"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PilotMembership" ADD CONSTRAINT "PilotMembership_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

