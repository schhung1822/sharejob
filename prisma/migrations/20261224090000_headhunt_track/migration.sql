-- CreateEnum
CREATE TYPE "HeadhuntClaimSource" AS ENUM ('SELF', 'INVITED');

-- CreateEnum
CREATE TYPE "CandidateInviteStatus" AS ENUM ('ACTIVE', 'USED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReferralKind" AS ENUM ('AFFILIATE', 'HEADHUNT');

-- CreateEnum
CREATE TYPE "ReferralReview" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "JobApplication" ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "heldAt" TIMESTAMP(3),
ADD COLUMN     "interviewRound" INTEGER;

-- AlterTable
ALTER TABLE "ReferralJob" ADD COLUMN     "affiliate" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "brief" TEXT,
ADD COLUMN     "headhunt" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Referral" ADD COLUMN     "kind" "ReferralKind" NOT NULL DEFAULT 'AFFILIATE',
ADD COLUMN     "review" "ReferralReview" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "reviewReason" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT;

-- AlterTable
ALTER TABLE "Placement" ADD COLUMN     "kind" "ReferralKind" NOT NULL DEFAULT 'AFFILIATE';

-- CreateTable
CREATE TABLE "HeadhuntClaim" (
    "id" TEXT NOT NULL,
    "collaboratorId" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "source" "HeadhuntClaimSource" NOT NULL DEFAULT 'SELF',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HeadhuntClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateInvite" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "collaboratorId" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "labelEnc" TEXT,
    "pitchEnc" TEXT,
    "status" "CandidateInviteStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "referralId" TEXT,

    CONSTRAINT "CandidateInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferralEvent" (
    "id" TEXT NOT NULL,
    "referralId" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "round" INTEGER,
    "interviewAt" TIMESTAMP(3),
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferralEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HeadhuntClaim_postingId_idx" ON "HeadhuntClaim"("postingId");

-- CreateIndex
CREATE UNIQUE INDEX "HeadhuntClaim_collaboratorId_postingId_key" ON "HeadhuntClaim"("collaboratorId", "postingId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateInvite_code_key" ON "CandidateInvite"("code");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateInvite_referralId_key" ON "CandidateInvite"("referralId");

-- CreateIndex
CREATE INDEX "CandidateInvite_collaboratorId_createdAt_idx" ON "CandidateInvite"("collaboratorId", "createdAt");

-- CreateIndex
CREATE INDEX "CandidateInvite_postingId_status_idx" ON "CandidateInvite"("postingId", "status");

-- CreateIndex
CREATE INDEX "CandidateInvite_status_expiresAt_idx" ON "CandidateInvite"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "ReferralEvent_referralId_at_idx" ON "ReferralEvent"("referralId", "at");

-- CreateIndex
CREATE INDEX "JobApplication_heldAt_idx" ON "JobApplication"("heldAt");

-- CreateIndex
CREATE INDEX "Referral_review_consentAt_idx" ON "Referral"("review", "consentAt");

-- AddForeignKey
ALTER TABLE "HeadhuntClaim" ADD CONSTRAINT "HeadhuntClaim_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "Collaborator"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HeadhuntClaim" ADD CONSTRAINT "HeadhuntClaim_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateInvite" ADD CONSTRAINT "CandidateInvite_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "Collaborator"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateInvite" ADD CONSTRAINT "CandidateInvite_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateInvite" ADD CONSTRAINT "CandidateInvite_referralId_fkey" FOREIGN KEY ("referralId") REFERENCES "Referral"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralEvent" ADD CONSTRAINT "ReferralEvent_referralId_fkey" FOREIGN KEY ("referralId") REFERENCES "Referral"("id") ON DELETE CASCADE ON UPDATE CASCADE;

