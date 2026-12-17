-- Đánh dấu đã gửi email nhắc "tin sắp hết hạn" cho hạn hiện tại (gia hạn hoặc duyệt lại thì đặt về NULL)
ALTER TABLE "JobPosting" ADD COLUMN "expiryNoticeAt" TIMESTAMP(3);
