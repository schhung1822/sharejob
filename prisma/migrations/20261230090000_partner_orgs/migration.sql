-- CreateEnum
CREATE TYPE "PartnerKind" AS ENUM ('SCHOOL', 'CLUB', 'COMMUNITY', 'COMPANY');

-- CreateTable
CREATE TABLE "PartnerOrg" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PartnerKind" NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "content" JSONB NOT NULL,
    "logoPath" TEXT,
    "logoData" BYTEA,
    "logoAt" TIMESTAMP(3),
    "reportKeyHash" TEXT,
    "reportKeyEnc" TEXT,
    "reportKeyAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerOrg_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PartnerOrg_slug_key" ON "PartnerOrg"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PartnerOrg_reportKeyHash_key" ON "PartnerOrg"("reportKeyHash");

-- Chỉ người tự đồng ý mới được tính vào số liệu gửi đối tác
ALTER TYPE "ConsentType" ADD VALUE 'PARTNER_STATS';

ALTER TABLE "Acquisition" ADD COLUMN "partnerConsentSlug" TEXT;

CREATE INDEX "Acquisition_partnerConsentSlug_idx" ON "Acquisition"("partnerConsentSlug");
