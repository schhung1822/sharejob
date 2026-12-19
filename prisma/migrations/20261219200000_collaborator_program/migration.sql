-- CreateEnum
CREATE TYPE "CollaboratorStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ConsentType" ADD VALUE 'COLLABORATOR_PROGRAM';
ALTER TYPE "ConsentType" ADD VALUE 'REFERRAL_SHARE';

-- CreateTable
CREATE TABLE "Collaborator" (
    "userId" TEXT NOT NULL,
    "status" "CollaboratorStatus" NOT NULL DEFAULT 'PENDING',
    "displayNameEnc" TEXT NOT NULL,
    "termsHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,

    CONSTRAINT "Collaborator_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "ReferralJob" (
    "postingId" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "feeVnd" INTEGER NOT NULL,
    "agreedBy" TEXT NOT NULL,
    "openedById" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "ReferralJob_pkey" PRIMARY KEY ("postingId")
);

-- CreateTable
CREATE TABLE "ReferralLink" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "collaboratorId" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferralLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Referral" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "collaboratorId" TEXT NOT NULL,
    "linkId" TEXT,
    "stage" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "consentHash" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Placement" (
    "id" TEXT NOT NULL,
    "referralId" TEXT,
    "collaboratorId" TEXT,
    "postingTitle" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "feeVnd" INTEGER NOT NULL,
    "tier" TEXT NOT NULL,
    "ratePct" DOUBLE PRECISION NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "leftAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Placement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacementMilestone" (
    "id" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "day" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "collectVnd" INTEGER NOT NULL,
    "payoutVnd" INTEGER NOT NULL,
    "collectedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paidById" TEXT,
    "taxVnd" INTEGER,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "PlacementMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReferralLink_code_key" ON "ReferralLink"("code");

-- CreateIndex
CREATE INDEX "ReferralLink_postingId_idx" ON "ReferralLink"("postingId");

-- CreateIndex
CREATE UNIQUE INDEX "ReferralLink_collaboratorId_postingId_label_key" ON "ReferralLink"("collaboratorId", "postingId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "Referral_applicationId_key" ON "Referral"("applicationId");

-- CreateIndex
CREATE INDEX "Referral_collaboratorId_consentAt_idx" ON "Referral"("collaboratorId", "consentAt");

-- CreateIndex
CREATE UNIQUE INDEX "Placement_referralId_key" ON "Placement"("referralId");

-- CreateIndex
CREATE INDEX "Placement_collaboratorId_startDate_idx" ON "Placement"("collaboratorId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementMilestone_placementId_seq_key" ON "PlacementMilestone"("placementId", "seq");

-- AddForeignKey
ALTER TABLE "Collaborator" ADD CONSTRAINT "Collaborator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralJob" ADD CONSTRAINT "ReferralJob_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralLink" ADD CONSTRAINT "ReferralLink_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "Collaborator"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralLink" ADD CONSTRAINT "ReferralLink_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "Collaborator"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "ReferralLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Placement" ADD CONSTRAINT "Placement_referralId_fkey" FOREIGN KEY ("referralId") REFERENCES "Referral"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Placement" ADD CONSTRAINT "Placement_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementMilestone" ADD CONSTRAINT "PlacementMilestone_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "Placement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

