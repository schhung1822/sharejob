-- Công cụ tuyển dụng cho doanh nghiệp: câu hỏi sàng lọc, lý do từ chối, đề nghị làm việc, theo dõi thời gian phản hồi
ALTER TABLE "JobPosting" ADD COLUMN "screeningQuestions" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "JobApplication" ADD COLUMN "screeningEnc" TEXT;
ALTER TABLE "JobApplication" ADD COLUMN "rejectReasonEnc" TEXT;
ALTER TABLE "JobApplication" ADD COLUMN "offerEnc" TEXT;
ALTER TABLE "JobApplication" ADD COLUMN "firstResponseAt" TIMESTAMP(3);
ALTER TABLE "JobApplication" ADD COLUMN "pendingReminderAt" TIMESTAMP(3);

-- Hồ sơ đã được phản hồi trước khi có cột: lấy lần đổi trạng thái gần nhất làm mốc
UPDATE "JobApplication" SET "firstResponseAt" = "statusAt"
  WHERE "status" IN ('SHORTLISTED', 'INTERVIEW', 'OFFERED', 'HIRED', 'REJECTED');

CREATE INDEX "JobApplication_status_createdAt_idx" ON "JobApplication"("status", "createdAt");
