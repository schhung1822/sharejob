-- Lịch phỏng vấn của hồ sơ ứng tuyển: giờ hẹn, địa điểm (mã hoá, do người đăng tin nhập) và dấu đã gửi email nhắc
ALTER TABLE "JobApplication" ADD COLUMN "interviewAt" TIMESTAMP(3);
ALTER TABLE "JobApplication" ADD COLUMN "interviewPlaceEnc" TEXT;
ALTER TABLE "JobApplication" ADD COLUMN "interviewRemindedAt" TIMESTAMP(3);

-- Tìm hồ sơ cần nhắc: chỉ các hồ sơ có giờ hẹn và chưa nhắc
CREATE INDEX "JobApplication_interviewAt_idx" ON "JobApplication"("interviewAt");
