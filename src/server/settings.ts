import "server-only";
import { cache } from "react";
import { z } from "zod";
import { DEFAULT_POST_TEMPLATES } from "@/lib/referral-post";
import { DEFAULT_CLASSIFY_WORDS } from "@/lib/cv-classify";
import { DEFAULT_BANKS, parseBanks } from "@/lib/payout";
import { DEFAULT_REVIEW_REASONS } from "@/lib/headhunt";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { DEFAULT_REJECT_REASONS, SCREENING_MAX_LIMIT, findPersonalTopic, parseRejectReasons } from "@/lib/hiring";
import { DEFAULT_POSTING_REJECT_REASONS } from "@/lib/posting-moderation";

/**
 * Cài đặt chung - lưu bảng Setting, admin sửa trong Admin › Cài đặt.
 * Giá trị dưới đây chỉ là mặc định khi chưa cấu hình.
 */
export const settingSchemas = {
  site: z.object({
    name: z.string().min(1).default("sharejob.vn"),
    tagline: z.string().default("CV đúng ý nhà tuyển dụng, đúng sự thật về bạn."),
    url: z.string().default("http://localhost:3000"),
    seoTitle: z.string().default("sharejob.vn - Việc làm khắp Việt Nam, CV khớp từng vị trí"),
    seoDescription: z
      .string()
      .default(
        "Xem việc làm theo tỉnh/thành trên bản đồ, lọc theo ngành và mức lương, rồi tạo CV khớp vị trí bằng AI. AI chỉ đọc JD, không nhận dữ liệu cá nhân của bạn.",
      ),
    supportEmail: z.string().default("support@noti.vn"),
    /** Liên hệ hỗ trợ ở trung tâm thông báo và icon mạng xã hội ở chân trang; để trống thì nút / icon không bấm được */
    hotline: z.string().max(30).default(""),
    supportZaloUrl: z.string().max(300).default(""),
    facebookUrl: z.string().max(300).default(""),
    youtubeUrl: z.string().max(300).default(""),
    tiktokUrl: z.string().max(300).default(""),
    threadsUrl: z.string().max(300).default(""),
    zaloUrl: z.string().max(300).default(""),
    linkedinUrl: z.string().max(300).default(""),
  }),
  company: z.object({
    name: z.string().default("[Tên pháp nhân]"),
    taxCode: z.string().default("[Mã số thuế]"),
    address: z.string().default("[Địa chỉ trụ sở]"),
    email: z.string().default("support@noti.vn"),
    phone: z.string().default("[Số điện thoại]"),
    representative: z.string().default("[Người đại diện]"),
    dpoName: z.string().default("[Đầu mối bảo vệ dữ liệu]"),
    dpoEmail: z.string().default("privacy@noti.vn"),
  }),
  messaging: z.object({
    windowStart: z.string().default("08:00"),
    windowEnd: z.string().default("21:00"),
    maxMarketingPerDay: z.number().int().min(0).default(1),
    maxMarketingPerWeek: z.number().int().min(0).default(3),
    ratePerMinute: z.number().int().min(1).default(60),
    marketingSubjectPrefix: z.string().default("[QC]"),
  }),
  retention: z.object({
    inactiveMonths: z.number().int().min(1).default(24),
    consentYears: z.number().int().min(1).default(5),
    securityLogMonths: z.number().int().min(1).default(12),
    messageLogMonths: z.number().int().min(1).default(12),
    backupDays: z.number().int().min(1).default(30),
  }),
  ai: z.object({
    providerListPublic: z.string().default("DeepSeek, Anthropic (Claude), OpenAI"),
    maxJdChars: z.number().int().min(500).default(15000),
    circuitFailures: z.number().int().min(1).default(5),
    circuitWindowMin: z.number().int().min(1).default(2),
    circuitCooldownMin: z.number().int().min(1).default(5),
    cacheDays: z.number().int().min(0).default(30),
    maxCvPerDay: z.number().int().min(1).default(20),
    shareItemCounts: z.boolean().default(true),
  }),
  data: z.object({
    location: z.string().default("Việt Nam"),
    hostingVendor: z.string().default("[Nhà cung cấp máy chủ]"),
    smtpVendor: z.string().default("[Nhà cung cấp email]"),
    billingSummary: z.string().default("Dịch vụ hiện được cung cấp miễn phí"),
  }),
  features: z.object({
    allowSignup: z.boolean().default(true),
    maintenanceMessage: z.string().default(""),
  }),
  /** Bản đồ việc làm (bản đồ đường phố ở trang chủ) - Admin › Cài đặt › Bản đồ. */
  map: z.object({
    /**
     * Mẫu địa chỉ ảnh nền bản đồ: {z}/{x}/{y}, tuỳ chọn {s} (máy chủ con a-c) và {r} (@2x cho màn hình nét cao).
     * Mặc định là Stadia Maps (nền xám nhạt): chạy được trên localhost không cần tài khoản, còn tên miền thật
     * PHẢI đăng ký với nhà cung cấp trước khi mở cho người dùng. Đã thử 12/2026 trên mạng VNPT: máy chủ ảnh nền
     * chính của OpenStreetMap không phân giải được DNS, CARTO bắt buộc có khoá API - đừng dùng hai địa chỉ đó làm
     * mặc định. Địa chỉ có thể kèm khoá của nhà cung cấp, vd ...?api_key=...
     */
    tileUrl: z.string().default("https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png"),
    /** Ảnh nền riêng cho giao diện tối; để trống = dùng ảnh nền sáng và tự làm tối bằng bộ lọc màu. */
    tileUrlDark: z.string().default("https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png"),
    /**
     * Dòng ghi nguồn bắt buộc theo giấy phép dữ liệu bản đồ - không để trống. Các phần cách nhau bằng " · ",
     * mỗi phần là chữ thường hoặc [nhãn](https://...) để có liên kết riêng (nhiều nhà cung cấp yêu cầu).
     */
    attribution: z
      .string()
      .default(
        "[© Stadia Maps](https://stadiamaps.com/) · [© OpenMapTiles](https://openmaptiles.org/) · [© OpenStreetMap](https://www.openstreetmap.org/copyright)",
      ),
    /**
     * true = chỉ tải bản đồ đường phố sau khi người xem bấm "Hiện bản đồ đường phố" (trước đó hiện bản đồ Cả nước).
     * Nên bật khi ảnh nền tải thẳng từ nhà cung cấp ở nước ngoài: trình duyệt chỉ gửi địa chỉ IP đi sau một hành
     * động rõ ràng của người xem. Mặc định tắt theo yêu cầu của chủ dịch vụ (bản đồ đường phố mở sẵn).
     */
    askBeforeLoad: z.boolean().default(false),
    /**
     * false (mặc định) = trình duyệt tải ảnh nền thẳng từ nhà cung cấp, đúng cách dùng họ cho phép; nhà cung cấp
     * nhận địa chỉ IP của người xem nên PHẢI nêu tên họ trong Chính sách bảo mật.
     * true = máy chủ của mình tải rồi trả cho trình duyệt (nhà cung cấp không thấy IP người dùng). Chỉ bật khi
     * điều khoản của nhà cung cấp cho phép tải từ máy chủ.
     */
    proxyTiles: z.boolean().default(false),
    /** Slug tỉnh/thành mở sẵn trên bản đồ; rỗng = tỉnh đang có nhiều việc nhất. */
    defaultProvince: z.string().default(""),
    /**
     * Hiện mục "Bản đồ việc làm" ở menu đầu trang và chân trang. Mặc định tắt (chủ dịch vụ yêu cầu 16/12/2026):
     * bật khi đã có nhiều việc. Trang /ban-do-viec-lam và các link khác trong nội dung không bị ảnh hưởng.
     */
    showInNav: z.boolean().default(false),
  }),
  /** Tin tuyển dụng do doanh nghiệp đăng - Admin › Cài đặt › Tin tuyển dụng. */
  jobs: z.object({
    /** Người đăng nhờ AI viết nháp nội dung tin (chỉ thông tin công việc đi tới AI) */
    aiDraftEnabled: z.boolean().default(true),
    aiDraftMaxPerDay: z.number().int().min(1).max(200).default(10),
    /**
     * Cho người đăng dán đường dẫn website công ty hoặc tin cũ: máy chủ đọc phần chữ công khai của trang (đã che liên hệ)
     * và đưa cho AI viết nháp. Cần thêm Chính sách bảo mật đã công bố từ bản 2.2.0 (`DRAFT_LINK_MIN_DOC_VERSION`).
     * Mặc định TẮT như các tính năng có xử lý dữ liệu mới: chủ dịch vụ bật sau khi luật sư rà Điều khoản, Chính sách
     * bảo mật 2.2.0 và hợp đồng với nhà cung cấp AI.
     */
    aiDraftLinkEnabled: z.boolean().default(false),
    /**
     * Số ký tự chữ tối thiểu của ô "Mô tả công việc" thì tin mới được gửi duyệt (không tính ký hiệu định dạng). 0 = không
     * bắt buộc. Tin có mô tả quá ngắn khó thu hút ứng viên và khó duyệt.
     */
    descriptionMinChars: z.number().int().min(0).max(1000).default(100),
    /** Doanh nghiệp tự soạn trang giới thiệu công ty (/cong-ty/<slug>). Tắt thì không soạn mới; trang đã duyệt vẫn hiện. */
    companyPageEnabled: z.boolean().default(true),
    /** Lý do soạn sẵn khi quản trị viên từ chối hoặc gỡ tin, mỗi dòng một lý do. */
    postingRejectReasons: z.string().max(3000).default(DEFAULT_POSTING_REJECT_REASONS.join("\n")),
    /** Số ký tự tối thiểu của phần giới thiệu công ty khi gửi duyệt. 0 = chỉ cần không để trống. */
    companyPageAboutMinChars: z.number().int().min(0).max(1000).default(150),
    companyPageMaxPhotos: z.number().int().min(1).max(20).default(10),
    postingEnabled: z.boolean().default(true),
    /** Số tin chờ duyệt tối đa của một tài khoản - chặn đăng dồn dập. */
    maxPendingPerUser: z.number().int().min(1).max(50).default(5),
    /** Số ngày một tin được hiển thị kể từ lúc duyệt. */
    postingDays: z.number().int().min(7).max(180).default(30),
    /**
     * Gia hạn tin không cần duyệt lại (nội dung không đổi): chỉ hiện nút khi tin còn không quá số ngày này tới hạn...
     */
    extendWindowDays: z.number().int().min(1).max(30).default(7),
    /** ...hoặc đã hết hạn không quá số ngày này (quá thì người đăng nhân bản tin để gửi duyệt lại). */
    extendGraceDays: z.number().int().min(0).max(90).default(30),
    /** Gửi email nhắc người đăng khi tin còn đúng chừng này ngày nữa hết hạn. 0 = không gửi. */
    expiryNoticeDays: z.number().int().min(0).max(14).default(3),
    /** Số việc tối đa mỗi tài khoản ứng viên lưu được (nút "Lưu việc"). */
    savedJobsMax: z.number().int().min(1).max(500).default(100),
    /**
     * Sau bao nhiêu ngày thì tự xoá hẳn tin đã đóng, bị từ chối hoặc hết hạn hiển thị (tính từ lúc đóng / từ chối /
     * hết hạn), cùng logo và công ty không còn tin nào. Tin chờ duyệt cũng bị xoá khi lần gửi hoặc sửa cuối đã quá số ngày này (kể cả hồ sơ ứng tuyển của tin). Tối thiểu
     * 1 ngày: Chính sách bảo mật nêu đúng số này qua {{jobs.retentionDays}} nên không có chế độ "giữ mãi".
     */
    retentionDays: z.number().int().min(1).max(3650).default(180),
    /**
     * Khi chưa có tin thật nào: false (mặc định) = hiện trạng thái trống, true = hiện tin minh hoạ (kèm ghi chú,
     * không cho công cụ tìm kiếm lập chỉ mục). Có tin thật đầu tiên thì tin minh hoạ tự ẩn.
     */
    sampleWhenEmpty: z.boolean().default(false),
    /**
     * Tin chỉ được duyệt (hiển thị) khi doanh nghiệp của tin đã được xác minh ở Admin › Xác minh doanh nghiệp. Mặc định BẬT.
     * Tắt chỉ khi cần duyệt tin trong lúc chưa kịp xác minh; tin đã hiển thị không bị ẩn khi đổi công tắc này.
     */
    requireVerifiedEmployer: z.boolean().default(true),
    /** Số hồ sơ một ứng viên được nộp mỗi ngày (giờ Việt Nam) - chặn spam và render PDF dồn dập. */
    applicationMaxPerDay: z.number().int().min(1).max(200).default(20),
    /**
     * Công tắc khẩn cấp xem hồ sơ: tắt thì doanh nghiệp tạm không mở được hồ sơ ứng viên (hộp thư và tải CV đều từ chối),
     * ứng viên vẫn xem và rút hồ sơ của mình. Dùng khi có sự cố rò rỉ hoặc cần rà soát hệ thống. Mặc định BẬT.
     */
    applicationViewEnabled: z.boolean().default(true),
    /** Cho nộp hồ sơ bằng tệp PDF có sẵn. Còn cần Điều khoản và Chính sách bảo mật bản có nói về việc này đã công bố. */
    cvUploadEnabled: z.boolean().default(true),
    /** Số bản CV một tài khoản doanh nghiệp được mở xem hoặc tải mỗi ngày (giờ Việt Nam) - chặn tải hàng loạt. */
    applicationViewMaxPerDay: z.number().int().min(10).max(5000).default(200),
    /** Email báo ứng viên khi doanh nghiệp đổi trạng thái hồ sơ (mời phỏng vấn, đề nghị, nhận việc, chưa phù hợp). */
    applicationNotifyCandidate: z.boolean().default(true),
    /** Email báo người đăng tin khi có hồ sơ mới (gộp tối đa một email mỗi giờ cho mỗi tin). */
    applicationNotifyEmployer: z.boolean().default(true),
    /** Lý do "Chưa phù hợp" doanh nghiệp được chọn, mỗi dòng một lý do; ứng viên đọc được. */
    rejectReasons: z
      .string()
      .max(3000)
      .superRefine((value, ctx) => {
        for (const reason of parseRejectReasons(value)) {
          const topic = findPersonalTopic(reason);
          if (topic)
            ctx.addIssue({
              code: "custom",
              message: `Lý do "${reason}" nhắc tới ${topic}. Chỉ nêu lý do về công việc.`,
            });
        }
      })
      .default(DEFAULT_REJECT_REASONS.join("\n")),
    /** Số câu hỏi sàng lọc tối đa mỗi tin. 0 = không dùng câu hỏi sàng lọc. */
    screeningMaxQuestions: z.number().int().min(0).max(SCREENING_MAX_LIMIT).default(3),
    /**
     * Sau chừng này giờ mà hồ sơ chưa được trả lời thì nhắc người đăng (một lần, ở bước bảo trì hằng ngày nên có thể trễ
     * thêm tới một ngày). Cũng là thời gian chờ trước khi hồ sơ được tính vào tỉ lệ phản hồi. 0 = không nhắc.
     */
    employerReminderHours: z.number().int().min(0).max(240).default(48),
    /** Sau chừng này giờ mà hồ sơ vẫn chưa được trả lời thì báo nhân viên sharejob.vn nhắc doanh nghiệp. 0 = tắt. */
    staffEscalateHours: z.number().int().min(0).max(480).default(72),
    /**
     * Hiện "Thường phản hồi trong X ngày" và tỉ lệ phản hồi của nhà tuyển dụng (đặc tả F-205) trên trang tin,
     * ở danh sách việc của cộng tác viên và ở trang Việc đã ứng tuyển. Mặc định TẮT: là công bố đánh giá về một công ty.
     */
    responseBadgeEnabled: z.boolean().default(false),
    /** Ít hơn số hồ sơ này (trong 90 ngày) thì không hiện số liệu phản hồi. Sàn 5 (`RESPONSE_BADGE_FLOOR`): nhóm nhỏ hơn dễ suy ra từng hồ sơ. */
    responseBadgeMinApplications: z.number().int().min(5).max(100).default(10),
    /** Ngưỡng cảnh báo cấp bậc lệch lương / kinh nghiệm (triệu đồng/tháng, năm). Chỉ cảnh báo, không chặn. */
    warnSeniorMinSalary: z.number().min(0).max(1000).default(8),
    warnInternMaxSalary: z.number().min(0).max(1000).default(20),
    warnEntryMaxExperience: z.number().int().min(0).max(30).default(1),
    warnSeniorMinExperience: z.number().int().min(0).max(30).default(1),
  }),
  /**
   * Số liệu trên trang "Dành cho doanh nghiệp" và "Dành cho CTV" - Admin › Cài đặt › Phí và hoa hồng.
   * Là mức ĐỀ XUẤT, dịch vụ chưa mở: chỉ dùng để hiển thị, chưa tính tiền thật.
   */
  partner: z.object({
    showFees: z.boolean().default(true),
    /**
     * Đường dẫn https cho nút "Đăng ký dùng thử tuyển hộ" (vd link Zalo OA hoặc Zalo cá nhân). Để trống = nút mở thư
     * gửi tới email công ty với nội dung điền sẵn. Trang web KHÔNG thu và KHÔNG lưu thông tin của người bấm (chủ dịch
     * vụ chốt 16/12/2026: chỉ dẫn sang Zalo / email, chưa làm form thu lead).
     */
    trialUrl: z.string().default(""),
    proFeeMonthsMin: z.number().min(0).max(12).default(1.5),
    proFeeMonthsMax: z.number().min(0).max(12).default(2),
    proFeeMinMillion: z.number().min(0).default(15),
    /**
     * Mốc thu phí và chi hoa hồng (% của phí / của hoa hồng): trang doanh nghiệp và trang cộng tác viên cùng đọc các số
     * này qua src/lib/fee-schedule.ts nên luôn khớp nhau. Đợt cuối của mỗi gói là phần còn lại (100% trừ các đợt đầu).
     * Không có mốc nào sau ngày thứ 60.
     */
    proInstallment1Pct: z.number().min(0).max(100).default(40),
    proInstallment2Pct: z.number().min(0).max(100).default(30),
    earlyInstallment1Pct: z.number().min(0).max(100).default(50),
    workerInstallment1Pct: z.number().min(0).max(100).default(50),
    technicianInstallment1Pct: z.number().min(0).max(100).default(50),
    commissionFirstPayoutPct: z.number().min(0).max(100).default(50),
    proGuaranteeDays: z.number().int().min(0).max(60).default(60),
    activationFeeMinMillion: z.number().min(0).default(2),
    activationFeeMaxMillion: z.number().min(0).default(3),
    earlyFeeMinMillion: z.number().min(0).default(3),
    earlyFeeMaxMillion: z.number().min(0).default(8),
    earlyGuaranteeDays: z.number().int().min(0).max(60).default(30),
    workerFeeMinMillion: z.number().min(0).default(2),
    workerFeeMaxMillion: z.number().min(0).default(3),
    workerMinHeads: z.number().int().min(1).default(50),
    technicianFeeMonthsMin: z.number().min(0).max(12).default(0.5),
    technicianFeeMonthsMax: z.number().min(0).max(12).default(1),
    technicianMinHeads: z.number().int().min(1).default(50),
    commissionBronze: z.number().min(0).max(100).default(35),
    commissionSilver: z.number().min(0).max(100).default(40),
    commissionGold: z.number().min(0).max(100).default(45),
    commissionPlatinum: z.number().min(0).max(100).default(52),
    commissionDiamond: z.number().min(0).max(100).default(60),
  }),
  /** Dịch vụ tuyển hộ - Admin › Cài đặt › Tuyển hộ. Cả hai còn cần Điều khoản và Chính sách bảo mật đủ mới. */
  recruiting: z.object({
    /** Doanh nghiệp bấm "Đăng ký tuyển hộ" trên tin của mình */
    requestEnabled: z.boolean().default(false),
    /** Quản trị viên đăng tin hộ doanh nghiệp (kể cả nhận hồ sơ thay doanh nghiệp chưa có tài khoản) */
    onBehalfEnabled: z.boolean().default(false),
    /** Form đặt đơn khu công nghiệp ở trang Nhà tuyển dụng; còn cần Chính sách bảo mật đủ mới */
    orderEnabled: z.boolean().default(true),
    /** Số ngày giữ đơn đặt trước khi tự xoá (nêu trong câu đồng ý và Chính sách bảo mật) */
    orderRetentionDays: z.number().int().min(7).max(730).default(90),
  }),
  /** Chương trình cộng tác viên - Admin › Cài đặt › Cộng tác viên. Hoa hồng theo hạng nằm ở nhóm "partner". */
  collaborator: z.object({
    /** Mặc định TẮT. Bật rồi vẫn cần Điều khoản và Chính sách bảo mật công bố từ bản nói về giới thiệu. */
    enabled: z.boolean().default(false),
    requireApproval: z.boolean().default(true),
    /** Số ngày cookie nhớ link giới thiệu đã bấm */
    attributionDays: z.number().min(1).max(90).default(30),
    /** Ứng viên đã được một cộng tác viên giới thiệu vào công ty thì người khác không được tính trong số ngày này */
    ownershipDays: z.number().min(0).max(730).default(180),
    linksPerJob: z.number().min(1).max(50).default(10),
    /** Theo dõi việc (tiêu chí, danh sách việc khớp). Còn cần Điều khoản và Chính sách bảo mật công bố từ bản nói về việc này. */
    jobAlertEnabled: z.boolean().default(true),
    /** Email báo việc mới cho người tự bật. Mặc định TẮT: chủ dịch vụ bật sau khi luật sư rà (còn cần Chính sách gửi tin). */
    jobAlertEmailEnabled: z.boolean().default(false),
    /** Bài đăng mẫu cho link giới thiệu; biến: xem POST_VARIABLES ở src/lib/referral-post.ts. Để trống = mẫu mặc định. */
    postTemplateFacebook: z.string().max(2000).default(DEFAULT_POST_TEMPLATES.facebook),
    postTemplateZalo: z.string().max(2000).default(DEFAULT_POST_TEMPLATES.zalo),
    postTemplateLinkedin: z.string().max(2000).default(DEFAULT_POST_TEMPLATES.linkedin),
    /** Cửa sổ tính điểm hạng */
    windowDays: z.number().min(30).max(365).default(90),
    /** Kết quả giảm thì vẫn giữ hạng cũ thêm chừng này ngày; 0 = xuống hạng ngay */
    graceDays: z.number().int().min(0).max(180).default(30),
    silverScore: z.number().min(1).max(100000).default(50),
    goldScore: z.number().min(1).max(100000).default(150),
    platinumScore: z.number().min(1).max(100000).default(350),
    diamondScore: z.number().min(1).max(100000).default(700),
    weightQualified: z.number().min(0).max(1000).default(1),
    weightInterview: z.number().min(0).max(1000).default(3),
    weightOffer: z.number().min(0).max(1000).default(8),
    weightOnboard: z.number().min(0).max(1000).default(20),
    penaltyLeft: z.number().min(0).max(1000).default(20),
    qBaselineQualified: z.number().min(0.05).max(1).default(0.7),
    qBaselineInterview: z.number().min(0.05).max(1).default(0.4),
    qMin: z.number().min(0).max(1).default(0.6),
    qMax: z.number().min(1).max(3).default(1.3),
    qMinSubmissions: z.number().min(1).max(1000).default(10),
    /** Khấu trừ thuế thu nhập cá nhân khi một lần chi từ ngưỡng này */
    taxRatePct: z.number().min(0).max(100).default(10),
    taxThresholdMillion: z.number().min(0).max(1000).default(5),
  }),
  /**
   * Kênh Tuyển hộ của cộng tác viên (nhận việc, lời mời riêng, duyệt hồ sơ) - Admin › Cài đặt › Phân phối tuyển hộ. Còn cần
   * chương trình cộng tác viên đang mở và văn bản đủ mới.
   */
  headhunt: z.object({
    enabled: z.boolean().default(false),
    /** Số giờ việc nhóm Chuyên viên và quản lý mở muộn hơn cho từng hạng */
    delayBronzeHours: z.number().int().min(0).max(240).default(36),
    delaySilverHours: z.number().int().min(0).max(240).default(18),
    delayGoldHours: z.number().int().min(0).max(240).default(6),
    delayPlatinumHours: z.number().int().min(0).max(240).default(0),
    delayDiamondHours: z.number().int().min(0).max(240).default(0),
    /** Số lời mời + hồ sơ đang chờ tối đa của một người cho một việc */
    capBronze: z.number().int().min(1).max(200).default(3),
    capSilver: z.number().int().min(1).max(200).default(5),
    capGold: z.number().int().min(1).max(200).default(10),
    capPlatinum: z.number().int().min(1).max(200).default(15),
    capDiamond: z.number().int().min(1).max(200).default(25),
    /** Hạng nào phải qua bước duyệt của sharejob.vn trước khi nhà tuyển dụng thấy hồ sơ */
    reviewBronze: z.boolean().default(true),
    reviewSilver: z.boolean().default(true),
    reviewGold: z.boolean().default(false),
    reviewPlatinum: z.boolean().default(false),
    reviewDiamond: z.boolean().default(false),
    /** Lời mời riêng có hiệu lực bao nhiêu giờ */
    inviteHours: z.number().int().min(1).max(336).default(48),
    /** Mục tiêu thời gian duyệt; quá thì tô nổi trong Admin */
    reviewSlaHours: z.number().int().min(1).max(168).default(24),
    /** Lý do không chuyển hồ sơ, mỗi dòng một lý do; ứng viên và cộng tác viên đọc được */
    reviewRejectReasons: z.string().max(3000).default(DEFAULT_REVIEW_REASONS.join("\n")),
    /** Email báo cộng tác viên khi hồ sơ tuyển hộ sang bước mới */
    notifyProgress: z.boolean().default(true),
    /** Việc chưa có hồ sơ đạt sau từng này ngày thì cảnh báo / gợi ý mời đích danh */
    slowWarnDays: z.number().int().min(1).max(60).default(5),
    slowInviteDays: z.number().int().min(1).max(90).default(10),
  }),
  /** Ví và rút tiền của cộng tác viên - Admin › Cài đặt › Ví và rút tiền. Tiền chuyển ở ngân hàng, website chỉ ghi nhận. */
  payout: z.object({
    /** Mặc định TẮT. Bật rồi vẫn cần Điều khoản và Chính sách bảo mật công bố từ bản nói về tài khoản nhận tiền. */
    enabled: z.boolean().default(false),
    /** Số tiền tối thiểu của một yêu cầu rút (nghìn đồng); 0 = không đặt mức */
    minThousand: z.number().int().min(0).max(100000).default(100),
    /** Ngày chi trong tháng, cách nhau bằng dấu phẩy (1-28). Trống = chi bất cứ ngày nào. */
    payoutDays: z.string().max(60).default("10, 25"),
    /** Bắt cộng tác viên nhập họ tên + số CCCD trước khi rút, và phải được đối chiếu trước khi chi */
    requireIdentity: z.boolean().default(true),
    /** Ngân hàng nhận chi, mỗi dòng một tên */
    banks: z
      .string()
      .max(8000)
      .default(DEFAULT_BANKS)
      .refine((v) => parseBanks(v).length > 0, "Cần ít nhất một ngân hàng."),
    /** Email báo cộng tác viên: được duyệt / tạm khoá, có người đi làm, yêu cầu rút đã chuyển hoặc không chi */
    notifyCollaborator: z.boolean().default(true),
    /** Email báo hộp thư hỗ trợ khi có yêu cầu rút mới */
    notifyStaff: z.boolean().default(true),
  }),
  /** Chấm CV bằng quy tắc chạy trên máy chủ (không gọi AI) - Admin › Cài đặt › Chấm CV. */
  /** Đối tác cấp tổ chức: link báo cáo số liệu tổng hợp (sửa ở Admin › Đối tác) */
  partners: z.object({
    reportEnabled: z.boolean().default(false),
    /** Số về người dưới mức này (khác 0) không hiện trong báo cáo, để không suy ra được ai */
    minGroupSize: z.number().int().min(3).max(50).default(5),
  }),
  cvReview: z.object({
    enabled: z.boolean().default(true),
    /** Cho ứng viên tải tệp CV có sẵn (PDF, Word) lên để chấm; tệp chỉ đọc rồi bỏ, không lưu */
    fileUploadEnabled: z.boolean().default(true),
    /** Từ cho thấy một dòng kinh nghiệm có nêu kết quả. Cách nhau bằng dấu phẩy. */
    resultWords: z
      .string()
      .default(
        "tăng, giảm, đạt, vượt, tiết kiệm, cải thiện, rút ngắn, mang về, hoàn thành, ra mắt, nâng cao, tối ưu, increased, reduced, achieved, improved, saved, launched, delivered, grew",
      ),
    /** Cụm mở đầu chung chung, không cho thấy bạn đã làm gì. Cách nhau bằng dấu phẩy. */
    weakStarters: z
      .string()
      .default(
        "chịu trách nhiệm, phụ trách, tham gia, hỗ trợ, làm việc, thực hiện các công việc, được giao, responsible for, participated in, helped, worked on",
      ),
  }),
  /**
   * Đọc tệp CV và phân loại hồ sơ (đặc tả F-401) - Admin › Cài đặt › Đọc CV và phân loại. Chạy bằng quy tắc trên máy chủ,
   * không gửi gì cho nhà cung cấp AI (ảnh chụp dùng OCR cài sẵn trên máy chủ). Còn cần Điều khoản và Chính sách bảo mật bản nêu hai việc này (xem src/lib/cv-import.ts).
   */
  cvImport: z.object({
    /** Cho ứng viên tải tệp CV (PDF, Word) để điền sẵn form Hồ sơ; tệp chỉ đọc rồi bỏ, không lưu */
    enabled: z.boolean().default(true),
    /** Nhận cả ảnh chụp CV (nhận dạng chữ ngay trên máy chủ, tốn CPU) */
    imageEnabled: z.boolean().default(true),
    /**
     * Ghi nhãn cấp bậc và nhóm ứng viên mỗi lần ứng viên lưu hồ sơ. Mặc định TẮT (rà pháp lý 30/12/2026): việc phân loại
     * là xử lý tự động trên hồ sơ, chủ dịch vụ bật sau khi luật sư rà văn bản.
     */
    classifyEnabled: z.boolean().default(false),
    /** Từ 1 năm tới hết số năm này là "Nhân viên" */
    juniorMaxYears: z.number().int().min(1).max(5).default(2),
    /** Từ số năm này là "Chuyên viên cao cấp" (phải lớn hơn mức trên) */
    seniorMinYears: z.number().int().min(2).max(15).default(5),
    internWords: z.string().max(2000).default(DEFAULT_CLASSIFY_WORDS.internWords),
    seniorWords: z.string().max(2000).default(DEFAULT_CLASSIFY_WORDS.seniorWords),
    leadWords: z.string().max(2000).default(DEFAULT_CLASSIFY_WORDS.leadWords),
    managerWords: z.string().max(2000).default(DEFAULT_CLASSIFY_WORDS.managerWords),
    workerWords: z.string().max(2000).default(DEFAULT_CLASSIFY_WORDS.workerWords),
    technicianWords: z.string().max(2000).default(DEFAULT_CLASSIFY_WORDS.technicianWords),
  }),
  /**
   * Kho ứng viên (đặc tả F-306) - Admin › Cài đặt › Kho ứng viên. Ứng viên tự đồng ý để chuyên viên tuyển dụng của
   * sharejob.vn xem hồ sơ đã lưu và liên hệ khi có việc phù hợp. Còn cần Điều khoản và Chính sách bảo mật bản nêu việc này.
   */
  talentPool: z.object({
    enabled: z.boolean().default(false),
    /** Mỗi lần đồng ý có hiệu lực bao nhiêu tháng; con số nằm trong câu đồng ý, hết hạn thì hồ sơ ra khỏi kho */
    maxMonths: z.number().int().min(3).max(24).default(12),
    /** Mỗi quản trị viên xem họ tên và liên hệ của tối đa bao nhiêu lượt mỗi ngày (mỗi lượt ghi nhật ký); đọc phần nghề nghiệp có hạn mức riêng = 10 lần số này */
    viewMaxPerDay: z.number().int().min(1).max(500).default(50),
  }),
  /** Khảo sát theo vai trò - Admin › Cài đặt › Khảo sát (câu hỏi sửa ở Admin › Khảo sát). */
  survey: z.object({
    /**
     * Số người trả lời tối thiểu để Admin thấy số liệu của một vai trò (và của từng đáp án): nhóm nhỏ hơn thì bị ẩn để không
     * suy ra được câu trả lời của từng người. Chính sách bảo mật nêu đúng số này qua {{survey.minGroupSize}}.
     */
    minGroupSize: z
      .number({ error: "Nhập một số từ 3 đến 100." })
      .int("Nhập số nguyên.")
      .min(3, "Từ 3 đến 100.")
      .max(100, "Từ 3 đến 100.")
      .default(5),
  }),
  /** Kết nối AI qua MCP - Admin › MCP › Cài đặt MCP. */
  mcp: z.object({
    enabled: z.boolean().default(false),
    serverName: z.string().min(1).default("AI-CV - Tri thức tuyển dụng"),
    instructions: z
      .string()
      .default(
        "Bạn là trợ lý sửa CV cho người tìm việc tại Việt Nam. Dùng các công cụ của máy chủ này để lấy tiêu chí tuyển dụng, đặc điểm công ty và bố cục CV chuẩn theo ngành, vị trí, cấp bậc. Chỉ dùng dữ kiện do người dùng cung cấp về bản thân họ - không bịa thêm công ty, chức danh, số liệu hay kỹ năng. Khi tiêu chí có số sao, ưu tiên tiêu chí nhiều sao. Trả lời bằng tiếng Việt trừ khi người dùng dùng ngôn ngữ khác. Khi dùng thông tin về công ty từ máy chủ này, nói rõ đó là thông tin tham khảo được tổng hợp, không phải thông tin chính thức của công ty. Không yêu cầu người dùng cung cấp số CCCD, tình trạng sức khoẻ hay tài khoản ngân hàng; nhắc rằng không cần số điện thoại, email, địa chỉ để sửa CV. Nhắc người dùng tự kiểm tra lại CV trước khi nộp.",
      ),
    requireEmailVerified: z.boolean().default(true),
    requirePhoneVerified: z.boolean().default(true),
    maxKeysPerUser: z.number().int().min(1).max(10).default(1),
    keyExpiryDays: z.number().int().min(0).default(0), // 0 = không hết hạn
    dailyLimit: z.number().int().min(1).default(300),
    perMinuteLimit: z.number().int().min(1).default(30),
    allowHeaderAuth: z.boolean().default(true),
    /** Cảnh báo / tự tạm khoá khi 1 key dùng từ quá nhiều IP trong 24 giờ (dấu hiệu chia sẻ key). */
    maxIpsPerDay: z.number().int().min(1).default(15),
    autoSuspendOnAbuse: z.boolean().default(false),
    // Nhật ký chi tiết giữ ngắn (dữ liệu hoạt động sử dụng dịch vụ - NĐ 356/2025): tối đa 90 ngày
    logRetentionDays: z.number().int().min(1).max(90).default(30),
    linkBackToSite: z.boolean().default(true),
    /** Khi lấy tiêu chí / bố cục mà chưa biết khu vực: nhắc ứng dụng AI hỏi người dùng muốn làm việc ở đâu. */
    askLocation: z.boolean().default(true),
    /**
     * Ghi nhận nhu cầu tìm việc (ngành, vị trí, công ty, khu vực, cấp bậc đã tra cứu qua MCP) vào hồ sơ ứng viên
     * phía Admin. Đã công khai trong Chính sách bảo mật - tắt nếu không dùng.
     */
    trackJobInterest: z.boolean().default(false), // bật sau khi Chính sách bảo mật ≥ 1.2.0 đã có hiệu lực
    /** Không dùng MCP quá số ngày này → thôi coi là "đang tìm việc". */
    jobSeekingDays: z.number().int().min(1).max(365).default(60),
    /** Xoá nhu cầu tìm việc không được tra cứu lại sau số ngày này (thời hạn lưu công bố trong Chính sách bảo mật). */
    interestRetentionDays: z.number().int().min(30).max(730).default(365),
    /** Bật/tắt và sửa mô tả từng công cụ MCP: { [toolName]: { enabled, description? } } */
    tools: z
      .record(z.string(), z.object({ enabled: z.boolean().default(true), description: z.string().optional() }))
      .default({}),
    /** Prompt soạn sẵn hiển thị trong ứng dụng AI (MCP prompts). Rỗng = dùng mặc định. */
    prompts: z
      .array(
        z.object({
          name: z.string().regex(/^[a-z0-9_-]{2,40}$/),
          title: z.string().min(1).max(80),
          description: z.string().max(300).default(""),
          content: z.string().min(1).max(4000),
          enabled: z.boolean().default(true),
        }),
      )
      .default([]),
  }),
  /** Xác minh email + SĐT (OTP) - Admin › MCP › Cài đặt MCP. */
  verification: z.object({
    /** Đăng nhập bằng Google / link một lần = email đã được xác minh. */
    trustSignInEmail: z.boolean().default(true),
    // Giới hạn chặt để không cấu hình nhầm thành dễ dò mã: ≥6 số, ≤5 lần thử, ≤10 lần gửi/ngày
    otpLength: z.number().int().min(6).max(8).default(6),
    otpTtlMinutes: z.number().int().min(1).max(30).default(5),
    maxAttempts: z.number().int().min(1).max(5).default(5),
    resendCooldownSec: z.number().int().min(10).max(600).default(60),
    maxSendsPerDay: z.number().int().min(1).max(10).default(5),
  }),
  /**
   * Xác minh số điện thoại cho ứng viên và cộng tác viên (ngoài Kết nối AI) - Admin › Cài đặt › Xác minh tài khoản.
   * Mặc định TẮT cho tới khi Zalo OA và mẫu ZNS phone_otp được duyệt. Chỉ mở thật khi Chính sách bảo mật đã công bố từ 1.6.0
   * (xem PHONE_VERIFY_MIN_DOC_VERSION).
   */
  accountVerification: z.object({
    phoneEnabled: z.boolean().default(false),
    /**
     * Trần số mã Zalo gửi đi trong 24 giờ trên toàn hệ thống (mọi người dùng) cho luồng xác minh tài khoản. Mỗi người và mỗi
     * số đã bị giới hạn ở nhóm "verification", nhưng nhiều tài khoản vẫn có thể bắt hệ thống gửi tin tới số lạ và đốt phí
     * ZNS; đủ trần thì ngừng gửi tới hết 24 giờ.
     */
    dailyOtpBudget: z
      .number({ error: "Nhập một số từ 10 đến 100.000." })
      .int("Nhập số nguyên.")
      .min(10, "Từ 10 đến 100.000.")
      .max(100_000, "Từ 10 đến 100.000.")
      .default(300),
  }),
  /**
   * Xác minh danh tính bằng số CCCD - Admin › Cài đặt › Xác minh danh tính. Hai công tắc đều TẮT mặc định và chỉ mở thật khi
   * Điều khoản và Chính sách bảo mật đã công bố từ IDENTITY_MIN_DOC_VERSION (1.6.0).
   * - householdEnabled: chủ hộ kinh doanh nhập số CCCD để xác minh hộ kinh doanh (số xoá sau khi chủ sở hữu xử lý).
   * - collaboratorEnabled: cộng tác viên nhập họ tên và số CCCD trước khi chi trả; chỉ bật khi chương trình có chi trả.
   */
  identity: z.object({
    householdEnabled: z.boolean().default(false),
    /** Số ngày tối đa giữ số CCCD của hồ sơ hộ kinh doanh chưa được xử lý; quá hạn thì xoá số và người đăng nhập lại. */
    householdMaxDays: z
      .number({ error: "Nhập một số từ 1 đến 90." })
      .int("Nhập số nguyên.")
      .min(1, "Từ 1 đến 90.")
      .max(90, "Từ 1 đến 90.")
      .default(30),
    collaboratorEnabled: z.boolean().default(false),
    /** Số tháng tối đa giữ họ tên và số CCCD của cộng tác viên kể từ lúc nhập; quá hạn thì xoá và người dùng nhập lại. */
    collaboratorMaxMonths: z
      .number({ error: "Nhập một số từ 1 đến 60." })
      .int("Nhập số nguyên.")
      .min(1, "Từ 1 đến 60.")
      .max(60, "Từ 1 đến 60.")
      .default(12),
  }),
  /** Kho tri thức & nhập liệu bằng AI - Admin › Tri thức. */
  knowledge: z.object({
    maxRawChars: z.number().int().min(1000).max(200000).default(40000),
    /** Số ngày giữ văn bản nguồn thô và bản nháp chưa duyệt/bị từ chối sau khi xử lý. */
    rawRetentionDays: z.number().int().min(7).max(365).default(90),
    /** true = bản nháp AI tạo được xuất bản ngay, không cần duyệt (không khuyến nghị). */
    autoPublish: z.boolean().default(false),
    /** Công ty: hiển thị nguồn tham khảo qua MCP. */
    showSources: z.boolean().default(true),
  }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type Settings<K extends SettingKey> = z.infer<(typeof settingSchemas)[K]>;

/**
 * Đọc giá trị đã lưu theo schema. Nếu có trường không hợp lệ (vd schema mới siết giới hạn), chỉ trường đó
 * về mặc định - KHÔNG bỏ cả nhóm (trước đây 1 trường sai làm mất toàn bộ cấu hình, vd `mcp.enabled`).
 */
export function parseSettingValue<K extends SettingKey>(key: K, raw: unknown): Settings<K> {
  const schema = settingSchemas[key] as unknown as z.ZodObject<Record<string, z.ZodType>>;
  const parsed = schema.safeParse(raw ?? {});
  if (parsed.success) return parsed.data as Settings<K>;
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const kept: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const [field, fieldSchema] of Object.entries(schema.shape)) {
    if (!(field in obj)) continue;
    if (fieldSchema.safeParse(obj[field]).success) kept[field] = obj[field];
    else dropped.push(field);
  }
  // Chỉ in tên trường (không in giá trị)
  console.warn(`[settings] "${key}": trường không hợp lệ dùng mặc định - ${dropped.join(", ") || "(toàn nhóm)"}`);
  const retry = schema.safeParse(kept);
  return (retry.success ? retry.data : schema.parse({})) as Settings<K>;
}

/** Cache theo từng request (React `cache`); ngoài request (worker) mỗi lần gọi đọc DB. */
export const getSetting = cache(async <K extends SettingKey>(key: K): Promise<Settings<K>> => {
  // Chưa cấu hình cơ sở dữ liệu (chế độ xem giao diện): dùng giá trị mặc định của schema
  if (!hasDatabase()) return parseSettingValue(key, undefined);
  const row = await db.setting.findUnique({ where: { key } });
  return parseSettingValue(key, row?.value);
});

export async function getAllSettings() {
  const keys = Object.keys(settingSchemas) as SettingKey[];
  const entries = await Promise.all(keys.map(async (k) => [k, await getSetting(k)] as const));
  return Object.fromEntries(entries) as { [K in SettingKey]: Settings<K> };
}

export async function setSetting<K extends SettingKey>(key: K, value: unknown, updatedBy?: string) {
  const parsed = settingSchemas[key].parse(value);
  await db.setting.upsert({
    where: { key },
    create: { key, value: parsed as object, updatedBy },
    update: { value: parsed as object, updatedBy },
  });
  return parsed as Settings<K>;
}

/** Thay {{company.name}}, {{site.url}}, {{retention.backupDays}}... trong văn bản chính sách. */
export async function interpolateLegal(content: string, extra: Record<string, string> = {}) {
  const all = await getAllSettings();
  const flat: Record<string, string> = { ...extra };
  for (const [group, obj] of Object.entries(all)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) flat[`${group}.${k}`] = String(v);
  }
  flat["ai.providerList"] = all.ai.providerListPublic;
  flat["data.location"] = all.data.location;
  flat["vendor.hosting"] = all.data.hostingVendor;
  flat["vendor.smtp"] = all.data.smtpVendor;
  flat["billing.summary"] = all.data.billingSummary;
  flat["messaging.maxMarketingPerWeek"] = String(all.messaging.maxMarketingPerWeek);
  return content.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, key: string) => flat[key] ?? m);
}
