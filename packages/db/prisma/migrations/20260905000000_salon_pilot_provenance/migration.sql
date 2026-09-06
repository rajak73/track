-- CreateEnum
CREATE TYPE "DataSourceClass" AS ENUM ('REAL', 'CURATED', 'USER_SUPPLIED', 'SYNTHETIC', 'MOCK');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'CURATED', 'VERIFIED');

-- AlterEnum: CREATOR is renamed to STARTER (BRD §11.1 plan hypothesis).
-- Existing CREATOR subscriptions are migrated to STARTER before the type swap.
BEGIN;
CREATE TYPE "PlanKey_new" AS ENUM ('FREE', 'STARTER', 'BUSINESS', 'GROWTH', 'AGENCY');
ALTER TABLE "public"."Subscription" ALTER COLUMN "plan" DROP DEFAULT;
ALTER TABLE "public"."Subscription" ALTER COLUMN "plan" TYPE TEXT;
UPDATE "public"."Subscription" SET "plan" = 'STARTER' WHERE "plan" = 'CREATOR';
ALTER TABLE "Subscription" ALTER COLUMN "plan" TYPE "PlanKey_new" USING ("plan"::text::"PlanKey_new");
ALTER TYPE "PlanKey" RENAME TO "PlanKey_old";
ALTER TYPE "PlanKey_new" RENAME TO "PlanKey";
DROP TYPE "public"."PlanKey_old";
ALTER TABLE "Subscription" ALTER COLUMN "plan" SET DEFAULT 'FREE';
COMMIT;

-- AlterTable
ALTER TABLE "BrandBrain" ADD COLUMN     "assetInventory" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "bookingWhatsapp" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "claims" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "offers" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "services" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Competitor" ADD COLUMN     "dataSource" "DataSourceClass" NOT NULL DEFAULT 'USER_SUPPLIED';

-- AlterTable
ALTER TABLE "CompetitorPost" ADD COLUMN     "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "sourceClass" "DataSourceClass" NOT NULL DEFAULT 'USER_SUPPLIED';

-- AlterTable
ALTER TABLE "ContentVersion" ADD COLUMN     "estimatedCredits" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "premiumSeconds" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "reelPlan" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Conversion" ADD COLUMN     "note" TEXT,
ADD COLUMN     "recordedById" TEXT,
ADD COLUMN     "sourceClass" "DataSourceClass" NOT NULL DEFAULT 'USER_SUPPLIED';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "recordedById" TEXT,
ADD COLUMN     "sourceClass" "DataSourceClass" NOT NULL DEFAULT 'USER_SUPPLIED';

-- AlterTable
ALTER TABLE "PostMetricSnapshot" ADD COLUMN     "sourceClass" "DataSourceClass" NOT NULL DEFAULT 'MOCK';

-- AlterTable
ALTER TABLE "RevenueEvent" ADD COLUMN     "note" TEXT,
ADD COLUMN     "recordedById" TEXT,
ADD COLUMN     "sourceClass" "DataSourceClass" NOT NULL DEFAULT 'USER_SUPPLIED',
ADD COLUMN     "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';

-- AlterTable
ALTER TABLE "SocialAccount" ADD COLUMN     "lastError" TEXT,
ADD COLUMN     "lastErrorAt" TIMESTAMP(3),
ADD COLUMN     "refreshTokenEnc" TEXT,
ADD COLUMN     "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "premiumSecondsPerPeriod" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Trend" ADD COLUMN     "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
ADD COLUMN     "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "sourceClass" "DataSourceClass" NOT NULL DEFAULT 'CURATED',
ADD COLUMN     "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED';

