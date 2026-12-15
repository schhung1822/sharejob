# Đăng ký theo vai trò: xác minh, khảo sát, khu quản trị

Bản đề xuất ngày 15/12/2026. **Đợt 1 (chọn vai trò và ba khu riêng), đợt 2 (khảo sát) và đợt 3 (xác minh doanh nghiệp) đã làm xong, chưa công bố**; đợt 3 còn thiếu phần hộ kinh doanh bằng CCCD (mục 8); các đợt 4 và 5 chưa làm. Sửa thẳng vào file này hoặc nhắn lại chỗ cần đổi.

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
2. Khảo sát, kèm màn sửa câu hỏi và xem kết quả trong Admin. **Đã làm (15/12/2026), chưa công bố** - xem mục 7.
3. Xác minh doanh nghiệp và hàng chờ duyệt. **Đã làm (15/12/2026), chưa công bố** - xem mục 8. Phần hộ kinh doanh bằng CCCD **chưa làm**, chờ bạn chốt cách làm.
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

## 7. Đợt 2 (khảo sát): đã làm gì, quyết định đã chọn

**Đã làm.** Hai bảng `SurveyQuestion` (câu hỏi theo vai trò, sửa trong Admin) và `SurveyResponse` (một bản cho mỗi người và vai trò). Ba trang `/app/khao-sat`, `/app/doanh-nghiep/khao-sat`, `/app/cong-tac-vien/khao-sat`; chọn vai trò xong được đưa sang khảo sát, bấm "Để sau" thì banner nhắc ở trang đầu khu. Trang "Việc phù hợp" (`/app/viec-phu-hop`) gợi ý việc theo ngành, nơi làm, kinh nghiệm, lương của ứng viên. Admin › Khảo sát (quyền `surveys.view`, `surveys.manage`): thêm, sửa, tắt, đổi thứ tự, xoá câu hỏi và xem kết quả tổng hợp. Cài đặt ở Admin › Cài đặt › Khảo sát. Mẫu câu hỏi ở mục 3 được seed khi bảng còn trống (`pnpm db:seed`).

**Quyết định (theo rà pháp lý và rà giao diện 15/12/2026):**

- **Có thể bỏ qua.** Nút "Để sau" ghi trạng thái bỏ qua; câu có dấu * chỉ bắt buộc khi người dùng chọn lưu. Banner nhắc hiện ở mỗi lần vào trang đầu khu cho tới khi trả lời xong (chưa có nút "không nhắc nữa").
- **Đồng ý bằng ô tích riêng, không tích sẵn.** Nút Lưu khoá cho tới khi tích. Nội dung đồng ý (lời giải thích, câu đồng ý, bộ câu hỏi đang bật) được băm SHA-256; mã băm lưu trong `ConsentRecord` (`SURVEY_RESPONSE`, `refId` = vai trò + mã bản trả lời). Máy chủ dựng lại mã băm từ DB và từ chối nếu khác bản người dùng đã đọc. Admin sửa câu hỏi hoặc lời giải thích thì lần sau người dùng phải đồng ý lại. Rút đồng ý (xoá câu trả lời ở Quyền dữ liệu, từng vai trò riêng) ghi thêm bản `granted=false`.
- **Cổng phiên bản.** Khảo sát chỉ mở khi Chính sách bảo mật đã công bố từ 1.5.0 (`SURVEY_MIN_DOC_VERSION`), vì bản 1.5.0 là bản nói về khảo sát. Chưa đủ thì trang hiện "Khảo sát chưa mở", không chuyển hướng, không nhắc, máy chủ từ chối lưu. **Công bố 1.5.0 ở Admin › Chính sách trước khi mở khảo sát** (vai trò cộng tác viên cũng bị cổng cùng phiên bản này).
- **Thống kê có ngưỡng.** Nhóm ít hơn `survey.minGroupSize` người (mặc định 5, từ 3 đến 100) thì Admin chỉ thấy dấu ẩn, kể cả từng đáp án có 1 đến k-1 người chọn; chỉ đếm tài khoản đang hoạt động.
- **Đường dẫn hồ sơ nghề nghiệp** (chỉ vai trò cộng tác viên): luôn tuỳ chọn; lưu mã hoá (`linksEnc`), bỏ tham số và phần `#`, chặn địa chỉ IP, `localhost`, tên miền nội bộ và các trang chia sẻ tệp (Google Drive, Dropbox, OneDrive, Mega...); không vào thống kê, không có màn hình nào của quản trị viên đọc được. Tắt hoặc xoá câu hỏi này thì xoá luôn các đường dẫn đã lưu.
- **Chủ đề cấm.** Nhãn và gợi ý câu hỏi không được hỏi giới tính, hôn nhân, quê quán, tôn giáo, sức khoẻ, tuổi, ngoại hình, tiền án, tài khoản ngân hàng, số giấy tờ (`findForbiddenTopic`; Admin bị chặn khi lưu).
- **Sửa câu hỏi đã có:** không đổi kiểu và nguồn đáp án (cần đổi thì tạo câu mới). Đổi nghĩa thì bật "xoá câu trả lời cũ" (có hộp xác nhận); sửa chữ cho rõ thì để tắt. Mọi thao tác ghi `AuditLog` (nhãn cũ và mới, có xoá câu trả lời hay không), không ghi nội dung câu trả lời.
- **Không dùng câu trả lời để gửi tin hay chọn người nhận chiến dịch, không gửi cho AI, MCP, nhà tuyển dụng** (có test chặn: `tests/unit/survey-isolation.test.ts`). Câu trả lời có trong bản xuất dữ liệu cá nhân.
- Khi ứng viên có hồ sơ CV, các câu về ngành và kinh nghiệm được điền sẵn từ hồ sơ (người dùng xem và sửa trước khi lưu; hồ sơ CV không bị đổi).

**Chưa làm, chờ bạn quyết:**

- Nút "không nhắc nữa" hoặc ẩn banner vài ngày (hiện nhắc mãi tới khi trả lời xong).
- Câu "Bạn biết sharejob.vn từ đâu?" của ứng viên trùng với dữ liệu nguồn truy cập; cân nhắc bỏ.
- Thời hạn lưu đường dẫn hồ sơ của cộng tác viên (người rà pháp lý gợi ý khoảng 12 tháng, cấu hình được).
- Thao tác của quản trị viên xoá câu trả lời của một người khi họ gửi yêu cầu quyền dữ liệu (hiện người dùng tự xoá ở Quyền dữ liệu).
- Lời giải thích trên form đang viết cứng trong mã (`SURVEY_NOTICE`), chưa sửa được trong Admin; mã băm giúp truy vết nhưng muốn sửa phải sửa mã.
- Luật sư rà bản 1.5.0 (mục khảo sát), kể cả việc báo tin cho cộng tác viên đăng ký trước là tin giao dịch hay quảng cáo.

## 8. Đợt 3 (xác minh doanh nghiệp): đã làm gì, quyết định đã chọn

**Đã làm.** Hồ sơ xác minh nằm ở bảng `Employer` (thêm trạng thái, cách xác nhận, địa chỉ trụ sở và người liên hệ mã hoá, website, ngành, quy mô, tỉnh/thành). Người đăng vào **Doanh nghiệp › Xác minh doanh nghiệp** (`/app/doanh-nghiep/xac-minh`) để lưu nháp và gửi hồ sơ; quản trị viên xử lý ở **Admin › Xác minh doanh nghiệp** (`/admin/doanh-nghiep`): danh sách theo trạng thái, bấm một hồ sơ để đối chiếu rồi xác minh, yêu cầu bổ sung hoặc từ chối ngay trong hộp. Ba email giao dịch báo kết quả (`employer_verified`, `employer_needs_info`, `employer_rejected`, sửa ở Admin › Mẫu tin). Nút xác minh riêng trong từng tin đã bỏ: chỉ còn một nơi xử lý. Văn bản đã sửa: Chính sách bảo mật 1.5.0, Điều khoản 1.5.0 (mục 4b.10), Chính sách gửi tin 1.3.0 - đều là bản nháp, chưa công bố.

**Quyết định (theo rà pháp lý và rà giao diện 15/12/2026):**

- **Duyệt tin cần doanh nghiệp đã xác minh** khi công tắc `jobs.requireVerifiedEmployer` bật (mặc định bật, Admin › Cài đặt › Tin tuyển dụng). Tin đã hiển thị không bị ẩn khi doanh nghiệp mất xác minh. Tin đang chờ duyệt của doanh nghiệp chưa xác minh sẽ chưa duyệt được; hộp duyệt tin ghi rõ lý do và dẫn tới hồ sơ.
- **Một hành động xử lý duy nhất** (`reviewEmployerAction`). Chỉ áp dụng khi hồ sơ chưa đổi kể từ lúc người duyệt mở; không xử lý hồ sơ của tài khoản đã yêu cầu xoá. "Yêu cầu bổ sung" và "Từ chối" đều gỡ xác minh và gửi lời nhắn qua email; hộp xác nhận nói rõ doanh nghiệp sẽ không còn xem được bao nhiêu hồ sơ ứng viên.
- **Chỉ hai cách xác nhận: email cùng tên miền với website, gọi số điện thoại công khai của doanh nghiệp.** Bỏ "giấy giới thiệu có dấu": giấy này hay in số CCCD của người được giới thiệu và nhận ngoài hệ thống thì không kiểm soát được nơi lưu. Giá trị `LETTER` còn trong enum nhưng không dùng. Hướng dẫn trong hộp: chỉ gọi số lấy từ nguồn công khai, chỉ nêu tên và chức danh người đăng, không ghi âm. "Email cùng tên miền" chỉ là đối chiếu thông tin do người đăng tự khai, chưa chứng minh họ kiểm soát hộp thư; hộp có thêm cảnh báo khi mã số thuế trùng ở hồ sơ khác.
- **Người liên hệ có thể là người khác**, nên có cam kết thứ tư: "người liên hệ là tôi, hoặc người đó đã đồng ý để tôi cung cấp thông tin của họ". Bốn ô tích không tích sẵn, mỗi lần gửi là một lần cam kết mới. Căn cứ xử lý là hợp đồng với người đăng tin (Điều khoản 4b.10); ô tích là bằng chứng cam kết, không phải căn cứ thứ hai. Người liên hệ không phải người đăng gửi yêu cầu xem, sửa, xoá tới đầu mối bảo vệ dữ liệu.
- **Bằng chứng cam kết kiểm chứng được:** form gửi kèm mã băm của nội dung đã hiển thị, máy chủ từ chối nếu khác bản hiện hành (như khảo sát và ứng tuyển); `ConsentRecord` `EMPLOYER_COMMITMENT` ghi mã băm, phiên bản Chính sách bảo mật và mã doanh nghiệp (`refId`); xoá doanh nghiệp đã gửi thì ghi thêm bản ghi rút (`granted = false`); bản tải dữ liệu có đủ `refId` và mã băm.
- **Cổng phiên bản:** hồ sơ chỉ nhận khi cả Chính sách bảo mật và Điều khoản đã công bố từ 1.5.0 (`EMPLOYER_MIN_DOC_VERSION`). Chưa đủ thì trang hiện "Xác minh chưa mở", không có form, máy chủ từ chối lưu.
- **Nhật ký kiểm toán không có mã băm của MST hay tên pháp lý** (bản đầu có, bỏ vì MST có cấu trúc và tên tra được công khai nên băm trần dò ngược được, và nhật ký giữ sau khi xoá tài khoản). Nhật ký `employer.verify` chỉ ghi cách xác nhận; `employer.needs_info` và `employer.rejected` chỉ ghi trạng thái từ → đến. Thông tin đã đối chiếu nằm ngay ở hồ sơ, và đổi MST hay tên pháp lý là mất xác minh.
- **Đổi mã số thuế hoặc tên pháp lý thì phải xác minh lại**, kể cả đổi từ form đăng tin. Doanh nghiệp đã xác minh chỉ sửa thông tin hiển thị hoặc liên hệ thì bấm "Lưu thay đổi", không phải cam kết lại. Tên công ty không đổi được sau khi tạo.
- **Quyền xem của quản trị viên:** vai trò chỉ có quyền xem tin tuyển dụng thấy bản che (họ tên và địa chỉ ẩn, email và số điện thoại che một phần); xem đủ cần quyền xem dữ liệu cá nhân. Link "Mở hồ sơ doanh nghiệp" từ tin của doanh nghiệp chưa gửi hồ sơ được thay bằng dòng giải thích.
- **Thời hạn lưu:** hồ sơ không có tin nào và người đăng không lưu lại trong `jobs.retentionDays` ngày (tính theo lần lưu của người đăng, kể cả bản nháp; việc quản trị viên xử lý không kéo dài thời hạn) bị xoá trong `dailyMaintenance`.
- **Số điện thoại người liên hệ** là tuỳ chọn, chưa xác minh bằng OTP, chỉ để liên hệ làm rõ hồ sơ; không dùng làm bằng chứng xác minh. Chưa bỏ hẳn vì đợt 4 (xác minh số điện thoại) sẽ dùng.
- **Không dùng hồ sơ xác minh để gửi tin quảng cáo, chọn người nhận chiến dịch, gửi AI hay MCP** (có test chặn: `tests/unit/employer-isolation.test.ts`).

**Chưa làm, chờ bạn quyết:**

- **Hộ kinh doanh xác minh bằng CCCD.** Chưa làm vì đụng quy tắc "không thu CCCD" (CLAUDE.md mục 7, Chính sách bảo mật) và `normalizeTaxCode` đang từ chối mã số thuế 12 số (trùng số CCCD). Cần bạn chốt: lưu số hay chỉ đối chiếu rồi xoá; đồng ý riêng; xoá sau khi xử lý; băm có khoá (HMAC) thay vì băm trần; sửa các quy tắc trên; luật sư rà. Chưa có hộ kinh doanh thì dùng mã số thuế 10 hoặc 13 số như doanh nghiệp.
- **Chứng minh quyền kiểm soát hộp thư:** gửi mã hoặc link vào email liên hệ trước khi cho chọn cách "email cùng tên miền". Cần có kênh gửi email.
- Lời nhắn của quản trị viên (`verifyNote`) đang lưu dạng chữ thường; mã hoá thì phải sửa chỗ đọc ở hồ sơ, email và hàng chờ. Lời nhắn còn nằm tạm trong hàng đợi gửi email.
- Ghi nhật ký khi quản trị viên mở xem dữ liệu cá nhân của hồ sơ (hiện cả 20 hồ sơ của một trang được giải mã và truyền xuống trình duyệt); bắt nhập lại 2FA khi xác minh.
- Thời hạn lưu nhật ký kiểm toán nói chung (cả dự án chưa có bước xoá `AuditLog`), và email báo trước khi hồ sơ không dùng bị xoá.
- Bản ghi cam kết chỉ lưu mã băm, không lưu bản văn; muốn chứng minh nội dung cũ phải tìm lại chuỗi trong lịch sử mã.
- Trang Quyền dữ liệu chưa có đường dẫn riêng tới hồ sơ doanh nghiệp (hiện nằm ở Chính sách bảo mật mục 8 và Doanh nghiệp › Xác minh doanh nghiệp).
- Giao diện: skeleton riêng cho hai trang mới, nút quay lại danh sách trên điện thoại, `helpKey` cho hai mục menu mới, số hồ sơ chờ không hiện khi menu Admin thu về icon (lỗi chung của khung, có từ trước).
- Luật sư rà ba văn bản 1.5.0, 1.5.0, 1.3.0, kể cả: người liên hệ là bên thứ ba có phải được thông báo trực tiếp không (chưa tìm thấy điều khoản NĐ 356/2025 rõ ràng), cuộc gọi xác minh nằm ngoài NĐ 91/2020, và bản dự thảo nghị định thay thế NĐ 91/2020.
- **Việc cần làm khi triển khai:** công bố Chính sách bảo mật 1.5.0, Điều khoản 1.5.0 và Chính sách gửi tin 1.3.0 ở Admin › Chính sách (xác minh doanh nghiệp chỉ mở sau đó); chạy `pnpm db:seed` (thêm 3 mẫu email, tạo bản nháp văn bản) rồi khởi động lại `pnpm dev`; cấu hình kênh gửi email để người đăng nhận được kết quả.
