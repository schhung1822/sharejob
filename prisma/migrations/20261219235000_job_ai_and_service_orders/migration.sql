-- AI viết nháp tin tuyển dụng (cờ ghi nhãn) và đơn đặt tuyển dụng khu công nghiệp.
ALTER TYPE "ConsentType" ADD VALUE 'SERVICE_ORDER';

ALTER TABLE "JobPosting" ADD COLUMN "aiAssisted" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "ServiceOrderStatus" AS ENUM ('NEW', 'CONTACTED', 'CLOSED');

CREATE TABLE "ServiceOrder" (
    "id" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "headcount" INTEGER NOT NULL,
    "provinceSlug" TEXT NOT NULL,
    "contactEnc" TEXT NOT NULL,
    "detailEnc" TEXT,
    "status" "ServiceOrderStatus" NOT NULL DEFAULT 'NEW',
    "privacyVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" TIMESTAMP(3),
    "handledById" TEXT,

    CONSTRAINT "ServiceOrder_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ServiceOrder_status_createdAt_idx" ON "ServiceOrder"("status", "createdAt");
CREATE INDEX "ServiceOrder_createdAt_idx" ON "ServiceOrder"("createdAt");

-- Đơn tối thiểu của gói kỹ thuật viên khu công nghiệp đổi từ 5 lên 50 người: cài đặt đã lưu với mức mặc định cũ
-- được đổi theo; mức quản trị viên tự đặt khác 5 giữ nguyên.
UPDATE "Setting"
SET "value" = jsonb_set("value"::jsonb, '{technicianMinHeads}', '50')
WHERE "key" = 'partner' AND ("value"::jsonb ->> 'technicianMinHeads') = '5';
