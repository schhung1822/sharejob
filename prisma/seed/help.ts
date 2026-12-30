import type { PrismaClient } from "@prisma/client";

/** Nội dung panel "Hướng dẫn" mặc định. Admin sửa trong Admin › Thông báo & hướng dẫn. */
export const HELP: Array<{ routeKey: string; title: string; content: string }> = [
  {
    routeKey: "candidate.default",
    title: "Hướng dẫn sử dụng",
    content: `- **Hồ sơ**: nhập một lần, hệ thống dùng lại cho mọi CV.
- **Tạo CV**: dán JD, chọn mẫu, kiểm tra hồ sơ, xem trước và tải PDF.
- **Quyền riêng tư**: AI chỉ đọc JD, không nhận dữ liệu cá nhân của bạn.

Phím tắt: **⌘K** tìm nhanh · **D** đổi sáng/tối.`,
  },
  {
    routeKey: "candidate.home",
    title: "Trang chủ",
    content:
      "Bắt đầu bằng cách dán JD vào ô **Mô tả công việc** rồi bấm **Phân tích JD**. Các CV gần đây hiển thị bên dưới.",
  },
  {
    routeKey: "candidate.create",
    title: "Tạo CV theo JD",
    content: `1. **Gửi JD**: dán nội dung, tải file PDF/DOCX, hoặc **ảnh chụp JD** (chọn ảnh, dán Ctrl+V hay kéo thả). Ảnh được đọc chữ tự động - bạn kiểm tra lại nội dung trước khi phân tích. Thông tin liên hệ trong JD được che tự động.
2. **Phân tích & chọn mẫu**: xem tiêu chí AI đề xuất, chọn mẫu CV và màu.
3. **Kiểm tra hồ sơ**: hệ thống cho biết JD cần gì mà hồ sơ chưa có. Bạn chỉ bổ sung điều **bạn thực sự có**.
4. **Xem trước & tải về**: chọn câu tóm tắt, chỉnh sửa trực tiếp, tải PDF.`,
  },
  {
    routeKey: "candidate.account",
    title: "Tài khoản của tôi",
    content: `Tổng quan tài khoản: thông tin hồ sơ, độ hoàn thiện, các CV đã tạo, cài đặt thông báo và lịch sử đồng ý.
- **Sửa hồ sơ** để cập nhật thông tin dùng cho mọi CV.
- **Quyền riêng tư** để tải dữ liệu hoặc xoá tài khoản.`,
  },
  {
    routeKey: "candidate.profile",
    title: "Hồ sơ của bạn",
    content: `- Mỗi dòng mô tả kinh nghiệm nên là một kết quả cụ thể bạn đã làm.
- Chỉ những gì bạn viết mới xuất hiện trong CV. Hệ thống **không viết thêm**.
- Không nhập số CCCD, thông tin sức khoẻ hay tài khoản ngân hàng.
- Không thấy trường học? Chọn "Thêm trường khác" để admin duyệt.`,
  },
  {
    routeKey: "candidate.cvs",
    title: "CV của tôi",
    content:
      "Danh sách CV đã tạo. Mở một CV để xem trước, chỉnh sửa hoặc tải lại PDF. Bạn có thể xoá CV bất cứ lúc nào.",
  },
  {
    routeKey: "candidate.privacy",
    title: "Quyền dữ liệu",
    content: `Bạn có quyền xem, tải về, sửa, rút đồng ý và xoá dữ liệu.
Chúng tôi phản hồi yêu cầu trong **2 ngày làm việc** và xoá dữ liệu trong tối đa **20 ngày** (thường ngay lập tức).`,
  },
  {
    routeKey: "candidate.notifications",
    title: "Thông báo",
    content:
      "Bật hoặc tắt việc nhận email và tin Zalo (ZNS) giới thiệu. Tin giao dịch như CV đã sẵn sàng vẫn được gửi.",
  },
  {
    routeKey: "employer.default",
    title: "Hướng dẫn cho doanh nghiệp",
    content: `- **Đăng tin**: đăng tin tuyển dụng miễn phí. Quản trị viên duyệt từng tin trước khi hiển thị; mỗi lần bạn sửa, tin quay về **Chờ duyệt**.
- **Nhận hồ sơ qua sharejob.vn**: tích ở từng tin và khai mã số thuế, tên pháp lý. Tin chỉ nhận hồ sơ sau khi quản trị viên xác minh doanh nghiệp.
- **Thống kê**: xem số hồ sơ theo từng bước của mỗi tin; tin tuyển hộ có thêm số cộng tác viên tham gia và phí theo lịch.
- **Không thu tiền của ứng viên** và không đăng tin phân biệt đối xử - tin vi phạm bị từ chối hoặc gỡ.

Phím tắt: **⌘K** tìm nhanh · **D** đổi sáng/tối.`,
  },
  {
    routeKey: "employer.page",
    title: "Trang công ty",
    content: `Trang giới thiệu công ty với ứng viên, có link riêng và hiện kèm các việc đang tuyển.

1. **Soạn**: ảnh bìa, logo, lời giới thiệu, văn hoá, phúc lợi, hình ảnh, quy trình tuyển dụng. Phần để trống thì không hiện.
2. **Lưu nháp** và **Xem trước** bất cứ lúc nào, chưa ai khác thấy.
3. **Gửi duyệt**: quản trị viên đọc rồi trang mới hiển thị. Doanh nghiệp cần được xác minh trước.
4. **Sửa sau khi duyệt**: khách vẫn thấy bản cũ cho tới khi bản mới được duyệt.

Chỉ ghi điều công ty đang áp dụng và chỉ đăng ảnh khi người trong ảnh đã đồng ý. Bạn **ngừng hiển thị** hoặc **xoá trang** ở cuối form.`,
  },
  {
    routeKey: "collaborator.default",
    title: "Hướng dẫn cho cộng tác viên",
    content: `- **Tuyển hộ**: nhận tuyển một việc, mời từng người bằng lời mời riêng kèm nhận xét, theo dõi từng vòng tuyển.
- **Chia sẻ link**: tạo link cho từng kênh; tính cho bạn khi người bấm link nộp hồ sơ và đồng ý ghi nhận.
- **Hoa hồng**: lập theo mốc khi người bạn giới thiệu đi làm; một khoản chỉ khả dụng khi đã qua mốc và doanh nghiệp đã trả phí.
- **Hạng**: lên hạng áp dụng ngay. Kết quả giảm thì bạn vẫn giữ hạng một thời gian; trang Tổng quan ghi rõ tới ngày nào.
- **Ví hoa hồng**: thêm tài khoản nhận tiền, gửi yêu cầu rút và xem các lần rút.

Chương trình chỉ chạy khi quản trị viên đã mở. Phím tắt: **⌘K** tìm nhanh · **D** đổi sáng/tối.`,
  },
  {
    routeKey: "collaborator.headhunt",
    title: "Tuyển hộ",
    content: `1. **Nhận tuyển**: việc mở cho mọi cộng tác viên, một số việc hạng cao thấy sớm hơn. Không ai được giao độc quyền.
2. **Trao đổi trước**: hỏi người phù hợp xem họ có muốn nhận lời mời không.
3. **Tạo lời mời**: viết vì sao người này hợp với việc rồi gửi link cho đúng người đó. Không ghi tên đầy đủ hay liên hệ. Lời mời hết hạn mời lại được trong 14 ngày.
4. **Ứng viên tự nộp**: họ đọc nhận xét, chọn CV và đồng ý. Bạn không tải CV thay họ.
5. **Duyệt**: tuỳ hạng, sharejob.vn đọc nhận xét trước khi chuyển hồ sơ cho nhà tuyển dụng.
6. **Theo dõi**: mục **Ứng viên của tôi** ghi từng bước, vòng và giờ phỏng vấn, cùng hoa hồng dự kiến.

**Lọc và lưu việc**: lọc theo ngành, nơi làm việc, mức hoa hồng; bấm biểu tượng dấu trang để lưu. Việc có nhãn **Ưu tiên · cần người thay thế** thì hoa hồng có thể thấp hơn, vì phí chỉ tính phần doanh nghiệp chưa tới mốc trả.

Mỗi việc có giới hạn số lời mời và hồ sơ đang chờ theo hạng. Ứng viên ngừng chia sẻ thì bạn không còn thấy hồ sơ của họ.`,
  },
  {
    routeKey: "collaborator.wallet",
    title: "Ví hoa hồng",
    content: `1. **Thêm tài khoản nhận tiền**: tài khoản ngân hàng của chính bạn. Số tài khoản lưu mã hoá, trang chỉ hiện bốn số cuối.
2. **Xác minh danh tính** (nếu được yêu cầu): nhập họ tên và số CCCD trước lần rút đầu tiên.
3. **Rút tiền**: mỗi lần rút là toàn bộ số khả dụng. Hộp xác nhận ghi rõ số rút, thuế khấu trừ và số thực nhận.
4. **Chờ chuyển khoản**: sharejob.vn chuyển khoản ở ngân hàng theo kỳ chi rồi ghi nhận; bạn nhận email khi xong.

Đang có yêu cầu chờ thì chưa đổi được tài khoản nhận tiền: huỷ yêu cầu trước. Xoá tài khoản nhận tiền thì yêu cầu đang chờ bị huỷ, khoản hoa hồng vẫn còn trong ví.`,
  },
  {
    routeKey: "admin.default",
    title: "Hướng dẫn quản trị",
    content: `- Mọi thao tác quản trị được ghi vào **Nhật ký kiểm toán**.
- Thao tác nhạy cảm (xoá ứng viên, gửi chiến dịch, sửa khoá API) cần **mã xác thực 2 bước**. Bật tại menu tài khoản › Tài khoản của tôi.
- Đăng nhập bằng **email + mật khẩu** tại \`/dang-nhap/quan-tri\`: đặt mật khẩu ở Tài khoản của tôi. Quên mật khẩu: trên máy chủ chạy \`cd /opt/ai-cv && docker compose exec web pnpm -s admin:set-password\`.
- Phím tắt: **⌘K** tìm nhanh · **D** đổi sáng/tối.`,
  },
  {
    routeKey: "admin.candidates",
    title: "Quản lý người dùng",
    content: `- Danh sách chia theo vai trò: **Ứng viên**, **Doanh nghiệp**, **Cộng tác viên**, **Quản trị viên** và người chưa chọn vai trò. Tài khoản có hai vai trò nằm ở cả hai mục.
- Tìm theo tên, email hoặc số điện thoại (tìm chính xác theo từ, vì dữ liệu được mã hoá).
- Lọc theo lĩnh vực, trường, thẻ, đồng ý nhận tin rồi **Lưu thành phân khúc** để gửi chiến dịch.
- Xoá người dùng là **vĩnh viễn**, cần mã 2FA.`,
  },
  {
    routeKey: "admin.admins",
    title: "Phân quyền quản trị",
    content: `- Mỗi người giữ **một vai trò** theo công việc: Chủ sở hữu, Quản lý vận hành, Tuyển dụng, Kế toán, Chăm sóc người dùng, Nội dung, Chỉ xem.
- Giao vai trò hẹp nhất đủ làm việc. Người kiêm nhiều việc thì dùng **Quản lý vận hành**.
- Người chốt "đã đi làm" và người chi hoa hồng là hai vai trò khác nhau. Chỉ **Chủ sở hữu** làm được cả hai.
- Chỉ **Chủ sở hữu** phân quyền, công bố chính sách, xem số CCCD và cập nhật hệ thống. Nên có ít nhất hai chủ sở hữu để không mất quyền truy cập.
- Mời và đổi vai trò cần mã 2FA. Người được đổi vai trò bị đăng xuất và nhận quyền mới khi đăng nhập lại.`,
  },
  {
    routeKey: "admin.campaigns",
    title: "Chiến dịch Email/ZNS",
    content: `- Tin **marketing** chỉ gửi người đã đồng ý, có link huỷ, trong khung giờ cho phép (Cài đặt › Gửi tin).
- Tin **giao dịch** không dùng cho quảng cáo.
- Hệ thống tự loại người đã huỷ đăng ký và vượt giới hạn tần suất.`,
  },
  {
    routeKey: "admin.ai",
    title: "Nhà cung cấp AI",
    content: `- Thứ tự: **Chính** chạy trước, lỗi thì chuyển lần lượt các **Backup** theo độ ưu tiên.
- DeepSeek, OpenAI, 9router, OpenRouter dùng loại "Tương thích OpenAI"; Claude dùng loại "Anthropic".
- Bấm **Kiểm tra** để thử kết nối. Lỗi xác thực sẽ tự tắt nhà cung cấp.`,
  },
  {
    routeKey: "admin.catalog",
    title: "Danh mục",
    content: 'Thêm, sửa, xoá lĩnh vực, trường học, kỹ năng. Mục ứng viên đề xuất ("Khác") nằm ở tab **Chờ duyệt**.',
  },
  {
    routeKey: "admin.handbook",
    title: "Cẩm nang xin việc",
    content: `- **Viết bài mới** để soạn bài. Bài lưu ở trạng thái **Bản nháp** (không hiện ở trang công khai) cho tới khi bạn bật **Hiện ở trang Cẩm nang**.
- Gõ thẳng lên bài như trong Word. Thanh công cụ có mục lớn, mục nhỏ, đậm, nghiêng, liên kết, danh sách, trích dẫn, bảng; dán từ Word hay trang web vẫn giữ định dạng. Mỗi **Mục lớn** là một dòng trong mục lục của bài.
- Bấm **Xem trước** để đọc bài như khách. **Ctrl + S** để lưu.
- **Ảnh trong bài**: bấm **Ảnh** trên thanh công cụ, kéo ảnh thả vào bài, hoặc dán bằng Ctrl + V. Bấm vào ảnh để thêm chú thích, mô tả, thay hoặc xoá. Nhận PNG, JPG, WebP; chỉ dùng ảnh bạn có quyền dùng. Ảnh không bài nào dùng sẽ tự xoá sau 30 ngày.
- **Ảnh bìa**: bấm **Đổi ảnh bìa** để tải ảnh từ máy, chọn ảnh có sẵn hoặc dùng hình vẽ.
- **Thứ tự**: dùng mũi tên lên/xuống ở danh sách. Bài đầu tiên đã đăng là bài nổi bật ở đầu trang Cẩm nang.
- **Đổi đường dẫn** của bài đã đăng sẽ làm link cũ không mở được nữa.
- Bài có dùng AI để viết hoặc viết lại thì bật **Có AI hỗ trợ viết** để trang ghi nhãn theo Luật AI 134/2025.
- Nên viết lời khuyên thực hành; không nêu số liệu thống kê hay trích dẫn khi chưa có nguồn. Không nhập số CCCD/CMND.
- **Thêm › Quản lý chủ đề** để thêm, đổi tên, sắp xếp chủ đề. Chỉ xoá được chủ đề chưa có bài.`,
  },
  {
    routeKey: "admin.partners",
    title: "Đối tác",
    content: `- Đối tác của dự án và nội dung trang của họ được khai cứng trong mã: muốn đổi chữ, logo hay thêm đối tác thì báo đội kỹ thuật.
- Gửi cho đối tác **Trang đối tác** hoặc **Link việc làm**. Người vào sharejob.vn từ hai link này rồi tạo tài khoản được hỏi có đồng ý được tính vào số liệu của đối tác không; chỉ người đồng ý mới có trong số liệu gửi đối tác.
- **Số liệu** chỉ có số lượng: đăng ký, tạo CV, nộp hồ sơ, phỏng vấn, nhận việc. Không có tên, liên hệ hay CV.
- **Báo cáo cho đối tác**: bật công tắc, bấm **Tạo link báo cáo** rồi gửi cho người phụ trách của đối tác. Ai có link đều xem được, nên đổi link hoặc thu hồi khi người phụ trách thay đổi. Cần công bố Chính sách bảo mật từ bản 2.10.0.
- Đối tác chỉ thấy số cộng dồn đến hết tháng trước, đã làm tròn theo ngưỡng ẩn ("từ 10", "dưới 5"), để không suy ra được từng người. Trang **Số liệu** cho bạn xem cả số đầy đủ lẫn đúng những gì đối tác thấy.`,
  },
  {
    routeKey: "admin.surveys",
    title: "Khảo sát",
    content: `- Mỗi vai trò (ứng viên, doanh nghiệp, cộng tác viên) có một bộ câu hỏi hiện cho người dùng ngay sau khi chọn vai trò. Chọn vai trò ở các nút phía trên danh sách.
- **Thêm câu hỏi** để tạo câu chọn một, chọn nhiều hoặc ô nhập đường dẫn. Đáp án có thể tự nhập, hoặc lấy tự động từ danh mục ngành, tỉnh/thành, mức kinh nghiệm, mức lương để khớp với bộ lọc việc làm.
- Câu **Bắt buộc** phải trả lời mới lưu được; người dùng vẫn bấm **Để sau** để bỏ qua cả khảo sát và được nhắc lại ở trang đầu khu.
- **Tắt** câu hỏi thì ẩn khỏi người dùng nhưng giữ số liệu. **Xoá** câu hỏi sẽ xoá luôn câu trả lời của câu đó.
- Kết quả chỉ là số tổng hợp theo đáp án, không có câu trả lời của từng người. Câu kiểu đường dẫn lưu mã hoá và không thống kê.
- Không hỏi giới tính, hôn nhân, quê quán, sức khoẻ hay số giấy tờ tuỳ thân. Câu trả lời không gửi cho AI.
- Ứng viên có câu hỏi nguồn ngành, nơi làm việc thì mục **Việc phù hợp** dùng chính các câu đó để gợi ý; đừng bỏ các câu này nếu muốn giữ gợi ý.`,
  },
  {
    routeKey: "admin.dsr",
    title: "Yêu cầu dữ liệu",
    content:
      "Theo NĐ 356/2025: phản hồi trong **2 ngày làm việc**; xem/sửa ≤ 10 ngày, rút đồng ý/hạn chế ≤ 15 ngày, xoá ≤ 20 ngày. Gia hạn 1 lần và ghi lý do.",
  },
  {
    routeKey: "admin.analytics",
    title: "Phân tích truy cập",
    content: `- **Người dùng/Phiên** đếm cả khách chưa đồng ý cookie ở dạng ẩn danh (mã xoay mỗi ngày), nên số người dùng của khách chưa đồng ý là ước lượng theo ngày.
- **Kênh** phân loại theo quy tắc giống GA4 (thêm Zalo, Cốc Cốc, TikTok).
- **Chuyển đổi**: Đăng ký, Hoàn thiện hồ sơ, Tạo CV, Tải CV.
- Trang quản trị không được tính vào thống kê. Dữ liệu sự kiện tự xoá sau 14 tháng.`,
  },
  {
    routeKey: "admin.sources",
    title: "Nguồn đăng ký",
    content:
      "Nguồn đăng ký (lần chạm đầu) của từng người dùng theo kênh, nguồn, chiến dịch UTM. Bấm vào một dòng để xem danh sách người dùng tương ứng.\n\nGắn UTM cho link quảng cáo: \`?utm_source=facebook&utm_medium=cpc&utm_campaign=ten-chien-dich\`.",
  },
  {
    routeKey: "admin.tracking",
    title: "Theo dõi & chuyển đổi",
    content: `- Dán **mã kết nối** của từng nền tảng vào ô tương ứng: mã trần hoặc cả đoạn mã nhúng đều được, hệ thống chỉ giữ mã định danh và tự gắn script chuẩn.
- **Google Analytics 4** gắn trực tiếp bằng mã đo lường \`G-...\`, chỉ tải khi khách đồng ý cookie Phân tích, không chạy ở khu quản trị. Chỉ bật một trong hai: GA4 trực tiếp hoặc GTM.
- **GTM** chỉ tải khi khách đồng ý cookie Phân tích hoặc Quảng cáo (Consent Mode v2).
- Sự kiện **nộp hồ sơ ứng tuyển** và **gửi tin tuyển dụng** chỉ được gửi cho Google, Meta, TikTok sau khi công bố Chính sách cookie và Chính sách bảo mật bản nêu chúng, và chỉ với người đã chọn cookie sau lúc đó; trước đó vẫn ghi vào thống kê nội bộ. Hai sự kiện này không kèm định danh đã băm.
- **Meta Pixel / TikTok Pixel** chỉ tải khi khách đồng ý cookie Quảng cáo. Conversions API và Events API gửi cùng \`event_id\` để khử trùng lặp.
- **Gửi định danh đã băm** (email, SĐT) mặc định TẮT. Chỉ bật khi Chính sách bảo mật đã nêu rõ việc chia sẻ này và đã được luật sư rà soát.
- Dùng **mã sự kiện thử** để kiểm tra trong Events Manager trước khi chạy thật.`,
  },
  {
    routeKey: "admin.googleAuth",
    title: "Đăng nhập Google",
    content: `- Nhập **Client ID** và **Client Secret** của OAuth client (loại Web application) từ Google Cloud Console.
- Dán đúng **Authorized redirect URI** hiển thị trên trang vào Google Cloud, nếu không Google báo lỗi \`redirect_uri_mismatch\`.
- Cấu hình có hiệu lực ngay, không cần khởi động lại. Client Secret được mã hoá và không hiển thị lại.
- Nếu Google lỗi và không vào được Admin: SSH vào máy chủ, chạy \`cd /opt/ai-cv && docker compose exec web pnpm -s admin:login-link\` để lấy link đăng nhập một lần.`,
  },
  {
    routeKey: "admin.update",
    title: "Cập nhật hệ thống",
    content: `Hệ thống cập nhật theo **phiên bản phát hành** (git tag dạng v1.4.0) trên GitHub (GITHUB_REPO, token classic GITHUB_TOKEN trong \`.env\`).
- **Kiểm tra cập nhật**: hiện phiên bản đang chạy, tag mới nhất và danh sách thay đổi giữa hai bản.
- **Cập nhật lên vX** (cần mã 2FA): sao lưu cơ sở dữ liệu → build bản mới trong khi bản cũ vẫn chạy → cập nhật cấu trúc dữ liệu → chuyển bản (gián đoạn 10-30 giây) → kiểm tra. Lỗi ở bất kỳ bước nào thì **tự quay về bản cũ**. Tiến độ và nhật ký hiện trực tiếp trên trang.
- **Chọn phiên bản khác**: chọn tag cũ hơn để quay lại bản trước. Cấu trúc cơ sở dữ liệu **không** được hoàn tác - cần thì khôi phục từ bản sao lưu.
- Bộ cập nhật đời cũ (trước khi hỗ trợ tag) cập nhật một lần theo nhánh GITHUB_BRANCH rồi tự nâng cấp; từ lần sau mới chọn được tag.
- Tag pre-release (VD v2.0.0-rc.1) không hiện ở đây; cài thử bằng SSH: \`sudo bash /opt/ai-cv/deploy/update.sh v2.0.0-rc.1\`.
- Bản sao lưu DB nằm trong \`/opt/ai-cv/backups\` (giữ 10 bản gần nhất).
- Domain ra trang dự án khác (VD n8n): SSH vào máy chủ, chạy \`sudo bash /opt/ai-cv/deploy/doctor.sh\` để tìm và sửa.
- Đổi token GitHub: sửa GITHUB_TOKEN trong \`/opt/ai-cv/.env\` rồi chạy \`docker compose up -d\`.`,
  },
  {
    routeKey: "admin.legal",
    title: "Chính sách pháp lý",
    content:
      "Tạo phiên bản mới, xem trước rồi công bố. Đánh dấu **thay đổi trọng yếu** để bắt người dùng đồng ý lại khi đăng nhập.",
  },
  {
    routeKey: "candidate.mcp",
    title: "Kết nối AI (MCP)",
    content: `Dùng AI của riêng bạn (Claude, ChatGPT, Gemini, Cursor...) để sửa CV với tiêu chí tuyển dụng theo ngành, vị trí và công ty.
1. **Xác minh email và số điện thoại** (mã OTP gửi qua Zalo).
2. **Tạo khoá** rồi sao chép **URL kết nối**.
3. Dán URL vào phần kết nối (connector / MCP) của ứng dụng AI theo hướng dẫn trên trang.

- MCP **không đọc hồ sơ hay CV** của bạn trên hệ thống. AI chỉ thấy những gì bạn tự gửi trong cuộc trò chuyện.
- Giữ URL như mật khẩu. Nếu lỡ chia sẻ, bấm **Tạo lại khoá** - khoá cũ hết hiệu lực ngay.`,
  },
  {
    routeKey: "admin.knowledge",
    title: "Kho tri thức",
    content: `Tri thức tuyển dụng cung cấp cho ứng viên qua MCP. **Ngành** dùng chung danh mục Lĩnh vực.
- **Vị trí**: thuộc một ngành, có tên gọi khác và cấp bậc áp dụng.
- **Công ty**: tổng quan, văn hoá, quy trình tuyển, lưu ý. Chỉ ghi thông tin có nguồn kiểm chứng.
- **Tiêu chí**: theo ngành / vị trí / công ty, mỗi tiêu chí có **1-5 sao** (mức quan trọng).
- **Bố cục CV**: thứ tự mục, độ dài, mẹo và câu mẫu có chỗ trống \`{{bien}}\`.

Chỉ bản **Đã xuất bản** mới đến tay ứng viên.`,
  },
  {
    routeKey: "admin.knowledgeIngest",
    title: "Nhập liệu bằng AI",
    content: `Dán văn bản thô, tải PDF/DOCX hoặc ảnh chụp - AI tách thành vị trí, công ty, tiêu chí, bố cục CV dưới dạng **bản nháp**.
- Thông tin liên hệ trong nguồn được che trước khi gửi AI.
- Xem từng bản nháp, sửa nếu cần rồi **Duyệt & xuất bản**. AI có thể sai - luôn kiểm tra với nguồn.
- Prompt dùng để tách dữ liệu sửa tại **Prompt AI** (khoá \`knowledge_extract\`).`,
  },
  {
    routeKey: "admin.mcpKeys",
    title: "Khoá MCP",
    content: `Danh sách khoá kết nối AI của ứng viên.
- **Tạm khoá** khi nghi ngờ chia sẻ khoá (dùng từ quá nhiều IP) - người dùng không tự tạo khoá mới được cho đến khi mở lại.
- **Thu hồi** để vô hiệu hoá vĩnh viễn.
- Đặt **hạn mức riêng** cho từng khoá nếu cần.`,
  },
  {
    routeKey: "admin.mcpLogs",
    title: "Nhật ký MCP",
    content:
      "Mỗi lần ứng dụng AI gọi MCP: công cụ, ứng dụng, trạng thái, thời gian xử lý. Nhật ký **không lưu nội dung** người dùng gửi (JD, câu hỏi).",
  },
  {
    routeKey: "admin.mcpSettings",
    title: "Cài đặt MCP",
    content: `- **Bật MCP** để ứng viên thấy trang Kết nối AI và endpoint \`/mcp\` hoạt động.
- **Xác minh**: OTP SĐT gửi qua mẫu ZNS hệ thống \`phone_otp\` - chọn template Zalo loại OTP và ghép tham số tại **Mẫu tin**.
- **Hạn mức**: số lượt gọi công cụ mỗi ngày và mỗi phút cho từng khoá.
- **Công cụ & prompt**: bật/tắt, sửa mô tả công cụ và prompt soạn sẵn hiển thị trong ứng dụng AI.`,
  },
];

export async function seedHelp(db: PrismaClient) {
  for (const h of HELP) {
    await db.helpArticle.upsert({ where: { routeKey: h.routeKey }, create: h, update: {} });
  }
}
