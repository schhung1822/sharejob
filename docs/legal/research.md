# Nghiên cứu pháp lý - AI-CV (cập nhật 05/11/2026)

> Tài liệu kỹ thuật phục vụ xây dựng sản phẩm, **không phải tư vấn pháp lý**. Trước khi công bố chính sách, cần luật sư hành nghề tại Việt Nam rà soát và đối chiếu văn bản gốc trên Cơ sở dữ liệu quốc gia về pháp luật (vbpl.moj.gov.vn) / Công báo.

## 1. Văn bản áp dụng

| Văn bản | Hiệu lực | Liên quan tới AI-CV |
|---|---|---|
| **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** | 01/01/2026 | Khung chính: sự đồng ý, quyền chủ thể dữ liệu, nghĩa vụ bên kiểm soát/xử lý, chuyển dữ liệu ra nước ngoài, chế tài |
| **Nghị định 356/2025/NĐ-CP** hướng dẫn Luật BVDLCN (thay thế NĐ 13/2023) | 01/01/2026 | Chi tiết: hình thức đồng ý, danh mục dữ liệu nhạy cảm, thời hạn xử lý yêu cầu, hồ sơ đánh giá tác động, nhân sự bảo vệ dữ liệu, miễn trừ DN nhỏ |
| **Luật Trí tuệ nhân tạo số 134/2025/QH15** | 01/03/2026 | Minh bạch khi cung cấp tính năng AI, gắn nhãn nội dung do AI tạo, cấm thao túng/lừa dối, cấm thu thập dữ liệu trái luật cho AI; giai đoạn chuyển tiếp 12-18 tháng cho hệ thống có sẵn |
| **Luật An ninh mạng số 116/2025/QH15** (hợp nhất Luật ANM 2018 + Luật ATTTM 2015) | 01/07/2026 | Bảo đảm an toàn hệ thống thông tin, lưu nhật ký, phối hợp cơ quan chức năng, xử lý sự cố |
| **Luật Thương mại điện tử số 122/2025/QH15** | 01/07/2026 (cần đối chiếu) | Nếu sau này thu phí/bán gói dịch vụ trên website: nghĩa vụ công khai thông tin, điều khoản giao dịch, có thể phải thông báo/đăng ký website với Bộ Công Thương |
| **Luật Giao dịch điện tử số 20/2023/QH15** | 01/07/2024 | Giá trị pháp lý của việc đồng ý bằng thao tác điện tử (tích ô, bấm nút), lưu trữ chứng cứ điện tử |
| **Luật Bảo vệ quyền lợi người tiêu dùng số 19/2023/QH15** + NĐ 55/2024 | 01/07/2024 | Hợp đồng theo mẫu / điều kiện giao dịch chung phải công khai, rõ ràng; không được có điều khoản loại trừ trách nhiệm bất hợp lý; bảo vệ thông tin người tiêu dùng |
| **Nghị định 91/2020/NĐ-CP** chống tin nhắn rác, thư điện tử rác, cuộc gọi rác | 01/10/2020 | Chỉ gửi email/tin quảng cáo khi có đồng ý trước; phải có cơ chế từ chối dễ dàng; danh sách không quảng cáo; khung giờ và tần suất. Bộ Công an đang dự thảo NĐ thay thế (09/2026) - theo dõi |
| **Bộ luật Dân sự 2015** | - | Giao kết hợp đồng (điều khoản dịch vụ), quyền về hình ảnh, đời tư |
| Chính sách bên thứ ba: **Google API Services User Data Policy** (Limited Use), **Zalo ZNS** (duyệt template, phân loại tin, chất lượng OA) | - | Đăng nhập Google, gửi email qua Gmail API, gửi ZNS |

## 2. Điểm chính rút ra (NĐ 356/2025 theo tóm tắt của EY, PwC)

**Sự đồng ý**
- Phải *rõ ràng và kiểm chứng được*; bên kiểm soát lưu bằng chứng thời điểm và phạm vi đồng ý.
- Cấm đồng ý mặc định (ô tích sẵn) và câu hỏi mập mờ giữa đồng ý/từ chối.
- Hình thức chấp nhận: website/ứng dụng có cơ chế kỹ thuật ghi nhận đồng ý, email, cuộc gọi ghi âm.
- → Sản phẩm: ô tích **bắt buộc, không tích sẵn** cho Điều khoản + Bảo mật; ô **riêng, tuỳ chọn** cho marketing; `ConsentRecord` lưu phiên bản + hash nội dung + thời điểm + IP + user agent.

**Dữ liệu nhạy cảm** (danh mục theo NĐ 356): dữ liệu theo dõi hành vi; dữ liệu sử dụng dịch vụ viễn thông/mạng xã hội/dịch vụ trực tuyến; tình trạng sức khoẻ; tên đăng nhập + mật khẩu tài khoản định danh điện tử; ảnh CCCD/CMND; tài khoản ngân hàng, thẻ, lịch sử giao dịch.
- → Không thu thập các loại này trong hồ sơ. Không làm tracking hành vi quảng cáo bên thứ ba. Phân tích sử dụng chỉ ở mức tổng hợp, ẩn danh. Cookie analytics chỉ bật khi người dùng đồng ý.

**Quyền chủ thể dữ liệu - thời hạn**

| Quyền | Phản hồi | Thực hiện | Có bên xử lý khác | Gia hạn |
|---|---|---|---|---|
| Rút đồng ý, hạn chế, phản đối | 2 ngày làm việc | 15 ngày | 20 ngày | 1 lần ≤ 15 ngày |
| Xem/sửa, cung cấp dữ liệu | 2 ngày làm việc | 10 ngày | 15 ngày | 1 lần ≤ 10 ngày |
| Xoá dữ liệu | 2 ngày làm việc | 20 ngày | 30 ngày | 1 lần ≤ 20 ngày |

- → Tự phục vụ ngay trong ứng dụng (xem/sửa/tải/xoá tức thì) + hàng chờ admin có đồng hồ SLA cho yêu cầu cần xử lý thủ công.

**Hồ sơ đánh giá tác động xử lý dữ liệu (DPIA) & chuyển dữ liệu ra nước ngoài (CTIA)**
- Mẫu 09, 10 NĐ 356; nộp Cục A05 - Bộ Công an, thẩm định trước; cập nhật định kỳ 6 tháng khi đổi mục đích/bên tham gia, trong 10 ngày khi tái cơ cấu/đổi nhà cung cấp dịch vụ BVDL/đổi ngành nghề.
- **Miễn trừ**: hộ kinh doanh, DN siêu nhỏ miễn hoàn toàn; DN nhỏ và DN khởi nghiệp miễn 5 năm từ 01/01/2026. **Không miễn** nếu: kinh doanh dịch vụ xử lý dữ liệu, xử lý trực tiếp dữ liệu nhạy cảm, hoặc tổng số chủ thể đạt **≥ 100.000**.
- → Admin dashboard hiển thị số chủ thể dữ liệu tích luỹ và cảnh báo khi tiến gần 100.000. Nếu máy chủ/kho lưu trữ đặt ngoài Việt Nam → coi là chuyển dữ liệu ra nước ngoài; ưu tiên hosting tại Việt Nam để đơn giản hoá. Kiến trúc "không gửi PII lên AI" giúp nhà cung cấp AI nước ngoài **không** nhận dữ liệu cá nhân của ứng viên. Ngoại lệ (từ bản 2.2.0): chữ trên trang web do người đăng tin dán để AI viết nháp có thể còn tên riêng hoặc thông tin của bên thứ ba dù đã bỏ các dòng liên hệ - cần luật sư kết luận có phải chuyển dữ liệu xuyên biên giới và có phải nộp hồ sơ đánh giá tác động không (câu hỏi Q3 trong rà pháp lý 22/12/2026).

**Nhân sự bảo vệ dữ liệu**: chỉ định bộ phận/nhân sự (nội bộ hoặc thuê ngoài) đạt tiêu chuẩn NĐ 356 khi hết miễn trừ. Chính sách bảo mật vẫn nên nêu đầu mối liên hệ về dữ liệu ngay từ đầu.

**Vi phạm dữ liệu**: thông báo Cục A05; lưu hồ sơ sự cố tối thiểu 5 năm sau khắc phục. → Quy trình ứng phó sự cố trong `docs/legal/incident-response.md` (cần bổ sung khi có hạ tầng).

**Chế tài** (Luật 91/2025, theo tóm tắt công khai): phạt tối đa 5% doanh thu năm trước với vi phạm chuyển dữ liệu xuyên biên giới; tối đa 10 lần khoản thu từ mua bán dữ liệu trái phép; vi phạm khác tối đa 3 tỷ đồng (tổ chức). Cần đối chiếu văn bản gốc.

## 3. Luật AI 134/2025 - áp dụng

- Hệ thống là công cụ hỗ trợ soạn CV cho chính người dùng, không ra quyết định tuyển dụng → khả năng cao thuộc mức rủi ro thấp/trung bình; theo dõi văn bản hướng dẫn phân loại (Chỉ thị 06/CT-TTg 2026 yêu cầu ban hành hướng dẫn).
- Nghĩa vụ áp dụng ngay: thông báo rõ tính năng dùng AI; nhãn "Nội dung được hỗ trợ bởi AI" trong giao diện xem trước; không thao túng; con người (ứng viên) có quyền kiểm soát, sửa, quyết định cuối cùng; có kênh báo lỗi nội dung AI.
- Văn bản text trong CV do người dùng tải về là nội dung của chính người dùng, dựa trên dữ liệu họ cung cấp - không gắn watermark vào PDF (ảnh hưởng ATS), nhưng có thể thêm metadata PDF `Producer` và thông báo khi tải.

## 4. Gửi email / ZNS

- NĐ 91/2020: đồng ý trước cho quảng cáo; từ chối dễ dàng (link huỷ, trả lời "STOP"); không gửi tiếp sau khi từ chối; tôn trọng danh sách không quảng cáo; nhãn quảng cáo theo hướng dẫn; khung giờ gửi tin nhắn quảng cáo (áp dụng cho tin nhắn; áp dụng tương tự cho ZNS marketing làm thực hành tốt).
- Tin giao dịch (thông báo CV đã tạo xong, xác nhận yêu cầu quyền dữ liệu, cảnh báo bảo mật) là nghĩa vụ phục vụ hợp đồng, không cần đồng ý marketing.
- Zalo ZNS: template phải được Zalo duyệt, phân loại giao dịch / chăm sóc khách hàng / hậu mãi; Zalo điều chỉnh hạn mức theo chất lượng gửi; nội dung không trái thuần phong mỹ tục. Đối chiếu tài liệu chính thức tại developers.zalo.me trước khi tích hợp.
- Gmail API: scope `gmail.send` là scope nhạy cảm → ứng dụng OAuth cần Google xác minh nếu dùng tài khoản ngoài tổ chức; với tài khoản Google Workspace nội bộ (app "Internal") thì không cần. Tuân thủ Limited Use: dữ liệu Google chỉ dùng cho tính năng đã công bố.
- Đăng nhập Google cho ứng viên: chỉ scope `openid email profile`.

## 5. Yêu cầu sản phẩm suy ra (checklist)

- [ ] Trang công khai: Điều khoản dịch vụ, Chính sách bảo mật, Chính sách cookie, Thông báo sử dụng AI, Chính sách gửi tin & huỷ đăng ký, Thông tin liên hệ & pháp nhân.
- [ ] Footer mọi trang có link các văn bản trên + tên pháp nhân, MST, địa chỉ, email liên hệ dữ liệu.
- [ ] Đăng ký: Google → màn hình đồng ý (ô bắt buộc không tích sẵn + ô marketing tuỳ chọn + xác nhận ≥ 16 tuổi) → tạo tài khoản. Không tạo `User` trước khi đồng ý (giữ phiên tạm).
- [ ] Banner cookie: chỉ cookie cần thiết mặc định; analytics opt-in.
- [ ] Trang "Quyền dữ liệu của tôi" + hàng chờ admin có SLA.
- [ ] `LegalDocument` có phiên bản, đồng ý lại khi thay đổi trọng yếu, thông báo trước ≥ 7 ngày (khuyến nghị) qua email giao dịch.
- [ ] Đếm số chủ thể dữ liệu, cảnh báo ngưỡng 100.000.
- [ ] Nhãn AI + nút "Báo lỗi nội dung".
- [ ] Suppression list, List-Unsubscribe one-click, khung giờ & tần suất.
- [ ] Nhật ký kiểm toán, mã hoá PII, sao lưu có thời hạn, quy trình sự cố.

## 6. Nguồn tham khảo

- Nghị định 356/2025/NĐ-CP - Thư viện pháp luật: https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Nghi-dinh-356-2025-ND-CP-huong-dan-Luat-Bao-ve-du-lieu-ca-nhan-687428.aspx
- EY - Nghị định 356/2025/NĐ-CP: https://www.ey.com/vi_vn/technical/tax/tax-and-law-updates/nghi-dinh-so-356-2025-nd-cp-quy-dinh-chi-tiet-mot-so-dieu-va-bien-phap-thi-hanh-luat-bao-ve-du-lieu-ca-nhan
- PwC - Quy định mới về bảo vệ dữ liệu cá nhân (01/2026): https://www.pwc.com/vn/vn/publications/legal-news-brief/20260128-new-rules-personal-data-protection.html
- LuatVietnam - Luật BVDLCN 2025: https://luatvietnam.vn/dan-su/tai-toan-van-luat-bao-ve-du-lieu-ca-nhan-2025-pdf-word-568-103646-article.html
- Luật Trí tuệ nhân tạo 2025 số 134/2025/QH15: https://thuvienphapluat.vn/van-ban/Cong-nghe-thong-tin/Luat-Tri-tue-nhan-tao-2025-so-134-2025-QH15-679013.aspx
- Apolat Legal - Luật AI 2025: https://apolatlegal.com/vi/laws/luat-tri-tue-nhan-tao-2025-so-134-2025-qh15/
- Apolat Legal - Luật An ninh mạng 2025: https://apolatlegal.com/vi/laws/luat-an-ninh-mang-2025-so-116-2025-qh15/
- EY - Luật An ninh mạng 2025: https://www.ey.com/vi_vn/technical/tax/tax-and-law-updates/luat-an-ninh-mang-2025-cua-viet-nam-cac-diem-chinh-va-yeu-cau-tuan-thu
- Nghị định 91/2020/NĐ-CP: https://www.qtsc.com.vn/uploads/files/2020/09/07/91_2020_ND-CP.pdf
- Google API Services User Data Policy: https://developers.google.com/terms/api-services-user-data-policy
- Zalo ZNS (tài liệu nhà phát triển): https://developers.zalo.me/

## 7. Cần làm rõ với chủ dự án

1. Tên pháp nhân, MST, địa chỉ, người đại diện, email/điện thoại đầu mối bảo vệ dữ liệu.
2. Quy mô doanh nghiệp (siêu nhỏ/nhỏ/khởi nghiệp?) để xác định miễn trừ DPIA/CTIA.
3. Vị trí máy chủ và kho lưu trữ (trong/ngoài Việt Nam).
4. Có thu phí không (ảnh hưởng Luật TMĐT, điều khoản thanh toán/hoàn tiền).
5. Có chia sẻ hồ sơ ứng viên cho nhà tuyển dụng không (hiện **không** - nếu có cần consent riêng).

## Bổ sung 09/11/2026 - tính năng Kết nối AI (MCP)

- **NĐ 142/2026/NĐ-CP** (hướng dẫn Luật AI, hiệu lực 01/05/2026), Điều 18: thông báo và gắn nhãn nội dung do AI tạo/chỉnh sửa. Nội dung người dùng tự tạo bằng ứng dụng AI của họ cho mục đích cá nhân không thuộc diện "cung cấp ra công cộng"; tri thức tuyển dụng do AI hỗ trợ soạn và cung cấp cho mọi người dùng nên ghi chú "Biên soạn với hỗ trợ của AI" kèm ngày duyệt.
- **QĐ 33/2026/QĐ-TTg** (danh mục hệ thống AI rủi ro cao, hiệu lực 15/08/2026): 6 lĩnh vực (giáo dục, dân tộc - tôn giáo, y tế, ngân hàng, tố tụng, giao thông) - **không có tuyển dụng/việc làm**; nhận định rủi ro thấp/trung bình giữ nguyên.
- **Luật 91/2025 Điều 19**: các trường hợp xử lý không cần đồng ý là danh sách đóng; không có căn cứ "lợi ích chính đáng" chung như GDPR. Xác minh SĐT dùng **sự đồng ý riêng** (ConsentType `PHONE_VERIFICATION`, ô không tích sẵn). Các dòng cũ trong Chính sách bảo mật mục 3 còn dùng "lợi ích chính đáng" cần luật sư chọn lại căn cứ.
- **NĐ 356/2025, danh mục dữ liệu nhạy cảm mục 11** ("dữ liệu theo dõi hành vi và hoạt động sử dụng dịch vụ... trên không gian mạng"): nhật ký sử dụng MCP theo người dùng có thể thuộc nhóm này → giữ ngắn (mặc định 30, tối đa 90 ngày), hạn chế người xem. Ảnh hưởng tới điều kiện miễn trừ DPIA/CTIA của doanh nghiệp nhỏ - cần luật sư kết luận.
- **Thông tin về doanh nghiệp có thật** (BLDS 2015 Điều 34 áp dụng tương ứng cho pháp nhân; Luật SHTT về sưu tập dữ liệu và trích dẫn; BLLĐ 2019 cấm tiêu chí phân biệt đối xử): chỉ đăng thông tin có nguồn kiểm chứng, ghi "thông tin tham khảo, không phải thông tin chính thức", có kênh yêu cầu đính chính/gỡ (ToS 4a), không chép nguyên văn, không tiêu chí phân biệt đối xử.
- **Luật ANM 116/2025**: chưa có nghị định hướng dẫn số tháng lưu nhật ký truy cập; hệ thống hiện chỉ lưu IP đã băm cho MCP - cần quyết định có chủ đích khi có hướng dẫn.

## Bổ sung 24/12/2026 - kênh Tuyển hộ của cộng tác viên (câu hỏi cho luật sư)

- **Giữ nhận xét trước khi người được mời đồng ý.** Cộng tác viên viết nhận xét về một người chưa có mặt trên hệ thống. Hiện dựa vào cam kết của cộng tác viên (người đó đã đồng ý để viết và gửi), không yêu cầu tên hay liên hệ, xoá ngay khi người đó từ chối. Cần kết luận căn cứ này có đủ không; phương án thay thế là chỉ viết nhận xét sau khi người được mời bấm đồng ý.
- **Một ô đồng ý cho nhiều mục đích** (nhà tuyển dụng đọc nhận xét, sharejob.vn duyệt, cộng tác viên theo dõi, tính hoa hồng): có cần tách ô không.
- **Cộng tác viên còn thấy tên và lý do của người không trúng tuyển trong bao lâu** (Luật 91/2025 Điều 25 về dữ liệu tuyển dụng). Hiện theo thời hạn lưu hồ sơ ứng tuyển.
- **Hồ sơ chờ duyệt chưa có hạn tối đa tự chuyển**: hiện nhắc người duyệt mỗi ngày và ứng viên luôn bấm "Nộp trực tiếp" được.
- **Giấy phép dịch vụ việc làm** (Luật Việc làm 74/2025 Điều 27-28): hoạt động tuyển hộ thu phí doanh nghiệp có thuộc diện phải cấp phép không, và cơ chế thông báo thay cấp phép từ 01/03/2027 theo Luật 52/2026/QH16 (tra từ nguồn thứ cấp, chưa đối chiếu nguyên văn).

## Bổ sung 25/12/2026 - tính năng bổ sung cho tuyển hộ (câu hỏi cho luật sư)

- **Bảo hành và người thay thế** (Điều khoản 4e.2): "bảo hành" dịch vụ tuyển dụng có kéo theo nghĩa vụ hoàn tiền không; điều kiện "không hoàn đợt đã qua" và "không cam kết tìm được người" có đứng vững không.
- **Doanh nghiệp đã tích câu đồng ý cũ** (không nhắc bảo hành) có cần xác nhận lại khi 4e.2 đổi không, văn bản nào được ưu tiên.
- **Nhắc doanh nghiệp khi hồ sơ chờ lâu**: hiện chỉ dùng email tài khoản và số công khai vì người liên hệ trong hồ sơ xác minh chỉ đồng ý cho việc xác minh. Có được dùng người liên hệ theo căn cứ hợp đồng không, hay phải xin đồng ý lại.
- **Trang công ty của hộ kinh doanh mang tên cá nhân**: đồng ý hiển thị công khai nội dung tin có đủ cho một trang tổng hợp được công cụ tìm kiếm lập chỉ mục không.
- **Đổi số ngày giữ hạng** khi có cộng tác viên đang được giữ hạng: báo trước bao lâu, có áp dụng ngay cho người đó không.

## Bổ sung 25/12/2026 - trang giới thiệu công ty (câu hỏi cho luật sư)

- **Người trong ảnh**: doanh nghiệp cam kết người nhận ra được trong ảnh đã đồng ý. Cam kết này có đủ làm căn cứ để chúng tôi hiển thị công khai không, có phải lưu bằng chứng đồng ý của từng người không (Bộ luật Dân sự 2015 Điều 32, Luật BVDLCN 91/2025).
- **Vai trò**: với ảnh nhân viên của doanh nghiệp, chúng tôi là bên kiểm soát, bên xử lý hay cả hai.
- **Yêu cầu gỡ ảnh** từ người không có tài khoản: thời hạn xử lý và cách xác nhận người yêu cầu là người trong ảnh mà không thu thêm giấy tờ.
- **Nội dung quảng bá** (văn hoá, phúc lợi) có bị coi là quảng cáo không; duyệt trang có làm phát sinh trách nhiệm của chúng tôi với nội dung sai không.
- **Hộ kinh doanh mang tên cá nhân**: trang giới thiệu được công cụ tìm kiếm lập chỉ mục có cần câu đồng ý riêng nêu rõ tên cá nhân không.
- **Nhân viên đã nghỉ việc** còn trong ảnh: doanh nghiệp có phải gỡ khi chấm dứt hợp đồng không (Luật 91/2025 Điều 25), chúng tôi có phải nhắc rà định kỳ không.
- **Thù lao**: ảnh nhân viên trên trang quảng bá tuyển dụng có phải dùng "vì mục đích thương mại" theo BLDS Điều 32 không, câu cam kết có cần nêu đã thoả thuận không.
- **Tuổi người trong ảnh**: hiện chỉ cấm ảnh trẻ em. Người 16-17 tuổi (thực tập sinh, học nghề) có cần người đại diện đồng ý không, hay nên cấm ảnh người dưới 18.
- **Trách nhiệm nền tảng**: trang do người dùng soạn, có duyệt trước, có làm sharejob.vn thuộc diện phải thông báo hoặc cấp phép theo NĐ 147/2024 hay Luật TMĐT 2025 không; có áp dụng thời hạn gỡ 24 giờ theo yêu cầu của cơ quan có thẩm quyền không.
- **Lưu bằng chứng nội dung đã duyệt**: hệ thống không giữ bản chụp trang cũ (bản mới ghi đè, xoá là mất). Có phải giữ để giải quyết khiếu nại không, bao lâu, và dung hoà với nghĩa vụ xoá thế nào.
- **Theo dõi dữ liệu đã công khai** (Luật 91/2025 Điều 16): mức nào là đủ với ảnh trên trang được công cụ tìm kiếm lập chỉ mục.
- Các điều luật trong mục này đọc từ nguồn thứ cấp, **chưa đối chiếu nguyên văn**.

## Bổ sung 30/12/2026 - theo dõi việc và email báo việc mới cho cộng tác viên (câu hỏi cho luật sư)

Phần email báo việc có công tắc riêng, **mặc định tắt** (`collaborator.jobAlertEmailEnabled`), chờ trả lời các câu dưới đây.

- **Email báo việc có phải "thư điện tử quảng cáo"** theo NĐ 91/2020 Điều 3 khoản 1 không (thư giới thiệu việc để cộng tác viên nhận hoa hồng). Hệ thống đang làm theo hướng thận trọng: chỉ gửi khi người nhận tự tích ô đồng ý riêng, có nhãn ở đầu tiêu đề, cuối thư nêu lý do nhận, thông tin pháp nhân và liên kết tắt không cần đăng nhập (kèm header tắt một chạm), tối đa một thư mỗi ngày trong khung giờ gửi tin. Nếu không phải quảng cáo thì nhãn có bỏ được không; nếu phải thì trang tắt bấm một nút (không đăng nhập) có đạt "chức năng từ chối" của Điều 20 không, và dạng nhãn chính xác là gì.
- **Huỷ nhận tin giới thiệu có phải ngừng cả email báo việc không** (Điều 20 nêu quyền từ chối tất cả). Hiện: huỷ nhận email SAU khi bật báo việc thì ngừng gửi báo việc; tự bật báo việc SAU khi đã huỷ tin giới thiệu được coi là đồng ý mới, riêng cho mục này. Cách xử lý này có đứng vững không.
- **Căn cứ "thực hiện thoả thuận"** cho tiêu chí theo dõi và việc đã lưu (Điều khoản 4d.11) có đủ theo Luật 91/2025 không. Câu này cũng đang treo với Việc đã lưu của ứng viên.
- **Tiêu chí theo dõi và việc đã lưu** có thuộc "dữ liệu về hoạt động trên không gian mạng" (nhóm nhạy cảm theo NĐ 356/2025) không; đáp án ảnh hưởng tới hồ sơ đánh giá tác động.
- **Bằng chứng đồng ý** chỉ lưu mã băm của câu đã tích (không lưu nguyên văn và tên pháp nhân lúc đó) có đủ "kiểm chứng được" không.
- **Tên công ty của nhà tuyển dụng nằm trong email gửi cộng tác viên**: có cần nêu ở Điều khoản 4d.7 hoặc 4e không.
- **Nghị định thay thế NĐ 91/2020**: tới 30/12/2026 mới thấy dự thảo của Bộ Công an (09/2026), coi cả "thư phục vụ kinh doanh" gửi sai quy định là thư rác. Cần tra lại ngay trước khi bật email.
- **Hình thức thư quảng cáo theo NĐ 91/2020** (lượt rà lần hai, đọc từ nguồn thứ cấp): yêu cầu chung ở Điều 17, nhãn `[QC]` hoặc `[AD]` ở Điều 18, thông tin người quảng cáo (tên, điện thoại, email, địa chỉ, trang web, đặt trước phần từ chối) ở Điều 19, chức năng từ chối ở Điều 20. Email báo việc đã làm: nhãn luôn có, thông tin người gửi đứng trước phần từ chối, có link tắt riêng mục này và link từ chối mọi email giới thiệu. **Chưa làm, cần luật sư chốt có bắt buộc không** (thư chiến dịch cũng đang thiếu): từ chối bằng cách trả lời email hoặc gọi điện (Điều 20 khoản 2-3), thư xác nhận đã nhận yêu cầu từ chối (Điều 20 khoản 4), số điện thoại trong chân thư của thư chiến dịch.
- **Huỷ nhận email sau khi bật báo việc**: hệ thống tắt hẳn mục email báo việc ở lượt gửi kế tiếp và ghi bản rút đồng ý kênh `system` (không có IP); bật lại tin giới thiệu không bật lại báo việc. Hỏi luật sư: ghi nhận như vậy có đủ là bằng chứng rút đồng ý không.
- **Chưa có xử lý thư dội và khiếu nại thư rác** (không có webhook): danh sách không liên hệ hiện chỉ gồm người tự huỷ và người yêu cầu không liên hệ khi xoá tài khoản. Văn bản đã bỏ câu hứa chặn thư dội; nên làm trước khi gửi số lượng lớn.
- **Thân mẫu email báo việc** quản trị viên sửa được ở Admin › Mẫu tin, trong khi câu đồng ý chỉ nêu "tên việc và tên công ty": chủ dịch vụ quyết có khoá thân mẫu không.
- Số điều của NĐ 91/2020 trong mục này lấy từ nguồn thứ cấp, **chưa đối chiếu nguyên văn**.

## Bổ sung 30/12/2026 - nhãn "Thường phản hồi trong X ngày" của nhà tuyển dụng (đặc tả F-205; câu hỏi cho luật sư và chủ dịch vụ)

Công tắc `jobs.responseBadgeEnabled` **mặc định tắt**. Mã đã làm theo lượt rà: không hiện với hộ kinh doanh và tin nhận hồ sơ thay, ẩn được từng doanh nghiệp (Admin › Xác minh doanh nghiệp), số liệu ra ngoài đã làm tròn (ngày, tỉ lệ tới 10%, số hồ sơ theo bậc), sàn 5 hồ sơ (mặc định 10), nhãn chỉ có khi ít nhất hai phần ba hồ sơ đã được phản hồi, chỉ tính hồ sơ nộp từ 19/12/2026, chỉ mở khi đã công bố Điều khoản từ 2.9.0 và Chính sách bảo mật từ 2.11.0.

- **Hộ kinh doanh mang tên cá nhân**: số liệu phản hồi có phải dữ liệu cá nhân của chủ hộ không (Luật 91/2025 Điều 2 khoản 1). Hiện đã loại hộ kinh doanh khỏi nhãn; nếu muốn có nhãn cho họ thì cần đồng ý riêng của chính chủ hộ.
- **Ngưỡng khử nhận dạng** (Điều 2 khoản 11): sàn 5 hồ sơ cộng với làm tròn có đủ để coi số tổng hợp là không giúp xác định một ứng viên không. Mã chưa đếm số người nộp khác nhau (một người nộp nhiều tin cùng công ty vẫn tính nhiều hồ sơ).
- **Sàn công bố số đo về một doanh nghiệp**: có thuộc Luật Cạnh tranh 2018 Điều 45 khoản 3 (thông tin không trung thực về doanh nghiệp) khi sàn cũng có dịch vụ nhận hồ sơ thay mà tin của mình không mang nhãn; Luật BVQLNTD 2023 Điều 10, 39 và Luật Quảng cáo có áp dụng không.
- **Doanh nghiệp chưa đồng ý bản Điều khoản có câu mới** (tài khoản không đăng nhập lại) vẫn có thể bị hiện số liệu: có nên chỉ hiện cho công ty mà chủ tài khoản đã đồng ý bản 2.9.0 trở lên không. Mã chưa lọc theo điều này.
- **Báo trước khi bật**: Điều khoản mục 10 hứa báo thay đổi quan trọng ít nhất 7 ngày. Chưa có email báo cho người đăng tin; chủ dịch vụ cần gửi trước khi bật công tắc. Kỳ 90 ngày gồm cả hành vi trước ngày báo: có nên chỉ tính hồ sơ nộp sau ngày báo không.
- **Thời hạn xử lý yêu cầu ẩn / đính chính**: Điều khoản mới chỉ ghi "có thể ẩn trong lúc xem xét", chưa cam kết số ngày (lượt rà đề xuất tạm ẩn trong 1 ngày làm việc, trả lời trong 5 ngày làm việc như mục 4a). Chủ dịch vụ quyết con số.
- **Đồng hồ vẫn chạy** khi doanh nghiệp không trả lời được vì phía sàn: công tắc `jobs.applicationViewEnabled` tắt, doanh nghiệp bị thu hồi xác minh, hoặc chưa đồng ý lại văn bản mới. Mã chưa trừ các khoảng này.
- **Câu loại trừ** "không phải cam kết cho hồ sơ của bạn" và giới hạn trách nhiệm ở Điều khoản mục 9 có phủ số liệu do chính sàn tính không.
- Nếu sau này dùng số liệu để xếp hạng hoặc lọc tin thì phải công khai tiêu chí ưu tiên hiển thị.
- Các điều luật trong mục này đọc từ nguồn thứ cấp, **chưa đối chiếu nguyên văn**.

## Bổ sung 30/12/2026 - Kho ứng viên (đặc tả F-306; câu hỏi cho luật sư và chủ dịch vụ)

Công tắc `talentPool.enabled` **mặc định tắt**. Đã làm: ô đồng ý riêng không tích sẵn (câu `talentPoolConsentText`, lưu mã băm, máy chủ dựng lại và từ chối nếu khác), đồng ý có thời hạn (`talentPool.maxMonths`, mặc định 12 tháng) và tự xoá khi hết hạn, rời kho bất cứ lúc nào kể cả khi tính năng đóng, chỉ nhân sự có quyền `talentpool.view` mở được hồ sơ, mỗi lần xem họ tên và liên hệ ghi nhật ký trước khi giải mã (đọc phần nghề nghiệp ghi nhật ký nội bộ riêng, xem mục hai bước bên dưới) và có hạn mức ngày, không xuất danh sách, không dùng AI, không chuyển cho nhà tuyển dụng hay cộng tác viên.

- **Một ô đồng ý cho hai việc** (lưu vào kho để nhân sự xem + nhân sự liên hệ qua email / điện thoại): Luật 91/2025 yêu cầu đồng ý theo từng mục đích. Hai việc này có phải tách thành hai ô không.
- **Nhân sự gọi điện / gửi email giới thiệu việc** cho người trong kho có phải "quảng cáo" theo NĐ 91/2020 (cuộc gọi quảng cáo, thư điện tử quảng cáo) không. Hiện coi là liên hệ theo đúng đồng ý của người nhận, làm tay ngoài hệ thống, không qua chiến dịch; hệ thống chưa ghi lại lần liên hệ và chưa đối chiếu danh sách Không quảng cáo (DoNotCall) hay việc người dùng đã huỷ nhận tin giới thiệu.
- **Giấy phép dịch vụ việc làm (phải có kết luận trước khi bật)**: nhân sự của sàn chủ động tìm ứng viên và giới thiệu việc là "tư vấn, giới thiệu việc làm". Lượt rà 30/12/2026 dẫn Luật Việc làm 74/2025 Điều 27 (khoản 1, khoản 4: làm theo phương thức thương mại điện tử chỉ doanh nghiệp có giấy phép), Điều 28, và nghị định hướng dẫn có vẻ là NĐ 352/2025/NĐ-CP (hiệu lực 01/01/2026) thay cho NĐ 23/2021 - tất cả đọc từ bản đăng lại hoặc đoạn trích tìm kiếm, **chưa đối chiếu nguyên văn**. Câu hỏi này rõ hơn so với trang tin thụ động và đang treo chung với tuyển hộ.
- **Thời hạn 12 tháng** và hạn mức mở 50 hồ sơ mỗi người mỗi ngày là số do đội kỹ thuật chọn; chủ dịch vụ chốt. Có nên gửi email nhắc trước khi hết hạn không (hiện chỉ nhắc trên trang).
- **Bằng chứng đồng ý** chỉ lưu mã băm của câu đã tích cùng phiên bản văn bản, không lưu nguyên văn và tên pháp nhân lúc đó (cùng câu hỏi đang treo ở các tính năng khác).
- **Hồ sơ trong kho là bản đang lưu**, thay đổi theo lần sửa của ứng viên: câu đồng ý đã nói rõ. Có cần hỏi lại khi ứng viên thêm loại dữ liệu mới vào hồ sơ không.
- **Hồ sơ đánh giá tác động** xử lý dữ liệu cá nhân có phải cập nhật cho mục đích mới này không; hồ sơ CV có thể chứa dữ liệu của người thứ ba (người tham chiếu) do ứng viên tự gõ.
- **Thông tin nhân sự ghi lại ngoài hệ thống** sau khi mở hồ sơ (ghi chú, bảng tính): văn bản hứa xoá khi được yêu cầu, cần quy trình nội bộ; chưa có cách kỹ thuật ngăn chép tay.
- **Hai ô đồng ý còn lại của đặc tả** (nhận gợi ý việc qua Zalo, cho cộng tác viên liên hệ) **chưa làm**: cần Zalo OA và quyết định của chủ dịch vụ; không mở kho cho cộng tác viên hay nhà tuyển dụng khi chưa hỏi.
- Các điều luật trong mục này đọc từ nguồn thứ cấp, **chưa đối chiếu nguyên văn**.
- **Xem hồ sơ theo hai bước (chủ dịch vụ yêu cầu 30/12/2026).** Chuyên viên đọc phần nghề nghiệp trước (không họ tên, email, số điện thoại, liên kết; mỗi lần đọc ghi một dòng nhật ký kiểm toán nội bộ `talentpool.profile.preview`, không hiện cho ứng viên; hạn mức chống quét 10 × hạn mức xem liên hệ, đếm trên nhật ký đó; email, số điện thoại, đường dẫn trong chữ tự gõ được che bằng `scrubContactText`), bấm thêm một nút mới thấy họ tên và liên hệ (ghi `TalentPoolAccess` + nhật ký, tính hạn mức, ứng viên thấy số lần). Điều khoản mục 1.6 và Chính sách bảo mật mục 2, 3, 5, 7, 8 đã sửa theo. Câu đồng ý của ứng viên không đổi vì vẫn chỉ nói chuyên viên "xem và liên hệ" và các mục xem ở bước một đều nằm trong câu. Câu hỏi cho luật sư: (1) phần nghề nghiệp (tên công ty, trường, mốc thời gian) vẫn đủ để nhận ra người, cách trình bày "liên hệ của bạn đã được xem N lần" (không đếm lần đọc) có đủ minh bạch không; (2) Luật 91/2025 có giữ nghĩa vụ ghi và lưu nhật ký hệ thống của quá trình xử lý như NĐ 13/2023 không (lượt rà chỉ đọc được NĐ 356/2025 Điều 4, 7, 8, 9 qua bản đăng lại, chưa đối chiếu bản gốc); (3) quy trình nội bộ cấm chuyên viên tự tra danh tính ứng viên bằng nguồn khác sau khi đọc phần nghề nghiệp (màn hình đã có câu nhắc). Chủ dịch vụ cần chốt hệ số 10 của hạn mức đọc.
- **Bổ sung sau lượt rà 30/12/2026.** Đã sửa trong mã: câu đồng ý liệt kê đủ các mục màn quản trị hiển thị (thêm lĩnh vực, ngoại ngữ, chứng chỉ; có test so trường trả ra với câu), nhật ký mở hồ sơ ghi cùng giao dịch và không nuốt lỗi, hạn mức ngày đếm trên nhật ký kiểm toán sau khi khoá hàng của người mở, mốc thời gian trong danh sách chỉ tới ngày, rời kho được ở trang đồng ý lại văn bản và ở dòng Kho ứng viên của Quyền dữ liệu, quản trị viên có `candidates.edit` đưa một người ra khỏi kho theo yêu cầu (Admin › Người dùng › Thao tác).
- **Liên hệ thủ công**: nếu bị coi là quảng cáo thì NĐ 91/2020 Điều 13 áp dụng (không gọi số trong danh sách Không quảng cáo, 1 cuộc / 24 giờ, khung giờ, tên định danh). Trước khi có kết luận, quy trình nội bộ nên giữ: liên hệ từng người, giờ hành chính, dừng khi bị từ chối (hộp mở hồ sơ đã nhắc). Hệ thống **chưa** báo cho chuyên viên khi người đó đã huỷ nhận tin giới thiệu hoặc nằm trong danh sách không liên hệ, và chưa ghi lại lần liên hệ.
- **Luật 91/2025 Điều 25 khoản 1 điểm c** (xoá dữ liệu người dự tuyển khi không tuyển) có áp cho sàn trung gian không.
- **Xoá nhật ký mở xem khi ứng viên rời kho**: sau đó không còn gì nối "ai đã xem" với người đó nếu họ khiếu nại (nhật ký kiểm toán chỉ còn mã của mục đã xoá). Giữ hay xoá.
- **Đổi tên pháp nhân**: lần đồng ý cũ vẫn hiệu lực (mã không so mã băm hiện hành với mã đã lưu). Có cần bắt đồng ý lại không.
- **Người 16-17 tuổi** có được tham gia kho không; mã không chặn và kho cố ý không đọc năm sinh.
- **Mở hồ sơ không đòi mã 2FA** (khác xem số CCCD, tài khoản ngân hàng; giống xem CV của tin nhận hồ sơ thay): chủ dịch vụ quyết.
- **Người chưa đồng ý lại văn bản mới** vẫn nằm trong kho và hồ sơ vẫn mở được cho tới khi họ rời hoặc hết hạn (đồng ý của kho ghi phiên bản riêng): có nên tạm ẩn không.

## Ảnh đại diện của tài khoản (30/12/2026)

Chủ dịch vụ yêu cầu: mặc định hiện ảnh của tài khoản Google, người dùng đổi được ảnh khác. Đã rà bằng agent `legal-reviewer` (đọc luật qua nguồn thứ cấp, **chưa đối chiếu nguyên văn**).

- **Đã làm theo lượt rà**: không có ô đồng ý riêng, căn cứ ghi là thực hiện thoả thuận (Điều khoản mục 2.7 mới); cổng tải ảnh riêng xét cả Điều khoản 2.9.0 và Chính sách bảo mật 2.11.0; mục 6 của chính sách nêu Google nhận địa chỉ IP khi ảnh Google hiển thị; hộp đổi ảnh nhắc không tải ảnh giấy tờ hay ảnh có người khác và nói ảnh Google tải thẳng từ máy chủ Google; bản tải dữ liệu kèm chính ảnh đã tải.
- **Câu hỏi cho luật sư**: (1) ảnh khuôn mặt tự tải lên có bị coi là dữ liệu sinh trắc học (dữ liệu nhạy cảm) không khi hệ thống không trích đặc trưng khuôn mặt (Luật Căn cước 2023 gọi ảnh khuôn mặt là thông tin sinh trắc học; ảnh chân dung trên CV chịu cùng câu hỏi); (2) căn cứ thực hiện thoả thuận có đủ cho ảnh tự tải không; (3) ảnh nhúng tải thẳng từ máy chủ Google có tính là chuyển dữ liệu cá nhân ra nước ngoài không.
- **Chủ dịch vụ cần biết**: việc làm mới địa chỉ ảnh Google ở mỗi lần đăng nhập chạy ngay khi triển khai, trước khi bản chính sách mới được công bố (bản đang công bố đã nêu "ảnh đại diện Google" là dữ liệu thu khi đăng nhập Google; rủi ro thấp, nên công bố bản mới cùng đợt).
- **Chưa làm**: thao tác quản trị "gỡ ảnh đại diện của một người dùng" (hiện phải nhờ nhân sự kỹ thuật, Điều khoản 2.7 chỉ nêu trường hợp cơ quan có thẩm quyền yêu cầu); người dùng tự xoá riêng địa chỉ ảnh Google (hiện gửi yêu cầu tới đầu mối bảo vệ dữ liệu); khi chọn "Không dùng ảnh" địa chỉ ảnh Google vẫn được giữ và làm mới để bật lại được.
- Bản 2.11.0 / 2.9.0 được sửa tại chỗ vì chưa công bố ở đâu ngoài máy phát triển; nếu một máy chủ đã có bản nháp 2.11.0 cũ thì `pnpm db:seed` tạo bản nháp số kế tiếp, **đừng công bố bản nháp 2.11.0 cũ**.

## Điền hồ sơ từ tệp CV và phân loại hồ sơ - F-401 (30/12/2026)

Chủ dịch vụ yêu cầu: hệ thống đọc CV và phân loại ngay từ đầu để phục vụ nghiệp vụ. Đã làm bằng **quy tắc chạy trên máy chủ, không gửi gì cho nhà cung cấp AI** (nguyên tắc 1 của dự án và quyết định D-21): tệp PDF / Word / ảnh chụp được đọc trên máy chủ, tách thành bản nháp điền vào form Hồ sơ, ứng viên xem lại rồi tự lưu; tệp và chữ đọc được không lưu vào cơ sở dữ liệu hay kho tệp. Khi việc phân loại được bật, mỗi lần lưu hồ sơ hệ thống ghi nhãn cấp bậc và nhóm ứng viên; chuyên viên lọc Kho ứng viên theo nhãn.

**Đã sửa theo lượt rà pháp lý 30/12/2026** (lượt rà chỉ đọc được luật qua nguồn thứ cấp, chưa đối chiếu nguyên văn):

- Ảnh chụp CV được chuyển thành chữ bằng tesseract (OCR dùng mô hình học máy LSTM, cài sẵn, chạy trên máy chủ, không kết nối ra ngoài). Vì vậy mọi văn bản và giao diện bỏ câu "không dùng AI", thay bằng "không gửi gì cho nhà cung cấp AI" và nêu rõ OCR (Chính sách bảo mật mục 2, 3, 4; Điều khoản mục 1.7; Thông báo AI 1.5.0 mục 2).
- **Công tắc phân loại mặc định TẮT** (`cvImport.classifyEnabled`); đọc tệp để điền hồ sơ mặc định bật. Tắt phân loại thì nhãn đã ghi không hiện ở đâu và bộ lọc theo nhãn ở Kho ứng viên được ẩn.
- **Hồ sơ lưu từ trước** chỉ được ghi nhãn khi chủ hồ sơ đã đồng ý một bản Điều khoản có mục 1.7 (tài khoản đang hoạt động, còn vai trò ứng viên, chưa chọn không phân loại); văn bản nêu rõ việc ghi nhãn một lần này.
- Ứng viên **tự chọn lại cả cấp bậc và nhóm ứng viên**, và có ô **"Không phân loại hồ sơ của tôi"** (quyền phản đối): tích rồi lưu thì nhãn bị xoá và không ghi lại nữa.
- Từ nhiều nghĩa trong bộ từ nhận nhóm (bảo vệ, đóng gói, giao hàng, quản lý, bảo trì, giám sát) chỉ khớp khi chức danh BẮT ĐẦU bằng từ đó (ký hiệu `^` trong Admin), để "Kỹ sư bảo vệ rơ le" hay "Chuyên viên quản lý chất lượng" không bị gán nhầm.
- **Câu đồng ý của Kho ứng viên nay nêu nhãn cấp bậc và nhóm ứng viên** (mã băm đổi; chưa có ai tham gia kho ngoài dữ liệu mẫu nên không tăng `TALENT_POOL_SCOPE`).
- Văn bản nêu mục đích của "nhóm ứng viên" (hồ sơ hợp với nhóm việc nào, không phải đánh giá con người), nêu nhãn sai có thể khiến hồ sơ không hiện khi lọc kho, nêu việc lọc số giấy tờ / người tham chiếu theo mẫu có thể sót, và sửa câu về lưu trữ tệp ("không lưu vào cơ sở dữ liệu hay kho tệp; giữ tạm trên máy chủ trong lúc đọc; chỉ giữ bộ đếm số lần đọc").
- Màn Kho ứng viên nhắc chuyên viên không loại ai chỉ vì nhãn.

**Câu hỏi cho luật sư / chủ dịch vụ:**

- **Căn cứ xử lý của việc phân loại** đang ghi là thực hiện thoả thuận (Điều khoản mục 1.7), không có ô đồng ý riêng. Phân loại có thật sự "cần thiết để thực hiện hợp đồng" theo Luật 91/2025 (lượt rà dẫn Điều 19.1.d qua nguồn thứ cấp) không, hay phải có đồng ý riêng. Vì chưa chắc nên công tắc để tắt.
- **Phân loại tự động có phải "xử lý dữ liệu cá nhân tự động" / lập hồ sơ theo Luật 91/2025 và NĐ 356/2025 không**, có cần thông báo riêng, hồ sơ đánh giá tác động hay cập nhật hồ sơ đánh giá hiện có không. Hiện: nhãn chỉ để sắp xếp, không quyết định gì tự động, ứng viên xem, tự chọn lại, phản đối và yêu cầu nhân sự xem lại được.
- **OCR cài sẵn có phải "hệ thống trí tuệ nhân tạo" theo Luật AI 134/2025 không**, và nếu có thì thuộc mức rủi ro nào, cần ghi nhãn gì ngoài Thông báo AI mục 2.
- **Nhãn "lao động phổ thông", "kỹ thuật viên"** suy từ chức danh: có rủi ro bị coi là phân biệt đối xử hay gây bất lợi trong tiếp cận việc làm không (Bộ luật Lao động, Luật Việc làm), dù ứng viên tự chọn lại được.
- **Tệp CV và ảnh chụp có thể chứa dữ liệu nhạy cảm và dữ liệu của người thứ ba** (người tham chiếu, ảnh chân dung, số giấy tờ, sức khoẻ, tôn giáo): hệ thống bỏ dòng có dãy số giống số giấy tờ, không đọc mục người tham chiếu / liên hệ khẩn cấp, không lấy ảnh chân dung, nhưng lọc theo mẫu nên có thể sót; nội dung chỉ vào form của chính ứng viên và chỉ lưu khi họ bấm lưu (lúc đó form chặn số giấy tờ như mọi ô tự do). Ảnh chân dung nằm trong ảnh chụp CV vẫn đi qua máy chủ trong lúc OCR.
- **Hai công tắc đọc tệp mặc định bật** (chỉ chạy khi văn bản 2.9.0 / 2.11.0 đã công bố): có nên để tắt như các tính năng mới khác không.
- **Giấy phép dịch vụ việc làm**: phân loại ứng viên theo nhóm việc để chuyên viên tìm người là một bước nữa của hoạt động giới thiệu việc làm (xem câu hỏi ở mục Kho ứng viên).
- **Văn bản mới cần đối chiếu** (lượt rà nêu tên, chưa đọc nguyên văn): NĐ 142/2026/NĐ-CP (30/04/2026) và QĐ 33/2026/QĐ-TTg (30/06/2026, hiệu lực 15/08/2026) - cần luật sư xác nhận nội dung và xem có áp dụng cho việc phân loại / hệ thống AI ở đây không.
- **Chưa làm, chờ chủ dịch vụ quyết**: đọc mức lương mong muốn và nơi muốn làm việc từ tệp (đặc tả F-401 có nêu; hiện hai mục này chỉ có ở khảo sát ứng viên và Kho ứng viên, mỗi nơi có đồng ý riêng); tự tóm tắt tệp CV ứng viên nộp cho nhà tuyển dụng hay cho người duyệt hồ sơ tuyển hộ (mở rộng người xem dữ liệu); đọc PDF dạng ảnh quét; giới hạn một lượt OCR chạy cùng lúc cho mỗi tài khoản và thời gian tối đa cho một lượt nhận dạng.
- Mục này chưa đối chiếu nguyên văn luật.
