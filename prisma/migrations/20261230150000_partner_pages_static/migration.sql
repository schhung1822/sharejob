-- Trang đối tác khai cứng trong mã (src/lib/partner-pages.ts): bỏ bảng nội dung, chỉ còn giữ mã xem báo cáo
DROP TABLE "PartnerOrg";

DROP TYPE "PartnerKind";

CREATE TABLE "PartnerReportKey" (
    "slug" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyEnc" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartnerReportKey_pkey" PRIMARY KEY ("slug")
);

CREATE UNIQUE INDEX "PartnerReportKey_keyHash_key" ON "PartnerReportKey"("keyHash");
