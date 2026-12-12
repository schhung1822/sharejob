-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'APPLICATION_RECEIVER';

-- AlterTable
ALTER TABLE "ConsentRecord" ADD COLUMN     "refId" TEXT;

-- AlterTable
ALTER TABLE "JobApplication" ADD COLUMN     "companyName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "consentHash" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "postingTitle" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "privacyVersion" TEXT,
ADD COLUMN     "recipientId" TEXT,
ADD COLUMN     "termsVersion" TEXT;
