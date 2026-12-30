---
type: ai_notice
version: 1.5.0
summary: Bản 1.5.0 nêu rõ ở mục 2 rằng việc đọc tệp CV để điền hồ sơ và phân loại hồ sơ không gửi gì cho nhà cung cấp AI; ảnh chụp CV được chuyển thành chữ bằng phần mềm nhận dạng ký tự chạy ngay trên máy chủ của chúng tôi. Bản 1.4.0: Bổ sung việc AI viết nháp ghi chú tuyển cho cộng tác viên từ nội dung tin đã đăng công khai, nhân sự của chúng tôi đọc lại trước khi lưu và có nhãn AI. Bản 1.3.0: Bổ sung tính năng AI viết nháp tin tuyển dụng cho người đăng tin (kể cả khi dán đường dẫn để AI đọc): AI nhận gì, người đăng chịu trách nhiệm, nhãn trên tin, nhà cung cấp có thể ở nước ngoài. Bản 1.2.0: Làm rõ AI không tham gia việc nộp hồ sơ ứng tuyển cho nhà tuyển dụng; CV chỉ được chuyển khi chính bạn bấm nộp.
material: false
---

# Thông báo sử dụng trí tuệ nhân tạo (AI)

Phiên bản {{doc.version}} · Hiệu lực từ {{doc.effectiveAt}}

Thông báo này được công bố theo nguyên tắc minh bạch của Luật Trí tuệ nhân tạo số 134/2025/QH15.

## 1. AI làm gì
Đọc mô tả công việc (JD) đã che thông tin liên hệ, xác định tiêu chí tuyển dụng, từ khoá ATS, thứ tự các mục CV, câu khung có chỗ trống và gợi ý màu sắc, bố cục.

Với người đăng tin tuyển dụng: AI viết nháp phần mô tả, yêu cầu và quyền lợi từ thông tin công việc và ý chính người đăng nhập. Nếu người đăng dán đường dẫn website công ty hoặc tin cũ, phần chữ công khai của trang (đã bỏ các dòng có dấu hiệu liên hệ hoặc số giấy tờ) cũng được gửi cho AI để hiểu công việc; chữ này có thể còn tên riêng hoặc thông tin của bên thứ ba mà việc nhận diện theo mẫu không bắt hết. AI không nhận tên công ty, thông tin người đăng hay dữ liệu ứng viên.

Với cộng tác viên: nhân sự của chúng tôi có thể nhờ AI viết nháp ghi chú tuyển (tiêu chí chính, nơi tìm người, câu nên hỏi) cho một tin đang mở tuyển hộ. AI chỉ nhận nội dung tin đã đăng công khai, qua bước tự động bỏ tên công ty, tên người và dòng có dấu hiệu liên hệ (có thể còn tên riêng việc nhận diện theo mẫu không bắt hết); không nhận hồ sơ ứng viên, lời mời, nhận xét hay thông tin cộng tác viên. Nhân sự đọc lại, sửa rồi mới lưu; ghi chú có nhãn "Nội dung được hỗ trợ bởi AI". AI không chấm hay chọn ứng viên.

## 2. AI không làm gì
- Không nhận họ tên, email, số điện thoại, trường học, kinh nghiệm hay bất kỳ dữ liệu hồ sơ nào của bạn (ứng viên). Chữ trên trang web mà người đăng tin chủ động nhờ AI đọc và nội dung tin đã đăng công khai có thể còn tên riêng, như nêu ở mục 1; đó không phải dữ liệu lấy từ hồ sơ của bạn.
- Không viết thêm thành tích, kinh nghiệm, bằng cấp bạn không cung cấp.
- Không đọc tệp CV bạn tải lên để điền hồ sơ và không phân loại hồ sơ của bạn: hai việc này chạy bằng quy tắc cố định trên máy chủ của chúng tôi, không gửi gì cho nhà cung cấp AI ở mục 5. Riêng ảnh chụp được chuyển thành chữ bằng phần mềm nhận dạng ký tự (OCR) có dùng mô hình học máy, cài sẵn và chạy ngay trên máy chủ của chúng tôi, không kết nối ra ngoài; phần mềm này chỉ chuyển ảnh thành chữ, không đánh giá hay xếp loại bạn. Nhãn cấp bậc và nhóm ứng viên do quy tắc tính, bạn tự chọn lại hoặc chọn không phân loại được (Chính sách bảo mật mục 8).
- Không quyết định thay bạn và không tự gửi CV cho nhà tuyển dụng (CV chỉ được chuyển khi chính bạn bấm nộp hồ sơ, và nội dung đó không đi qua AI).

## 3. Ai quyết định
Bạn. Mọi đề xuất đều được hiển thị để bạn xem trước, chỉnh sửa hoặc bỏ. Với tin tuyển dụng, người đăng đọc lại, sửa và chịu trách nhiệm về nội dung trước khi gửi duyệt; tin dùng bản nháp của AI ghi nhãn "Nội dung được hỗ trợ bởi AI" và ai cũng có thể báo cáo tin qua nút "Báo cáo tin này". Các phần do AI đề xuất được gắn nhãn "Được hỗ trợ bởi AI".

## 4. Giới hạn
Đề xuất có thể chưa chính xác hoặc chưa phù hợp. Bạn nên kiểm tra kỹ CV trước khi nộp. Báo nội dung không phù hợp qua nút "Báo lỗi nội dung" trên trang xem trước CV hoặc email {{company.email}}.

## 5. Nhà cung cấp AI
Hệ thống có thể dùng một hoặc nhiều nhà cung cấp sau, tự chuyển sang nhà cung cấp dự phòng khi có lỗi: {{ai.providerList}}. Các nhà cung cấp này có thể đặt máy chủ ở nước ngoài. Họ nhận nội dung JD đã che thông tin liên hệ, tài liệu nguồn về ngành/công ty do biên tập viên nhập, và (với tin tuyển dụng) thông tin công việc, ý chính, nội dung tin đã đăng và chữ trên trang web do người đăng dán - không có hồ sơ hay dữ liệu của ứng viên.

## 6. Kết nối AI (MCP)
Khi bạn tự kết nối ứng dụng AI của mình (Claude, ChatGPT, Gemini...), câu trả lời bạn nhận được do **ứng dụng AI đó** tạo ra; {{site.name}} chỉ cung cấp tri thức tuyển dụng tham khảo và không gửi dữ liệu hồ sơ của bạn cho ứng dụng đó. Đây là nội dung được hỗ trợ bởi AI, có thể chưa chính xác - bạn tự kiểm tra và chỉ ghi thông tin đúng sự thật về bạn trước khi nộp CV.

## 7. Tri thức tuyển dụng biên soạn có hỗ trợ của AI
Một phần tri thức tuyển dụng được biên tập viên soạn với sự hỗ trợ của AI từ tài liệu nguồn công khai. AI chỉ tạo bản nháp; biên tập viên kiểm tra, sửa và duyệt trước khi xuất bản. Nội dung này được ghi chú "Biên soạn với hỗ trợ của AI" kèm ngày duyệt.
