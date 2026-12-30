import type { PrismaClient } from "@prisma/client";

/**
 * Mẫu email giao dịch của hệ thống (isSystem). Khung email (logo, chân thư) do src/server/messaging/render.ts thêm.
 * Biến: {{name}}, {{firstName}}, {{link}}, {{cvTitle}}, {{requestType}}, {{dueDate}}, {{docTitle}}, {{role}}, {{siteName}}, {{siteUrl}}, {{otp}}, {{otpMinutes}}.
 * Tin tuyển dụng (job_approved, job_rejected - gửi cho người đăng tin, xem src/server/jobposting/notify.ts):
 * {{jobTitle}} tên vị trí; {{link}} = trang tin công khai (đã duyệt) hoặc trang sửa tin (bị từ chối / gỡ);
 * {{deadline}} ngày hết hạn hiển thị (chỉ job_approved); {{reason}} lý do của người duyệt và {{statusText}}
 * ("chưa được duyệt" hoặc "đã được gỡ khỏi trang việc làm") - chỉ job_rejected.
 * Tin sắp hết hạn (job_expiring, gửi cho người đăng khi tin còn `jobs.expiryNoticeDays` ngày, xem src/server/jobposting/expiry.ts):
 * {{jobTitle}}, {{deadline}} ngày hết hạn hiển thị, {{link}} = trang danh sách tin (có nút Gia hạn).
 * Xác minh doanh nghiệp (employer_verified, employer_needs_info, employer_rejected - gửi cho người đăng, xem
 * src/server/employer/notify.ts): {{company}} tên công ty, {{link}} = trang hồ sơ xác minh, {{note}} lời nhắn của người
 * duyệt (chỉ employer_needs_info và employer_rejected). Không mẫu nào chứa mã số thuế hay thông tin người liên hệ.
 * Trang giới thiệu công ty (company_page_approved, company_page_rejected - gửi người đăng, xem src/server/company/notify.ts):
 * {{company}}, {{link}}; bản rejected có {{statusText}} (cần sửa / đã bị gỡ) và {{reason}} lời nhắn của người duyệt.
 * Hồ sơ ứng tuyển qua sharejob.vn (xem src/server/jobapply/notify.ts): application_received (báo người đăng có hồ sơ mới,
 * {{jobTitle}} {{link}}), application_status (báo ứng viên khi doanh nghiệp đổi trạng thái: {{jobTitle}} {{company}}
 * {{statusText}} {{link}}), application_withdrawn (báo người đăng khi ứng viên rút hồ sơ sau khi họ đã mở xem: {{jobTitle}} {{link}}).
 * Không mẫu nào chứa tên, email hay nội dung hồ sơ của ứng viên.
 * Nhắc phỏng vấn (interview_reminder, gửi ứng viên trước giờ hẹn, xem src/server/jobapply/reminders.ts): {{jobTitle}} {{company}}
 * {{interviewAt}} (giờ Việt Nam) {{link}}. Không có địa điểm hay ghi chú của doanh nghiệp (ứng viên xem trong tài khoản).
 * Nhắc hồ sơ chờ (application_pending, gửi người đăng khi hồ sơ quá `jobs.employerReminderHours` giờ chưa được trả lời, xem
 * src/server/jobapply/pending-reminders.ts): {{jobTitle}} {{count}} {{link}}. Chỉ có số hồ sơ, không tên ứng viên.
 * Tuyển hộ (src/server/recruiting/notify.ts): recruit_update (gửi doanh nghiệp) {{jobTitle}} {{company}} {{statusText}} {{link}};
 * recruit_request (gửi hộp thư hỗ trợ) {{jobTitle}} {{company}} {{link}}. Không tên ứng viên, không mức phí.
 * Hồ sơ chờ quá lâu: application_overdue (gửi hộp thư hỗ trợ, một email gộp mỗi ngày) {{count}} {{postings}} {{hours}} {{link}}.
 * Hồ sơ tuyển hộ: headhunt_review (gửi hộp thư hỗ trợ, có hồ sơ chờ duyệt) {{jobTitle}} {{link}}; application_not_forwarded
 * (gửi ứng viên, sharejob.vn chưa chuyển hồ sơ) {{jobTitle}} {{company}} {{detail}} (lý do chọn từ danh mục) {{link}}.
 * Cộng tác viên (src/server/collaborator/notify.ts): collaborator_update {{statusText}} {{link}} (được duyệt, tạm khoá, có
 * người đi làm); withdrawal_update {{statusText}} {{detail}} {{link}} (yêu cầu rút đã chuyển khoản / chưa được chi);
 * payee_changed {{link}} (cảnh báo tài khoản nhận tiền vừa đổi, luôn gửi); withdrawal_request {{link}} (gửi hộp thư hỗ
 * trợ). Không mẫu nào chứa số tiền, tài khoản ngân hàng, tên người được giới thiệu hay tên công việc.
 * Báo việc mới cho cộng tác viên (src/server/collaborator/job-alert.ts, chỉ gửi người đã tự bật): collaborator_job_alert
 * {{count}} {{jobs}} (tên việc và tên công ty của tin đang tuyển, là nội dung công khai) {{link}}. KHÔNG phải tin giao
 * dịch: gửi bằng `sendOptInEmail` nên có nhãn đầu tiêu đề, chân thư nêu lý do nhận và link tắt do mã dựng. Mẫu này chỉ
 * được nói về việc mới khớp tiêu chí (câu đồng ý chỉ cho phép nội dung đó), không thêm nội dung giới thiệu khác.
 * Mẫu mới thêm vào đây chỉ vào CSDL khi chạy `pnpm db:seed` (mẫu đã có không bị ghi đè, admin sửa tự do ở Admin › Mẫu tin).
 */
const button = (label: string) =>
  `<p style="margin:24px 0;"><a href="{{link}}" style="display:inline-block;background:#D6303C;background-image:linear-gradient(135deg,#D6303C,#CC4A0E);color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px;">${label}</a></p>`;

export const SYSTEM_TEMPLATES: Array<{ key: string; name: string; subject: string; bodyHtml: string }> = [
  {
    key: "cv_ready",
    name: "CV đã sẵn sàng",
    subject: 'CV "{{cvTitle}}" của bạn đã sẵn sàng',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>CV <strong>{{cvTitle}}</strong> đã được tạo xong theo JD bạn gửi.</p>
<p>Bạn mở CV để xem trước, chọn câu tóm tắt phù hợp và kiểm tra lại toàn bộ nội dung trước khi tải PDF và nộp.</p>
${button("Xem CV")}
<p style="color:#6f6461;font-size:13px;">Nhắc nhỏ: CV chỉ dùng thông tin trong hồ sơ của bạn. Nếu thấy thiếu hoặc chưa đúng, bạn sửa ở mục Hồ sơ rồi tạo lại.</p>`,
  },
  {
    key: "dsr_received",
    name: "Đã nhận yêu cầu về dữ liệu",
    subject: "Chúng tôi đã nhận yêu cầu {{requestType}} của bạn",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Chúng tôi đã nhận yêu cầu <strong>{{requestType}}</strong> đối với dữ liệu cá nhân của bạn.</p>
<p>Yêu cầu sẽ được xử lý chậm nhất trước ngày <strong>{{dueDate}}</strong> theo Nghị định 356/2025/NĐ-CP. Chúng tôi sẽ email cho bạn khi hoàn tất.</p>
${button("Xem trạng thái yêu cầu")}
<p style="color:#6f6461;font-size:13px;">Nếu bạn không gửi yêu cầu này, hãy trả lời email để chúng tôi kiểm tra.</p>`,
  },
  {
    key: "dsr_completed",
    name: "Yêu cầu về dữ liệu đã xử lý xong",
    subject: "Yêu cầu {{requestType}} của bạn đã được xử lý",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Yêu cầu <strong>{{requestType}}</strong> của bạn đã được xử lý xong.</p>
${button("Xem chi tiết")}
<p style="color:#6f6461;font-size:13px;">Bạn có thể gửi yêu cầu khác bất cứ lúc nào tại mục Quyền dữ liệu của tôi.</p>`,
  },
  {
    key: "account_deleted",
    name: "Tài khoản đã được xoá",
    subject: "Tài khoản {{siteName}} của bạn đã được xoá",
    bodyHtml: `<p>Chào bạn,</p>
<p>Tài khoản {{siteName}} cùng toàn bộ hồ sơ, CV và JD của bạn đã được xoá vĩnh viễn theo yêu cầu.</p>
<p>Bản sao lưu sẽ tự hết hạn theo chu kỳ đã công bố trong Chính sách bảo mật. Chúng tôi chỉ giữ bằng chứng đồng ý ở dạng đã tách danh tính theo quy định.</p>
<p>Cảm ơn bạn đã sử dụng dịch vụ. Bạn luôn có thể quay lại tạo tài khoản mới.</p>`,
  },
  {
    key: "inactive_warning",
    name: "Cảnh báo tài khoản không hoạt động",
    subject: "Tài khoản {{siteName}} sẽ bị xoá vào {{deleteDate}}",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Bạn đã không đăng nhập {{siteName}} trong thời gian dài. Theo Chính sách bảo mật, tài khoản cùng hồ sơ và CV của bạn sẽ được <strong>xoá vĩnh viễn vào {{deleteDate}}</strong>.</p>
<p>Nếu muốn giữ tài khoản, bạn chỉ cần đăng nhập trước ngày này.</p>
<p><a href="{{link}}">Đăng nhập để giữ tài khoản</a></p>`,
  },
  {
    key: "policy_update",
    name: "Cập nhật chính sách",
    subject: "Chúng tôi cập nhật {{docTitle}}",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Chúng tôi đã cập nhật <strong>{{docTitle}}</strong>. Phiên bản mới có hiệu lực từ ngày <strong>{{dueDate}}</strong>.</p>
<p>Lần đăng nhập tiếp theo, bạn sẽ được xem tóm tắt thay đổi và xác nhận đồng ý. Nếu không đồng ý, bạn có thể tải dữ liệu và xoá tài khoản.</p>
${button("Xem văn bản mới")}`,
  },
  {
    key: "admin_invite",
    name: "Lời mời làm quản trị viên",
    subject: "Bạn được mời quản trị {{siteName}}",
    bodyHtml: `<p>Chào bạn,</p>
<p>Bạn được mời tham gia trang quản trị <strong>{{siteName}}</strong> với vai trò <strong>{{role}}</strong>.</p>
<p>Đăng nhập bằng tài khoản Google dùng email này để nhận quyền. Sau khi đăng nhập, bạn nhớ bật xác thực 2 bước tại mục Tài khoản của tôi.</p>
${button("Đăng nhập")}`,
  },
  {
    key: "job_approved",
    name: "Tin tuyển dụng đã được duyệt",
    subject: 'Tin "{{jobTitle}}" đã được duyệt',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tin tuyển dụng <strong>{{jobTitle}}</strong> của bạn đã được duyệt và đang hiển thị trên {{siteName}}.</p>
<p>Tin hiển thị đến hết ngày <strong>{{deadline}}</strong>. Bạn có thể sửa hoặc đóng tin bất cứ lúc nào - sau khi sửa, tin tạm ẩn cho đến khi được duyệt lại.</p>
${button("Xem tin")}
<p style="color:#6f6461;font-size:13px;">Ứng viên nộp hồ sơ ngay trên tin. Bạn xem hồ sơ trong mục Hồ sơ ứng tuyển của tin, sau khi doanh nghiệp của bạn được {{siteName}} xác minh.</p>`,
  },
  {
    key: "job_expiring",
    name: "Tin tuyển dụng sắp hết hạn",
    subject: 'Tin "{{jobTitle}}" sắp hết hạn hiển thị',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tin tuyển dụng <strong>{{jobTitle}}</strong> sẽ ngừng hiển thị trên {{siteName}} sau ngày <strong>{{deadline}}</strong>.</p>
<p>Nếu vẫn cần tuyển, bạn bấm <strong>Gia hạn</strong> ở danh sách tin: tin được kéo dài thêm ngày hiển thị mà không cần duyệt lại (nội dung không đổi). Muốn đổi nội dung thì sửa tin hoặc nhân bản để gửi duyệt.</p>
${button("Gia hạn tin")}
<p style="color:#6f6461;font-size:13px;">Hồ sơ ứng viên đã nộp vẫn ở trong hộp thư hồ sơ của bạn. Bạn không cần làm gì nếu đã tuyển đủ người.</p>`,
  },
  {
    key: "interview_reminder",
    name: "Nhắc lịch phỏng vấn",
    subject: 'Sắp đến giờ phỏng vấn "{{jobTitle}}"',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Bạn có lịch phỏng vấn vị trí <strong>{{jobTitle}}</strong> tại {{company}} vào <strong>{{interviewAt}}</strong>.</p>
<p>Địa điểm và ghi chú của nhà tuyển dụng nằm trong tài khoản của bạn, mục Việc đã ứng tuyển.</p>
${button("Xem lịch phỏng vấn")}
<p style="color:#6f6461;font-size:13px;">Cần đổi giờ hẹn thì bạn trao đổi theo cách nhà tuyển dụng ghi ở phần ghi chú.</p>`,
  },
  {
    key: "job_rejected",
    name: "Tin tuyển dụng chưa được duyệt hoặc đã bị gỡ",
    subject: 'Tin "{{jobTitle}}" {{statusText}}',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tin tuyển dụng <strong>{{jobTitle}}</strong> của bạn {{statusText}}.</p>
<p><strong>Lý do:</strong> {{reason}}</p>
<p>Bạn sửa tin theo góp ý rồi gửi lại, tin sẽ được xem xét lại.</p>
${button("Sửa tin")}
<p style="color:#6f6461;font-size:13px;">Nếu bạn thấy có nhầm lẫn, hãy trả lời email này để chúng tôi kiểm tra.</p>`,
  },
  {
    key: "company_page_approved",
    name: "Trang công ty đã được duyệt",
    subject: "Trang giới thiệu {{company}} đã hiển thị",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Trang giới thiệu <strong>{{company}}</strong> của bạn đã được duyệt và đang hiển thị trên {{siteName}}.</p>
<p>Bạn sửa trang bất cứ lúc nào. Khách vẫn thấy bản hiện tại cho tới khi bản sửa được duyệt.</p>
${button("Xem trang công ty")}`,
  },
  {
    key: "company_page_rejected",
    name: "Trang công ty cần sửa hoặc đã bị gỡ",
    subject: "Trang giới thiệu {{company}} {{statusText}}",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Trang giới thiệu <strong>{{company}}</strong> của bạn {{statusText}}.</p>
<p><strong>Lý do:</strong> {{reason}}</p>
<p>Bạn sửa theo góp ý rồi gửi duyệt lại.</p>
${button("Sửa trang công ty")}
<p style="color:#6f6461;font-size:13px;">Nếu bạn thấy có nhầm lẫn, hãy trả lời email này để chúng tôi kiểm tra.</p>`,
  },
  {
    key: "employer_verified",
    name: "Doanh nghiệp đã được xác minh",
    subject: "{{company}} đã được xác minh trên {{siteName}}",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Doanh nghiệp <strong>{{company}}</strong> của bạn đã được xác minh trên {{siteName}}.</p>
<p>Các tin tuyển dụng của doanh nghiệp được duyệt như bình thường. Nếu bạn đổi mã số thuế hoặc tên pháp lý, doanh nghiệp sẽ cần được xác minh lại.</p>
${button("Xem hồ sơ doanh nghiệp")}`,
  },
  {
    key: "employer_needs_info",
    name: "Hồ sơ doanh nghiệp cần bổ sung",
    subject: "Hồ sơ xác minh {{company}} cần bổ sung",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Chúng tôi đã xem hồ sơ xác minh của <strong>{{company}}</strong> và cần bạn bổ sung.</p>
<p><strong>Lời nhắn:</strong> {{note}}</p>
<p>Bạn sửa hồ sơ rồi gửi lại, chúng tôi sẽ xem lại ngay.</p>
${button("Sửa hồ sơ")}
<p style="color:#6f6461;font-size:13px;">Nếu bạn thấy có nhầm lẫn, hãy trả lời email này để chúng tôi kiểm tra.</p>`,
  },
  {
    key: "employer_rejected",
    name: "Hồ sơ doanh nghiệp bị từ chối",
    subject: "Hồ sơ xác minh {{company}} chưa được chấp nhận",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Hồ sơ xác minh của <strong>{{company}}</strong> chưa được chấp nhận.</p>
<p><strong>Lý do:</strong> {{note}}</p>
<p>Nếu bạn thấy có nhầm lẫn hoặc đã có thông tin đúng, bạn sửa hồ sơ rồi gửi lại.</p>
${button("Xem hồ sơ")}
<p style="color:#6f6461;font-size:13px;">Tin tuyển dụng của doanh nghiệp chưa được duyệt cho tới khi doanh nghiệp được xác minh.</p>`,
  },
  {
    key: "application_received",
    name: "Có hồ sơ ứng tuyển mới",
    subject: 'Có hồ sơ mới cho tin "{{jobTitle}}"',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tin tuyển dụng <strong>{{jobTitle}}</strong> của bạn vừa nhận hồ sơ qua {{siteName}}.</p>
<p>Bạn mở hộp thư hồ sơ để xem CV và cập nhật trạng thái cho ứng viên.</p>
${button("Xem hồ sơ")}
<p style="color:#6f6461;font-size:13px;">Chúng tôi gộp thông báo: tối đa một email mỗi giờ cho mỗi tin. Hồ sơ là dữ liệu cá nhân của ứng viên - bạn chỉ dùng để xét tuyển cho đúng tin này.</p>`,
  },
  {
    key: "application_pending",
    name: "Hồ sơ ứng tuyển đang chờ trả lời",
    subject: '{{count}} hồ sơ đang chờ bạn trả lời cho tin "{{jobTitle}}"',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tin tuyển dụng <strong>{{jobTitle}}</strong> đang có {{count}} hồ sơ chưa được trả lời.</p>
<p>Bạn mở hộp thư hồ sơ, xem CV và chọn trạng thái. Ứng viên nhận được câu trả lời sớm, kể cả khi chưa phù hợp, sẽ quay lại với tin sau của bạn.</p>
${button("Trả lời hồ sơ")}
<p style="color:#6f6461;font-size:13px;">Mỗi hồ sơ chỉ được nhắc một lần.</p>`,
  },
  {
    key: "application_overdue",
    name: "Hồ sơ chờ quá lâu - cần nhắc doanh nghiệp (gửi hộp thư hỗ trợ)",
    subject: "{{count}} hồ sơ chờ quá {{hours}} giờ, cần nhắc doanh nghiệp",
    bodyHtml: `<p>Chào bạn,</p>
<p>Có thêm {{count}} hồ sơ ứng tuyển chưa được doanh nghiệp trả lời sau {{hours}} giờ. Hiện có {{postings}} tin cần nhắc.</p>
<p>Bạn mở danh sách rồi nhắc doanh nghiệp qua email tài khoản hoặc số điện thoại công khai của họ. Đừng dùng người liên hệ khai trong hồ sơ xác minh.</p>
${button("Xem danh sách cần nhắc")}
<p style="color:#6f6461;font-size:13px;">Email này không ghi tên ứng viên. Mỗi hồ sơ chỉ được báo một lần.</p>`,
  },
  {
    key: "recruit_update",
    name: "Tuyển hộ - báo doanh nghiệp",
    subject: 'Tin "{{jobTitle}}" {{statusText}}',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tin tuyển dụng <strong>{{jobTitle}}</strong> của <strong>{{company}}</strong> {{statusText}}.</p>
<p>Bạn mở tài khoản để xem chi tiết và làm bước tiếp theo.</p>
${button("Xem chi tiết")}
<p style="color:#6f6461;font-size:13px;">Mức phí chỉ có hiệu lực khi bạn đã đồng ý. Ứng viên không phải trả khoản phí nào.</p>`,
  },
  {
    key: "recruit_request",
    name: "Tuyển hộ - đề nghị mới (gửi hộp thư hỗ trợ)",
    subject: "Đề nghị tuyển hộ mới: {{jobTitle}}",
    bodyHtml: `<p><strong>{{company}}</strong> đề nghị tuyển hộ cho tin <strong>{{jobTitle}}</strong>.</p>
<p>Vào khu quản trị, mục Cộng tác viên, tab Yêu cầu tuyển hộ để duyệt.</p>
${button("Xem đề nghị")}`,
  },
  {
    key: "collaborator_update",
    name: "Cộng tác viên - cập nhật chương trình",
    subject: "Cập nhật về chương trình cộng tác viên trên {{siteName}}",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>{{statusText}}</p>
${button("Mở khu cộng tác viên")}
<p style="color:#6f6461;font-size:13px;">Email này không ghi tên người bạn giới thiệu hay số tiền. Bạn xem chi tiết trong tài khoản.</p>`,
  },
  {
    key: "headhunt_review",
    name: "Tuyển hộ - có hồ sơ chờ duyệt (gửi hộp thư hỗ trợ)",
    subject: 'Có hồ sơ tuyển hộ chờ duyệt cho tin "{{jobTitle}}"',
    bodyHtml: `<p>Chào bạn,</p>
<p>Có hồ sơ do cộng tác viên giới thiệu vào tin <strong>{{jobTitle}}</strong> đang chờ duyệt. Nhà tuyển dụng chưa thấy hồ sơ cho tới khi bạn duyệt.</p>
${button("Mở hàng chờ duyệt")}
<p style="color:#6f6461;font-size:13px;">Email này không ghi tên ứng viên hay cộng tác viên.</p>`,
  },
  {
    key: "application_not_forwarded",
    name: "Hồ sơ tuyển hộ chưa được chuyển (gửi ứng viên)",
    subject: "Hồ sơ của bạn vào {{company}} chưa được chuyển",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>sharejob.vn đã xem lời giới thiệu cho hồ sơ của bạn vào vị trí <strong>{{jobTitle}}</strong> tại <strong>{{company}}</strong> và chưa chuyển hồ sơ cho nhà tuyển dụng. Nhà tuyển dụng chưa nhận được CV của bạn.</p>
<p>Lý do: {{detail}}.</p>
<p>Bạn vẫn tự nộp trực tiếp được: mở mục Việc đã ứng tuyển, chọn Nộp trực tiếp hoặc rút hồ sơ.</p>
${button("Xem hồ sơ của tôi")}`,
  },
  {
    key: "collaborator_job_alert",
    name: "Cộng tác viên - có việc mới khớp tiêu chí theo dõi",
    subject: "Có {{count}} việc mới khớp tiêu chí theo dõi của bạn",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Có <strong>{{count}} việc mới</strong> trên {{siteName}} khớp tiêu chí theo dõi của bạn:</p>
<p>{{jobs}}</p>
<p>Bạn mở mục Theo dõi việc để xem hoa hồng, hạn nộp và nhận tuyển hoặc tạo link.</p>
${button("Xem việc mới")}
<p style="color:#6f6461;font-size:13px;">Hoa hồng hiển thị là mức dự kiến theo hạng hiện tại của bạn. Bạn tắt email này bất cứ lúc nào bằng nút "Tắt email báo việc" ở cuối thư, không cần đăng nhập.</p>`,
  },
  {
    key: "withdrawal_update",
    name: "Cộng tác viên - kết quả yêu cầu rút tiền",
    subject: "Yêu cầu rút hoa hồng của bạn {{statusText}}",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Yêu cầu rút hoa hồng của bạn trên {{siteName}} <strong>{{statusText}}</strong>.</p>
<p>{{detail}}</p>
${button("Mở Ví hoa hồng")}
<p style="color:#6f6461;font-size:13px;">Email này không ghi số tiền hay số tài khoản. Nếu bạn không gửi yêu cầu rút nào, hãy trả lời email này để chúng tôi kiểm tra.</p>`,
  },
  {
    key: "payee_changed",
    name: "Cộng tác viên - tài khoản nhận tiền vừa thay đổi",
    subject: "Tài khoản nhận hoa hồng của bạn vừa được thay đổi",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tài khoản ngân hàng nhận hoa hồng trong tài khoản {{siteName}} của bạn vừa được lưu hoặc thay đổi.</p>
<p>Nếu là bạn, bạn không cần làm gì. Nếu không phải bạn, hãy mở Ví hoa hồng để xoá tài khoản lạ, huỷ yêu cầu rút đang chờ và trả lời email này ngay.</p>
${button("Kiểm tra Ví hoa hồng")}
<p style="color:#6f6461;font-size:13px;">Đây là email bảo mật nên luôn được gửi. Email không ghi tên ngân hàng hay số tài khoản.</p>`,
  },
  {
    key: "withdrawal_request",
    name: "Cộng tác viên - có yêu cầu rút tiền mới (gửi hộp thư hỗ trợ)",
    subject: "Có yêu cầu rút hoa hồng mới chờ chuyển khoản",
    bodyHtml: `<p>Chào bạn,</p>
<p>Một cộng tác viên vừa gửi yêu cầu rút hoa hồng trên {{siteName}}.</p>
<p>Người có quyền chi hoa hồng mở tab Rút tiền, xem tài khoản nhận tiền (cần mã xác thực 2 bước), chuyển khoản rồi bấm Đã chuyển.</p>
${button("Mở hàng chờ rút tiền")}
<p style="color:#6f6461;font-size:13px;">Email này không ghi tên, số tiền hay tài khoản ngân hàng.</p>`,
  },
  {
    key: "application_status",
    name: "Hồ sơ ứng tuyển có trạng thái mới",
    subject: "Hồ sơ của bạn tại {{company}}: {{statusText}}",
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Hồ sơ ứng tuyển vị trí <strong>{{jobTitle}}</strong> tại <strong>{{company}}</strong> của bạn {{statusText}}.</p>
<p>Bạn xem chi tiết và ghi chú từ nhà tuyển dụng (nếu có) trong tài khoản.</p>
${button("Xem hồ sơ của tôi")}
<p style="color:#6f6461;font-size:13px;">Trạng thái và ghi chú do nhà tuyển dụng cập nhật, chúng tôi không kiểm chứng. Bạn không phải trả khoản phí nào để ứng tuyển - nếu bị yêu cầu đặt cọc hay đóng tiền, đừng chuyển và báo cho chúng tôi.</p>`,
  },
  {
    key: "application_withdrawn",
    name: "Ứng viên đã rút hồ sơ",
    subject: 'Một ứng viên đã rút hồ sơ khỏi tin "{{jobTitle}}"',
    bodyHtml: `<p>Chào {{firstName}},</p>
<p>Một ứng viên đã rút hồ sơ khỏi tin <strong>{{jobTitle}}</strong> trên {{siteName}}. Bản CV đã gửi được xoá khỏi hệ thống của chúng tôi.</p>
<p>Nếu bạn đã tải CV đó về hoặc lưu ở nơi khác, hãy xoá bản đó và không dùng thêm, đúng cam kết trong Điều khoản dịch vụ (mục 4b.7).</p>
${button("Xem hộp thư hồ sơ")}`,
  },
  {
    key: "email_otp",
    name: "Mã xác minh email (OTP)",
    subject: "Mã xác minh email {{siteName}}",
    bodyHtml: `<p>Chào bạn,</p>
<p>Mã xác minh email của bạn là:</p>
<p style="margin:20px 0;font-size:32px;line-height:1.2;font-weight:700;letter-spacing:8px;font-family:'Geist Mono',Consolas,monospace;">{{otp}}</p>
<p>Mã hết hạn sau <strong>{{otpMinutes}} phút</strong>. Không chia sẻ mã này với ai, kể cả nhân viên {{siteName}}.</p>
<p style="color:#6f6461;font-size:13px;">Nếu bạn không yêu cầu mã này, bạn cứ bỏ qua email - tài khoản của bạn vẫn an toàn.</p>`,
  },
];

/** Trùng `OPT_IN_TEMPLATE_KEYS` ở src/server/messaging/opt-in.ts (seed không import mã máy chủ). */
const OPT_IN_KEYS = ["collaborator_job_alert"];

export async function seedMessageTemplates(db: PrismaClient) {
  for (const t of SYSTEM_TEMPLATES) {
    await db.messageTemplate.upsert({
      where: { key: t.key },
      // Email tự chọn (người nhận tự bật, có nhãn và link tắt) không phải tin giao dịch
      create: {
        ...t,
        channel: "EMAIL",
        purpose: OPT_IN_KEYS.includes(t.key) ? "MARKETING" : "TRANSACTIONAL",
        isSystem: true,
        enabled: true,
      },
      update: {},
    });
  }
  // Mẫu ZNS OTP: admin chọn template Zalo loại OTP và map tham số {{otp}}, {{otpMinutes}} trong Admin › Mẫu tin.
  // update: {} - không ghi đè cấu hình admin đã chọn.
  await db.messageTemplate.upsert({
    where: { key: "phone_otp" },
    create: {
      key: "phone_otp",
      name: "Mã xác minh số điện thoại (OTP qua Zalo)",
      channel: "ZNS",
      purpose: "TRANSACTIONAL",
      isSystem: true,
      enabled: true,
      znsTemplateRefId: null,
    },
    update: {},
  });
  const marketing = await db.messageTemplate.findFirst({ where: { purpose: "MARKETING", channel: "EMAIL" } });
  if (!marketing) {
    await db.messageTemplate.create({
      data: {
        name: "Bản tin việc làm tuần",
        channel: "EMAIL",
        purpose: "MARKETING",
        subject: "Việc làm mới trong tuần{{#if fieldLabel}} cho ngành {{fieldLabel}}{{/if}}",
        bodyHtml: `<p>Chào {{firstName}},</p>
<p>Tuần này có thêm nhiều vị trí mới{{#if fieldLabel}} trong lĩnh vực <strong>{{fieldLabel}}</strong>{{/if}}. Dán JD vào {{siteName}} để tạo CV phù hợp từng vị trí chỉ trong vài phút.</p>
${button("Tạo CV ngay").replace("{{link}}", "{{siteUrl}}/app/tao-cv")}`,
        isSystem: false,
        enabled: true,
      },
    });
  }
}
