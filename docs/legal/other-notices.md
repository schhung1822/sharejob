# Các văn bản và nội dung giao diện pháp lý khác

Mỗi mục dưới đây là một `LegalDocument` hoặc một chuỗi giao diện quản lý trong Admin › Chính sách.

---

## A. Chính sách cookie (`type: cookie`)

**Chính sách cookie** · Phiên bản {{doc.version}} · Hiệu lực từ {{doc.effectiveAt}}

Cookie là tệp nhỏ lưu trên trình duyệt của bạn. Chúng tôi dùng:

| Loại | Mục đích | Mặc định |
|---|---|---|
| Cần thiết | Đăng nhập, bảo mật (chống CSRF), ghi nhớ lựa chọn cookie | Luôn bật |
| Tuỳ chọn giao diện | Ghi nhớ sáng/tối, thu gọn sidebar, giảm trong suốt (lưu trên trình duyệt) | Luôn bật, không gửi về máy chủ |
| Phân tích | Thống kê tổng hợp lượt truy cập để cải thiện dịch vụ | **Chỉ bật khi bạn đồng ý** |

Chúng tôi không dùng cookie quảng cáo hay theo dõi hành vi của bên thứ ba. Bạn đổi lựa chọn bất cứ lúc nào tại chân trang › "Cài đặt cookie".

---

## B. Thông báo sử dụng AI (`type: ai_notice`)

Hiển thị ngắn tại bước "Tạo CV" và đầy đủ tại {{site.url}}/chinh-sach-ai.

**Ngắn:** "Bước này dùng AI để phân tích JD và gợi ý cách trình bày. AI không nhận thông tin cá nhân của bạn và không thêm kinh nghiệm bạn không có. Bạn nhớ kiểm tra CV trước khi nộp."

**Đầy đủ:**
1. AI làm gì: đọc JD (đã che thông tin liên hệ), xác định tiêu chí tuyển dụng, từ khoá, thứ tự mục, câu khung và gợi ý màu sắc/bố cục.
2. AI không làm gì: không nhận họ tên, email, số điện thoại, trường học, kinh nghiệm hay bất kỳ dữ liệu hồ sơ nào; không viết thêm thành tích; không quyết định thay bạn.
3. Ai quyết định: bạn. Mọi đề xuất đều xem trước, sửa, bỏ được.
4. Giới hạn: đề xuất có thể chưa chính xác. Báo lỗi qua nút "Báo lỗi nội dung".
5. Nhà cung cấp AI hiện dùng: {{ai.providerList}}.

Nhãn trong giao diện xem trước CV: badge "Được hỗ trợ bởi AI" cạnh các phần do AI đề xuất (thứ tự mục, câu tóm tắt, màu).

---

## C. Đồng ý nhận tin & huỷ đăng ký (`type: marketing_consent`)

**Nhãn ô tích (tuỳ chọn, không tích sẵn):**
"Tôi đồng ý nhận email và tin nhắn Zalo (ZNS) về cơ hội việc làm, mẹo viết CV và tính năng mới từ {{company.name}}. Tôi có thể huỷ bất cứ lúc nào."

**Nội dung chi tiết:**
- Kênh: email tới địa chỉ bạn cung cấp; tin ZNS tới số điện thoại trong hồ sơ.
- Tần suất: tối đa {{messaging.maxMarketingPerWeek}} tin/tuần; chỉ gửi từ {{messaging.windowStart}} đến {{messaging.windowEnd}} hằng ngày.
- Huỷ: bấm "Huỷ đăng ký" trong email, chọn "Từ chối nhận tin" trên Zalo OA, hoặc tắt tại **Tài khoản › Thông báo**. Chúng tôi ngừng gửi chậm nhất trong 24 giờ.
- Tin giao dịch (CV đã sẵn sàng, bảo mật tài khoản, thay đổi điều khoản) vẫn được gửi vì cần thiết cho dịch vụ.

**Chân email marketing (bắt buộc):**
"Bạn nhận email này vì đã đồng ý nhận tin từ {{site.name}}. [Huỷ đăng ký]({{unsubscribeUrl}}) · [Quản lý thông báo]({{site.url}}/tai-khoan/thong-bao) · {{company.name}} · {{company.address}}"

---

## D. Màn hình đồng ý khi đăng ký

Hiển thị sau khi xác thực Google, **trước** khi tạo tài khoản.

> **Hoàn tất đăng ký**
> Bạn đang đăng ký bằng {{googleEmail}}.
>
> ☐ Tôi đã đọc và đồng ý với [Điều khoản dịch vụ](/dieu-khoan) và [Chính sách bảo mật](/bao-mat), bao gồm việc xử lý dữ liệu hồ sơ của tôi để tạo CV. *(bắt buộc)*
>
> ☐ Tôi xác nhận tôi từ đủ 16 tuổi. *(bắt buộc)*
>
> ☐ Tôi đồng ý nhận email và tin nhắn Zalo (ZNS) về cơ hội việc làm, mẹo viết CV và tính năng mới. Tôi có thể huỷ bất cứ lúc nào. *(tuỳ chọn)*
>
> [Tạo tài khoản] (vô hiệu đến khi tích đủ ô bắt buộc) · [Huỷ]

Quy tắc:
- Không ô nào tích sẵn. Không gộp ô marketing vào ô bắt buộc.
- Link mở văn bản đúng phiên bản đang hiển thị (dialog hoặc tab mới), không làm mất trạng thái form.
- Khi bấm "Tạo tài khoản": tạo `User` + 2-3 `ConsentRecord` trong một transaction.
- Bấm "Huỷ": không lưu gì ngoài nhật ký bảo mật tối thiểu; xoá phiên tạm.

## E. Màn hình đồng ý lại (khi có phiên bản trọng yếu mới)

> **Chúng tôi đã cập nhật {{docTitle}}**
> Tóm tắt thay đổi: {{changeSummary}} · [Xem toàn văn] · [So sánh với bản trước]
> ☐ Tôi đồng ý với phiên bản {{version}}.
> [Tiếp tục] · [Tải dữ liệu và xoá tài khoản]

## F. Xoá tài khoản (ứng viên tự xoá)

> **Xoá tài khoản?**
> Toàn bộ hồ sơ, CV và JD của bạn sẽ bị xoá vĩnh viễn và không khôi phục được. Bản sao lưu tự hết hạn sau {{retention.backupDays}} ngày. Chúng tôi giữ bằng chứng đồng ý ở dạng đã tách danh tính theo quy định.
> Bạn nên [tải dữ liệu về] trước.
> Nhập **XOA TAI KHOAN** để xác nhận: [______]
> [Xoá tài khoản] (nút nguy hiểm) · [Huỷ]

Sau khi gửi: email xác nhận đã nhận yêu cầu (trong 2 ngày làm việc - thực tế gửi ngay), email hoàn tất khi xoá xong (≤ 20 ngày, mục tiêu trong 24 giờ).
