-- CV tạo từ một tin tuyển dụng: nhớ tin đó để hiện nút ứng tuyển
ALTER TABLE "CvDocument" ADD COLUMN "jobSlug" TEXT;

-- Hồ sơ nộp bằng tệp PDF ứng viên tải lên
ALTER TABLE "JobApplication" ADD COLUMN "fromUpload" BOOLEAN NOT NULL DEFAULT false;
