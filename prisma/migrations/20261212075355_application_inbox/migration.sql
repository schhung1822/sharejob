-- CreateEnum
CREATE TYPE "ApplicationAccessKind" AS ENUM ('VIEW', 'DOWNLOAD');

-- AlterTable
ALTER TABLE "Employer" ADD COLUMN     "legalName" TEXT,
ADD COLUMN     "taxCode" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" TEXT;

-- AlterTable
ALTER TABLE "JobApplication" ADD COLUMN     "applicantNameEnc" TEXT;

-- AlterTable
ALTER TABLE "JobPosting" ADD COLUMN     "lastApplicationNoticeAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "JobApplicationAccess" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "kind" "ApplicationAccessKind" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobApplicationAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JobApplicationAccess_applicationId_at_idx" ON "JobApplicationAccess"("applicationId", "at");

-- CreateIndex
CREATE INDEX "JobApplicationAccess_viewerId_at_idx" ON "JobApplicationAccess"("viewerId", "at");

-- AddForeignKey
ALTER TABLE "JobApplicationAccess" ADD CONSTRAINT "JobApplicationAccess_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;
