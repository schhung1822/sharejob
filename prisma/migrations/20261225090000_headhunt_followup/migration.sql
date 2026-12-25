-- Việc tuyển hộ cộng tác viên lưu lại để xem sau (chỉ người đó thấy)
CREATE TABLE "HeadhuntSave" (
    "id" TEXT NOT NULL,
    "collaboratorId" TEXT NOT NULL,
    "postingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HeadhuntSave_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "HeadhuntSave_collaboratorId_postingId_key" ON "HeadhuntSave"("collaboratorId", "postingId");
CREATE INDEX "HeadhuntSave_postingId_idx" ON "HeadhuntSave"("postingId");
ALTER TABLE "HeadhuntSave" ADD CONSTRAINT "HeadhuntSave_collaboratorId_fkey" FOREIGN KEY ("collaboratorId") REFERENCES "Collaborator"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HeadhuntSave" ADD CONSTRAINT "HeadhuntSave_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hồ sơ chờ quá lâu: đã báo nhân viên gọi doanh nghiệp
ALTER TABLE "JobApplication" ADD COLUMN "staffAlertAt" TIMESTAMP(3);

-- Người mới nghỉ trong bảo hành: việc cần tìm người thay thế
ALTER TABLE "ReferralJob" ADD COLUMN "replacementAt" TIMESTAMP(3);

-- Lượt đi làm đã nghỉ đang chờ người thay thế (mã tin), và lượt mới thay cho lượt nào
ALTER TABLE "Placement" ADD COLUMN "replacementPostingId" TEXT;
ALTER TABLE "Placement" ADD COLUMN "replacesId" TEXT;
CREATE UNIQUE INDEX "Placement_replacesId_key" ON "Placement"("replacesId");
CREATE INDEX "Placement_replacementPostingId_idx" ON "Placement"("replacementPostingId");

-- Giữ hạng cộng tác viên trong thời gian ân hạn
ALTER TABLE "Collaborator" ADD COLUMN "heldTier" TEXT;
ALTER TABLE "Collaborator" ADD COLUMN "belowSince" TIMESTAMP(3);

-- Ghi chú tuyển có phần do AI viết nháp
ALTER TABLE "ReferralJob" ADD COLUMN "briefAi" BOOLEAN NOT NULL DEFAULT false;
