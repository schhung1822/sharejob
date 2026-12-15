# Đăng ký theo vai trò: xác minh, khảo sát, khu quản trị

Bản đề xuất ngày 15/12/2026. **Đợt 1 (chọn vai trò và ba khu riêng) đã làm xong, chưa công bố**; các đợt 2 đến 5 chưa làm. Sửa thẳng vào file này hoặc nhắn lại chỗ cần đổi.

**Quyết định của chủ dịch vụ (15/12/2026):**

- Làm từng đợt, xong mỗi đợt chờ xác nhận mới sang đợt sau.
- Khu cộng tác viên làm tạm (đăng ký trước, xem và chia sẻ việc), phần còn lại thêm sau.
- Xác minh số điện thoại: cứ làm, nhưng **để tắt** cho tới khi kết nối được Zalo OA (đợt 4).
- Hộ kinh doanh: **được lấy CCCD** làm giấy tờ xác minh (đợt 3). Việc này đòi hỏi sửa quy tắc "không thu CCCD" trong CLAUDE.md, câu "không thu thập số CCCD" trong Chính sách bảo mật và `normalizeTaxCode`, kèm rà pháp lý, nên chưa làm trong đợt 1.
- Cộng tác viên: CCCD thu trước lần rút tiền đầu tiên (như đề xuất ở mục 2.3).

## 1. Luồng chung

Đăng nhập → đồng ý Điều khoản và Chính sách (đang có) → **chọn vai trò** → **xác minh** → **khảo sát** → khu quản trị của vai trò đó.

Cách làm đề xuất:

- **Một email là một tài khoản, có thể có nhiều vai trò.** Chọn vai trò đầu tiên khi đăng ký, thêm vai trò khác sau ở menu tài khoản. Mỗi vai trò xác minh và khảo sát riêng.
- Người đã có tài khoản: giữ là Ứng viên, không bắt làm lại. Ai đã đăng tin thì có thêm vai trò Doanh nghiệp.
- Quản trị viên không phải chọn vai trò.
- Đang dở việc trước khi đăng nhập (ví dụ bấm "Đăng tin") thì gợi ý sẵn đúng vai trò.

## 2. Xác minh

### 2.1. Ứng viên (từ 16 tuổi)

| Thứ cần xác minh | Cách làm |
|---|---|
| Email | Tự động khi đăng nhập Google |
| Số điện thoại | Mã gửi qua Zalo ZNS (đã có sẵn cho tính năng Kết nối AI) |

### 2.2. Doanh nghiệp

**Thông tin khai**

| Nhóm | Trường |
|---|---|
| Pháp lý | Mã số thuế · tên theo đăng ký kinh doanh · địa chỉ trụ sở |
| Hiển thị | Tên thương hiệu · ngành · quy mô · tỉnh/thành · website hoặc fanpage · logo (tuỳ chọn) |
| Người liên hệ | Họ tên · chức danh · email công việc · số điện thoại (xác minh bằng mã) |
| Cam kết | Được doanh nghiệp giao đăng tin · không thu tiền của ứng viên · bảo vệ dữ liệu ứng viên |

**Quản trị viên đối chiếu** (thủ công, như đang làm)

1. Mã số thuế có thật, đang hoạt động, tên và địa chỉ khớp (tra trên cổng của cơ quan thuế hoặc đăng ký doanh nghiệp).
2. Người đăng đúng là người của doanh nghiệp. Đạt **một** trong ba:
   - email công việc cùng tên miền với website;
   - quản trị viên gọi số điện thoại công khai của doanh nghiệp;
   - tải lên giấy giới thiệu có dấu.

Không bắt tải giấy đăng ký kinh doanh: một số loại giấy in cả số giấy tờ tuỳ thân của chủ, trong khi tra mã số thuế đã đủ đối chiếu.

**Trạng thái:** Chờ xác minh → Đã xác minh / Cần bổ sung / Từ chối (có lý do). Đổi mã số thuế hoặc tên pháp lý thì xác minh lại.

**Trong lúc chờ:** vào được khu doanh nghiệp và soạn tin nháp. Tin chỉ hiển thị và nhận hồ sơ sau khi đã xác minh. Tin nhập sẵn từ iconnex không bị ảnh hưởng.

**Hộ kinh doanh:** từ 01/07/2025 mã số thuế có thể chính là số CCCD 12 số của chủ hộ, và hệ thống đang từ chối số 12 chữ số. Chủ dịch vụ đã đồng ý nhận hộ kinh doanh bằng CCCD (15/12/2026): làm ở đợt 3, lưu mã hoá tách riêng, chỉ người có quyền xem được, có ô đồng ý riêng, sửa Chính sách bảo mật và rà pháp lý trước khi bật.

### 2.3. Cộng tác viên (từ 18 tuổi)

| Thứ cần xác minh | Khi nào |
|---|---|
| Email và số điện thoại | Lúc đăng ký |
| CCCD | **Đề xuất: trước lần rút tiền đầu tiên** |

Lý do chưa thu CCCD lúc đăng ký:

- Chưa có hoa hồng, rút tiền hay kho hồ sơ, nên chưa dùng CCCD vào việc gì.
- Chỉ gõ 12 con số thì không xác minh được gì. Muốn xác minh thật cần ảnh thẻ và đối chiếu khuôn mặt (eKYC), mà nhà cung cấp eKYC chưa chọn.
- Quy tắc dự án và Chính sách bảo mật đang ghi là không thu CCCD.
- Tài liệu kinh doanh của bạn cũng ghi "eKYC trước lần rút tiền đầu tiên" (03, mã F-1002).

Nếu vẫn muốn thu lúc đăng ký: lưu mã hoá tách riêng, chỉ Chủ sở hữu xem được, có ô đồng ý riêng, sửa Chính sách bảo mật và cần luật sư rà.

## 3. Khảo sát

Nguyên tắc: chủ yếu là chọn đáp án; câu không có dấu * thì bỏ qua được; không hỏi giới tính, hôn nhân, quê quán, sức khoẻ; không gửi cho AI; câu hỏi sửa được trong Admin; dữ liệu đã có trong hồ sơ thì điền sẵn.

### 3.1. Ứng viên

| # | Câu hỏi | Đáp án |
|---|---|---|
| 1* | Bạn đang ở giai đoạn nào? | Cần việc ngay · Đang xem cơ hội · Đang đi làm, cân nhắc đổi · Sinh viên tìm thực tập |
| 2* | Bạn muốn làm ngành nào? (tối đa 3) | Danh mục lĩnh vực |
| 3* | Bạn muốn làm ở đâu? (tối đa 3) | Tỉnh/thành · làm từ xa |
| 4* | Bạn có bao nhiêu kinh nghiệm? | Các mức đang dùng ở bộ lọc việc làm |
| 5 | Mức lương mong muốn? | Các mức đang dùng ở bộ lọc · thoả thuận |
| 6 | Bao giờ bạn bắt đầu được? | Ngay · Trong 1 tháng · 1-3 tháng · Chưa rõ |
| 7 | Bạn biết sharejob.vn từ đâu? | Google · Facebook · Zalo · TikTok · Bạn bè · Trường học · Cộng tác viên · Khác |

### 3.2. Doanh nghiệp

| # | Câu hỏi | Đáp án |
|---|---|---|
| 1* | Công việc của bạn ở công ty? | Chủ hoặc giám đốc · Nhân sự, tuyển dụng · Quản lý bộ phận · Khác |
| 2* | Công ty có bao nhiêu người? | 1-9 · 10-49 · 50-199 · 200-999 · Từ 1.000 |
| 3* | Đang cần tuyển nhóm nào? (tối đa 3) | Danh mục lĩnh vực |
| 4* | Cần khoảng bao nhiêu người trong 3 tháng tới? | 1-2 · 3-10 · 11-49 · Từ 50 |
| 5* | Tuyển ở đâu? | Tỉnh/thành |
| 6 | Đang tuyển bằng cách nào? (chọn nhiều) | Trang tuyển dụng · Mạng xã hội · Nhân viên giới thiệu · Công ty headhunt · Treo tin tại nhà máy, KCN · Chưa có |
| 7 | Khó nhất hiện nay là gì? | Ít hồ sơ · Hồ sơ không phù hợp · Tốn thời gian sàng lọc · Ứng viên không đến phỏng vấn hoặc không đi làm · Chi phí cao |
| 8 | Bạn quan tâm dịch vụ nào? (chọn nhiều) | Đăng tin miễn phí · Tuyển hộ, trả phí khi có người (sắp ra mắt) · Tuyển số lượng lớn cho KCN (sắp ra mắt) |

### 3.3. Cộng tác viên

| # | Câu hỏi | Đáp án |
|---|---|---|
| 1* | Bạn tham gia theo dạng nào? | Giới thiệu người quen · Tuyển dụng tự do · Công ty dịch vụ tuyển dụng |
| 2* | Chuyên ngành của bạn? (tối đa 2) | IT & Công nghệ · Tài chính - Ngân hàng - Bảo hiểm · Sales & Marketing · Sản xuất - Kỹ thuật · Vận hành - Logistics - Bán lẻ · Campus & Fresher · Quản lý cấp cao |
| 3* | Kinh nghiệm tuyển dụng? | Chưa có · Dưới 1 năm · 1-3 năm · Trên 3 năm |
| 4* | Bạn hoạt động ở đâu? | Tỉnh/thành |
| 5* | Mỗi tuần dành được bao lâu? | Dưới 5 giờ · 5-15 giờ · 15-30 giờ · Toàn thời gian |
| 6 | Bạn tìm ứng viên từ đâu? (chọn nhiều) | Bạn bè, đồng nghiệp cũ · Nhóm Zalo, Facebook · LinkedIn · Trường học, câu lạc bộ · Khu vực quanh KCN |
| 7 | Mỗi tháng giới thiệu được khoảng bao nhiêu người? | 1-5 · 6-20 · Trên 20 |
| 8 | Link hồ sơ nghề nghiệp (nếu có) | Ô nhập link |

Chưa hỏi mã người giới thiệu: hoa hồng nhiều tầng còn chờ luật sư duyệt.

## 4. Khu quản trị theo vai trò

| Vai trò | Đã có | Làm thêm | Sắp ra mắt |
|---|---|---|---|
| Ứng viên | Tạo CV · CV của tôi · Chấm CV · Hồ sơ · Việc đã ứng tuyển · Kết nối AI | Việc phù hợp theo khảo sát | Luyện phỏng vấn |
| Doanh nghiệp | Tin tuyển dụng · Hộp thư hồ sơ | Tổng quan · Thông tin và xác minh doanh nghiệp | Tuyển hộ · Nhiều thành viên · Công nợ |
| Cộng tác viên | Chưa có gì | Tổng quan · Hồ sơ cộng tác viên · Việc đang tuyển (xem và chia sẻ, chưa tính hoa hồng) | Chợ job · Gửi hồ sơ · Ví · Rank · Mạng lưới |

Cả ba đều có chung Thông báo, Tài khoản và Quyền dữ liệu.

## 5. Thứ tự làm (xong mỗi đợt chờ bạn xác nhận)

1. Chọn vai trò và ba khu quản trị riêng. **Đã làm (15/12/2026), chưa công bố.** Gồm: bảng `UserRole` và `User.activeRole`, trang `/chon-vai-tro`, khu doanh nghiệp (`/app/doanh-nghiep` và tin tuyển dụng), khu cộng tác viên tạm, thanh điều hướng và menu "Chuyển khu" theo vai trò, bộ lọc vai trò ở Admin › Ứng viên, xuất dữ liệu có vai trò, Điều khoản và Chính sách bảo mật bản nháp 1.5.0. Cộng tác viên phải tự xác nhận đủ 18 tuổi (ghi `ConsentRecord` loại `AGE_18`).
2. Khảo sát, kèm màn sửa câu hỏi và xem kết quả trong Admin.
3. Xác minh doanh nghiệp và hàng chờ duyệt.
4. Xác minh số điện thoại cho ứng viên và cộng tác viên. Có công tắc trong Admin, mặc định tắt cho tới khi gửi được mã.
5. CCCD: làm cùng phần chi trả hoa hồng.

Mỗi đợt có thu dữ liệu mới đều phải cập nhật Chính sách bảo mật và rà pháp lý.

## 6. Việc bạn cần chuẩn bị

| Việc | Thiếu thì sao |
|---|---|
| Zalo OA và mẫu ZNS mã xác minh được Zalo duyệt (hoặc chọn nhà cung cấp SMS, phải viết thêm) | Không xác minh được số điện thoại |
| Email gửi đi (SMTP hoặc Gmail) trong Admin › Kênh gửi | Không báo được doanh nghiệp đã duyệt hay cần bổ sung, không xác minh được email công việc |
| Giấy phép dịch vụ việc làm (hỏi luật sư) | Chương trình cộng tác viên có hoa hồng chưa mở được |

Hiện chỉ đăng nhập được bằng tài khoản Google. Doanh nghiệp dùng email công ty không chạy trên Google vẫn phải có Gmail để vào; muốn khác thì thêm cách đăng nhập bằng link gửi qua email.
