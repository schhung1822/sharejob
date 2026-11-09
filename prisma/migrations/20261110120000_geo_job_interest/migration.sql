-- CreateEnum
CREATE TYPE "Region" AS ENUM ('NORTH', 'CENTRAL', 'SOUTH');

-- CreateEnum
CREATE TYPE "InterestKind" AS ENUM ('FIELD', 'ROLE', 'COMPANY', 'PROVINCE', 'SENIORITY');

-- AlterTable
ALTER TABLE "HiringCriteria" ADD COLUMN     "provinceId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "jobSeekingAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Province" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" "Region",
    "aliases" TEXT[],
    "isRemote" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Province_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobInterest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "InterestKind" NOT NULL,
    "refId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobInterest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_CompanyToProvince" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CompanyToProvince_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Province_slug_key" ON "Province"("slug");

-- CreateIndex
CREATE INDEX "JobInterest_kind_refId_idx" ON "JobInterest"("kind", "refId");

-- CreateIndex
CREATE INDEX "JobInterest_userId_lastSeenAt_idx" ON "JobInterest"("userId", "lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobInterest_userId_kind_refId_key" ON "JobInterest"("userId", "kind", "refId");

-- CreateIndex
CREATE INDEX "_CompanyToProvince_B_index" ON "_CompanyToProvince"("B");

-- CreateIndex
CREATE INDEX "HiringCriteria_provinceId_status_idx" ON "HiringCriteria"("provinceId", "status");

-- AddForeignKey
ALTER TABLE "HiringCriteria" ADD CONSTRAINT "HiringCriteria_provinceId_fkey" FOREIGN KEY ("provinceId") REFERENCES "Province"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobInterest" ADD CONSTRAINT "JobInterest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CompanyToProvince" ADD CONSTRAINT "_CompanyToProvince_A_fkey" FOREIGN KEY ("A") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CompanyToProvince" ADD CONSTRAINT "_CompanyToProvince_B_fkey" FOREIGN KEY ("B") REFERENCES "Province"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Tiêu chí từ nay luôn gắn rõ ngành: bổ sung ngành cho bộ tiêu chí cũ theo vị trí / công ty
UPDATE "HiringCriteria" h SET "fieldId" = r."fieldId"
FROM "JobRole" r WHERE h."roleId" = r."id" AND h."fieldId" IS NULL;
UPDATE "HiringCriteria" h SET "fieldId" = c."fieldId"
FROM "Company" c WHERE h."companyId" = c."id" AND h."fieldId" IS NULL AND c."fieldId" IS NOT NULL;
