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
