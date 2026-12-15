-- CreateEnum
CREATE TYPE "EmployerVerifyStatus" AS ENUM ('DRAFT', 'PENDING', 'NEEDS_INFO', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EmployerVerifyMethod" AS ENUM ('EMAIL_DOMAIN', 'PHONE_CALL', 'LETTER');

-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'EMPLOYER_COMMITMENT';

-- AlterTable
ALTER TABLE "Employer" ADD COLUMN     "contactEnc" TEXT,
ADD COLUMN     "fieldSlug" TEXT,
ADD COLUMN     "hqAddressEnc" TEXT,
ADD COLUMN     "profileSavedAt" TIMESTAMP(3),
ADD COLUMN     "provinceSlug" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "sizeBand" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "verifyMethod" "EmployerVerifyMethod",
ADD COLUMN     "verifyNote" TEXT,
ADD COLUMN     "verifyStatus" "EmployerVerifyStatus" NOT NULL DEFAULT 'DRAFT',
ADD COLUMN     "website" TEXT;

-- CreateIndex
CREATE INDEX "Employer_verifyStatus_submittedAt_idx" ON "Employer"("verifyStatus", "submittedAt");

-- Dữ liệu đã có: doanh nghiệp đã được xác minh giữ nguyên là VERIFIED; doanh nghiệp đã khai mã số thuế và tên pháp lý
-- (ở form đăng tin) nhưng chưa xác minh vào hàng chờ như trước đây.
UPDATE "Employer"
SET "verifyStatus" = 'VERIFIED', "submittedAt" = "createdAt", "reviewedAt" = "verifiedAt"
WHERE "verifiedAt" IS NOT NULL;

UPDATE "Employer"
SET "verifyStatus" = 'PENDING', "submittedAt" = "createdAt"
WHERE "verifiedAt" IS NULL AND "taxCode" IS NOT NULL AND "legalName" IS NOT NULL;
