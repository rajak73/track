-- Server-side onboarding draft (pilot UX §11).
--
-- Onboarding lived entirely in React state, so a refresh, a closed tab or a logout threw it away
-- and the owner restarted at step one. Keyed to the user because the draft exists before any
-- organization or brand does.
CREATE TABLE "OnboardingDraft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vertical" TEXT NOT NULL DEFAULT 'SALON',
    "currentStep" TEXT NOT NULL DEFAULT 'vertical',
    "completedSteps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "data" JSONB NOT NULL DEFAULT '{}',
    "organizationId" TEXT,
    "brandId" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingDraft_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OnboardingDraft_userId_key" ON "OnboardingDraft"("userId");
CREATE INDEX "OnboardingDraft_userId_updatedAt_idx" ON "OnboardingDraft"("userId", "updatedAt");

ALTER TABLE "OnboardingDraft" ADD CONSTRAINT "OnboardingDraft_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
