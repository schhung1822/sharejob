-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'MARKETING_PERSONALIZED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "interestMarketing" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "jobInterestOptOutAt" TIMESTAMP(3);

