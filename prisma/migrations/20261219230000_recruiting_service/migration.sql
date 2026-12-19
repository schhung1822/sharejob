-- Tuyển hộ: doanh nghiệp đăng ký dịch vụ; quản trị viên đăng tin hộ và nhận hồ sơ thay.
ALTER TYPE "ConsentType" ADD VALUE 'REFERRAL_SERVICE';

CREATE TYPE "ReferralRequestStatus" AS ENUM ('PENDING', 'CONFIRM', 'APPROVED', 'REJECTED', 'CANCELLED');

ALTER TABLE "Employer" ADD COLUMN "managed" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "JobPosting" ADD COLUMN "createdByAdminId" TEXT;

ALTER TABLE "ReferralJob" ADD COLUMN "schedule" JSONB;

CREATE TABLE "ReferralRequest" (
    "postingId" TEXT NOT NULL,
    "status" "ReferralRequestStatus" NOT NULL DEFAULT 'PENDING',
    "plan" TEXT NOT NULL,
    "schedule" JSONB NOT NULL,
    "agreedFeeVnd" INTEGER NOT NULL,
    "quotedFeeVnd" INTEGER,
    "note" TEXT,
    "consentText" TEXT,
    "requestedById" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReferralRequest_pkey" PRIMARY KEY ("postingId")
);

CREATE INDEX "ReferralRequest_status_requestedAt_idx" ON "ReferralRequest"("status", "requestedAt");

ALTER TABLE "ReferralRequest" ADD CONSTRAINT "ReferralRequest_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
