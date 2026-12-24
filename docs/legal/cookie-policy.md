---
type: cookie
version: 1.4.0
summary: Bản 1.4.0 thêm cookie aicv_invite, chỉ đặt khi bạn bấm Ứng tuyển trên một lời mời riêng của cộng tác viên. Còn lại như bản 1.3.0: Bản 1.3.0 nêu rõ Google Analytics 4 có thể được gắn trực tiếp (không chỉ qua Google Tag Manager) và liệt kê đủ các sự kiện gửi cho Google, Meta, TikTok khi bạn đồng ý cookie tương ứng, thêm hai sự kiện mới là nộp hồ sơ ứng tuyển và gửi tin tuyển dụng (chỉ tên sự kiện, mã sự kiện và địa chỉ trang, không gửi hồ sơ, CV hay nội dung tin). Còn lại như bản 1.2.0: Bản 1.2.0 nêu thêm mục lưu trên trình duyệt cho biết bạn đã xem thông báo hệ thống nào. Còn lại như bản 1.1.0: Bản 1.1.0 thêm cookie aicv_ref nhớ link giới thiệu của cộng tác viên khi bạn mở link đó.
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
| aicv_invite | Chỉ đặt khi bạn bấm Ứng tuyển trên một lời mời riêng của cộng tác viên: nhớ mã lời mời theo từng tin để trang nộp hồ sơ hiện đúng nhận xét và câu đồng ý. Không chứa thông tin của bạn | Tối đa 14 ngày |
| Lưu trữ trình duyệt (localStorage) | Sáng/tối, thu gọn thanh bên, giảm trong suốt, lựa chọn cookie, mã các thông báo hệ thống đã xem. Không gửi về máy chủ | Đến khi bạn xoá |

## 2. Phân tích (chỉ khi bạn đồng ý)

| Cookie | Bên đặt | Mục đích | Thời hạn |
|---|---|---|---|
| aicv_vid | Chúng tôi | Mã ngẫu nhiên để nhận biết lượt quay lại | 13 tháng |
| aicv_sid | Chúng tôi | Gom các lượt xem thành một phiên | 30 phút kể từ lần hoạt động cuối |
| _ga, _ga_* và cookie khác do Google Analytics 4 hoặc Google Tag Manager đặt | Google | Thống kê truy cập và đếm các sự kiện nêu bên dưới (Google Consent Mode v2: mặc định từ chối) | Theo chính sách của Google, thường tối đa 13 tháng |

Khi bạn đồng ý nhóm này, trình duyệt của bạn tải công cụ của Google (Google Analytics 4 gắn trực tiếp hoặc qua Google Tag Manager) và gửi cho Google địa chỉ từng trang bạn xem (gồm cả phần tham số trên địa chỉ, ví dụ từ khoá bạn tìm ở trang việc làm), thông tin trình duyệt, địa chỉ IP và tên các sự kiện: đăng ký, hoàn thiện hồ sơ, gửi JD để tạo CV, tạo CV, tải CV, nộp hồ sơ ứng tuyển, gửi tin tuyển dụng. Mỗi sự kiện chỉ gồm tên và một mã ngẫu nhiên; chúng tôi **không** gửi cho Google hồ sơ, CV, nội dung JD, nội dung tin hay thông tin tài khoản của bạn. Khi gắn Google Analytics 4 trực tiếp, chúng tôi tắt các tín hiệu quảng cáo của Google (Google Signals, cá nhân hoá quảng cáo) và không đo khu quản trị cũng như trang huỷ đăng ký nhận tin.

Khi bạn **chưa** đồng ý, chúng tôi vẫn đếm lượt xem trang một cách ẩn danh: không đặt cookie, không lưu địa chỉ IP, mã đếm được tạo lại mỗi ngày nên không thể theo dõi bạn qua nhiều ngày và không gắn với tài khoản.

## 3. Quảng cáo (chỉ khi bạn đồng ý)

| Cookie | Bên đặt | Mục đích | Thời hạn |
|---|---|---|---|
| _fbp, _fbc | Meta (Facebook) | Đo lường hiệu quả quảng cáo qua Meta Pixel và Conversions API | Tối đa 90 ngày |
| _ttp, _tt_enable_cookie | TikTok | Đo lường hiệu quả quảng cáo qua TikTok Pixel và Events API | Tối đa 13 tháng |

Khi bạn đồng ý nhóm này, máy chủ của chúng tôi cũng gửi trực tiếp cho Meta/TikTok các sự kiện chuyển đổi (đăng ký, hoàn thiện hồ sơ, gửi JD để tạo CV, tạo CV, tải CV, nộp hồ sơ ứng tuyển, gửi tin tuyển dụng) kèm địa chỉ IP, trình duyệt, địa chỉ trang nơi sự kiện xảy ra và các cookie trên, để đo lường chính xác khi trình duyệt chặn pixel. Mỗi sự kiện có mã riêng để không bị đếm trùng. Chúng tôi **không** gửi hồ sơ, CV, nội dung JD, lời nhắn, câu trả lời sàng lọc hay nội dung tin của bạn.

Pixel trên trình duyệt cũng gửi cho Meta/TikTok địa chỉ từng trang bạn xem trên {{site.name}}, gồm các tin tuyển dụng bạn mở; trang huỷ đăng ký nhận tin và khu quản trị không được gửi.

Riêng hai sự kiện nộp hồ sơ ứng tuyển và gửi tin tuyển dụng:

- Chỉ mang tên sự kiện, mã sự kiện và địa chỉ của trang danh sách chung, không mang đường dẫn của tin, và **không bao giờ** kèm email hay số điện thoại đã mã hoá.
- Vì pixel gửi địa chỉ từng trang bạn xem (gồm trang nộp hồ sơ của một tin), Meta/TikTok vẫn có thể suy ra bạn nộp hồ sơ cho tin nào.
- Nếu bạn đã chọn cookie trước khi bản này có hiệu lực, hai sự kiện này chỉ được gửi sau khi bạn chọn lại: hộp cookie hiện lại một lần để hỏi bạn.

## 4. Rút lại đồng ý

Tắt nhóm tương ứng trong "Cài đặt cookie". Chúng tôi ngừng tải các công cụ đó ngay, xoá cookie do chúng tôi đặt và không gửi thêm sự kiện. Dữ liệu đã thu thập trước đó được xử lý theo [Chính sách bảo mật]({{site.url}}/bao-mat).

Liên hệ: {{company.dpoEmail}}
