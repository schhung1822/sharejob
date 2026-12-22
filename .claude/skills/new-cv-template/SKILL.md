---
name: new-cv-template
description: Tạo template CV mới (HTML/CSS in ra PDF) với vùng biến, giới hạn nội dung và các tham số thiết kế cho AI đề xuất. Dùng khi thêm hoặc sửa mẫu CV.
---

# Tạo template CV

Template là dữ liệu trong DB (`CvTemplate`), quản lý ở **Admin › Template CV**. File trong `src/server/cv/templates/<slug>/` chỉ là seed mặc định.

## Thành phần một template
- `manifest.json`: slug, tên, mô tả, ảnh preview, số cột, danh sách **section** (`summary`, `experience`, `education`, `skills`, `projects`, `certificates`, `languages`, `activities`), mỗi section có `maxItems`, `maxChars` cho từng câu, bắt buộc/tuỳ chọn.
- `designTokens`: các tham số AI được phép đề xuất trong giới hạn: `accentColor` (chọn từ palette cho phép hoặc OKLCH trong dải L/C an toàn), `fontPairing` (từ danh sách), `density` (`compact|normal|airy`), `sectionOrder`, `showPhoto`, `headerStyle`.
- `template.html` (Handlebars-like do renderer nội bộ xử lý): chỉ dùng biến trong whitelist `docs/ai-pipeline.md#bien-ho-so`. Mỗi khối có `{{#if}}` để ẩn khi rỗng.
- `print.css`: khổ A4, lề 12-16mm, font nhúng Inter có tiếng Việt, tránh ngắt trang giữa một mục kinh nghiệm (`break-inside: avoid`).
- Mẫu mặc định dùng chung `PAGE_CSS` và các phần dựng sẵn ở `src/server/cv/templates/shared.ts` (đọc `index.ts` làm mẫu mực): lề trang là `padding` của `<body>` (không dùng `@page` margin) để nền cột bên tràn sát mép ở mọi trang (`sidebarBackdrop`), liên hệ có biểu tượng (`CONTACT_INLINE`/`CONTACT_LIST`) hoặc chữ thuần cho ATS (`CONTACT_PLAIN`), cặp phông trong `SANS_FONTS`/`SERIF_FONTS`. Chi tiết và lý do ở mục "Giao diện mẫu CV" trong `CLAUDE.md`.
- Kiểm tra bằng mắt, không chỉ bằng test: dựng HTML, chụp bằng Chromium, xem cả PDF nhiều trang với hồ sơ dài.

## Quy tắc
- ATS-friendly: chữ là chữ thật (không ảnh), thứ tự đọc tuyến tính, tiêu đề mục chuẩn.
- Tương phản chữ/nền ≥ 4.5:1 với mọi `accentColor` hợp lệ - validator kiểm tra khi AI đề xuất màu.
- Không có văn bản cố định chứa thông tin cá nhân giả.
- Viết test render với hồ sơ mẫu đầy đủ, hồ sơ tối thiểu (nhiều biến rỗng) và hồ sơ dài (tràn 2 trang).
