-- Ẩn số liệu phản hồi hồ sơ ("Thường phản hồi trong X ngày", đặc tả F-205) của riêng một nhà tuyển dụng,
-- dùng khi doanh nghiệp cho rằng số liệu sai hoặc yêu cầu không hiển thị. null = hiển thị theo cài đặt chung.
ALTER TABLE "Employer" ADD COLUMN "responseHiddenAt" TIMESTAMP(3);
