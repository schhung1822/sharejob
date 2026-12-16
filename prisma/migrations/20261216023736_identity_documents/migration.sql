-- CreateEnum
CREATE TYPE "CollaboratorIdentityStatus" AS ENUM ('SUBMITTED', 'VERIFIED');

-- CreateEnum
CREATE TYPE "EmployerBusinessType" AS ENUM ('COMPANY', 'HOUSEHOLD');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ConsentType" ADD VALUE 'HOUSEHOLD_ID';
ALTER TYPE "ConsentType" ADD VALUE 'COLLABORATOR_ID';

-- AlterEnum
ALTER TYPE "EmployerVerifyMethod" ADD VALUE 'ID_LOOKUP';

-- AlterTable
ALTER TABLE "Employer" ADD COLUMN     "businessType" "EmployerBusinessType" NOT NULL DEFAULT 'COMPANY',
ADD COLUMN     "idCheckedAt" TIMESTAMP(3),
ADD COLUMN     "idHash" TEXT,
ADD COLUMN     "idNumberEnc" TEXT,
ADD COLUMN     "idSubmittedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CollaboratorIdentity" (
    "userId" TEXT NOT NULL,
    "fullNameEnc" TEXT NOT NULL,
    "idNumberEnc" TEXT NOT NULL,
    "idHash" TEXT NOT NULL,
    "status" "CollaboratorIdentityStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkedAt" TIMESTAMP(3),
    "checkedById" TEXT,

    CONSTRAINT "CollaboratorIdentity_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE INDEX "CollaboratorIdentity_idHash_idx" ON "CollaboratorIdentity"("idHash");

-- CreateIndex
CREATE INDEX "Employer_idHash_idx" ON "Employer"("idHash");

-- AddForeignKey
ALTER TABLE "CollaboratorIdentity" ADD CONSTRAINT "CollaboratorIdentity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
