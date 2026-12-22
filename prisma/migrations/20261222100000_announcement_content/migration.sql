-- Thông báo hệ thống có thêm nội dung chi tiết (tiêu đề dùng lại cột "message")
ALTER TABLE "Announcement" ADD COLUMN "content" TEXT NOT NULL DEFAULT '';
