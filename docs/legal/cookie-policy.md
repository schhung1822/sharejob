---
type: cookie
version: 1.2.0
summary: Bản 1.2.0 nêu thêm mục lưu trên trình duyệt cho biết bạn đã xem thông báo hệ thống nào. Còn lại như bản 1.1.0: Bản 1.1.0 thêm cookie aicv_ref nhớ link giới thiệu của cộng tác viên khi bạn mở link đó.
material: false
---

# Chính sách cookie

Phiên bản {{doc.version}} · Hiệu lực từ {{doc.effectiveAt}}

Cookie là tệp nhỏ lưu trên trình duyệt của bạn. Chúng tôi chia cookie thành 3 nhóm. Nhóm **Phân tích** và **Quảng cáo** chỉ bật khi bạn đồng ý; không nhóm nào được bật sẵn. Bạn đổi lựa chọn bất cứ lúc nào trong mục "Cài đặt cookie" bên dưới.

## 1. Cần thiết (luôn bật)

| Cookie | Mục đích | Thời hạn |
|---|---|---|
| authjs.session-token, authjs.csrf-token, authjs.callback-url | Đăng nhập, chống giả mạo yêu cầu (CSRF) | Phiên đăng nhập, tối đa 14 ngày |
| cookie_consent | Ghi nhớ lựa chọn cookie của bạn | 6 tháng |
| aicv_next | Nhớ trang bạn đang muốn mở (ví dụ tạo CV theo một tin tuyển dụng) để đưa bạn tới đó sau khi đăng nhập | Tối đa 15 phút |
| aicv_src | Ghi nhận nguồn bạn đến website (tham số UTM, trang giới thiệu, trang đầu tiên) để biết kênh đăng ký. Không chứa thông tin định danh | Đến khi đóng trình duyệt; 30 ngày nếu bạn đồng ý Phân tích |
| aicv_ref | Chỉ đặt khi bạn mở link giới thiệu của cộng tác viên: nhớ mã link theo từng tin để hỏi bạn có muốn ghi nhận người giới thiệu khi nộp hồ sơ. Không chứa thông tin của bạn | {{collaborator.attributionDays}} ngày |
| Lưu trữ trình duyệt (localStorage) | Sáng/tối, thu gọn thanh bên, giảm trong suốt, lựa chọn cookie, mã các thông báo hệ thống đã xem. Không gửi về máy chủ | Đến khi bạn xoá |

## 2. Phân tích (chỉ khi bạn đồng ý)

| Cookie | Bên đặt | Mục đích | Thời hạn |
|---|---|---|---|
| aicv_vid | Chúng tôi | Mã ngẫu nhiên để nhận biết lượt quay lại | 13 tháng |
| aicv_sid | Chúng tôi | Gom các lượt xem thành một phiên | 30 phút kể từ lần hoạt động cuối |
| _ga, _ga_* và cookie khác do Google Tag Manager cấu hình | Google | Thống kê truy cập (Google Consent Mode v2: mặc định từ chối) | Theo chính sách của Google, thường tối đa 13 tháng |

Khi bạn **chưa** đồng ý, chúng tôi vẫn đếm lượt xem trang một cách ẩn danh: không đặt cookie, không lưu địa chỉ IP, mã đếm được tạo lại mỗi ngày nên không thể theo dõi bạn qua nhiều ngày và không gắn với tài khoản.

## 3. Quảng cáo (chỉ khi bạn đồng ý)

| Cookie | Bên đặt | Mục đích | Thời hạn |
|---|---|---|---|
| _fbp, _fbc | Meta (Facebook) | Đo lường hiệu quả quảng cáo qua Meta Pixel và Conversions API | Tối đa 90 ngày |
| _ttp, _tt_enable_cookie | TikTok | Đo lường hiệu quả quảng cáo qua TikTok Pixel và Events API | Tối đa 13 tháng |

Khi bạn đồng ý nhóm này, máy chủ của chúng tôi cũng gửi trực tiếp cho Meta/TikTok các sự kiện chuyển đổi (đăng ký, hoàn thiện hồ sơ, tạo CV, tải CV) kèm địa chỉ IP, trình duyệt và các cookie trên, để đo lường chính xác khi trình duyệt chặn pixel. Mỗi sự kiện có mã riêng để không bị đếm trùng. Chúng tôi **không** gửi hồ sơ, CV hay nội dung JD của bạn.

## 4. Rút lại đồng ý

Tắt nhóm tương ứng trong "Cài đặt cookie". Chúng tôi ngừng tải các công cụ đó ngay, xoá cookie do chúng tôi đặt và không gửi thêm sự kiện. Dữ liệu đã thu thập trước đó được xử lý theo [Chính sách bảo mật]({{site.url}}/bao-mat).

Liên hệ: {{company.dpoEmail}}
