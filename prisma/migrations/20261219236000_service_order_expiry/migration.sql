-- Hạn xoá ghi theo từng đơn: đổi cài đặt sau này không kéo dài thời hạn đã hứa với người gửi
ALTER TABLE "ServiceOrder" ADD COLUMN "expiresAt" TIMESTAMP(3);
UPDATE "ServiceOrder" SET "expiresAt" = "createdAt" + interval '90 days' WHERE "expiresAt" IS NULL;
ALTER TABLE "ServiceOrder" ALTER COLUMN "expiresAt" SET NOT NULL;
CREATE INDEX "ServiceOrder_expiresAt_idx" ON "ServiceOrder"("expiresAt");
