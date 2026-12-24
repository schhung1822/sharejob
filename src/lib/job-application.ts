/**
 * Ứng tuyển qua sharejob.vn: phần thuần (không DB) dùng chung cho server và giao diện.
 * Ứng viên nộp MỘT CV đã tạo (bản PDF chụp tại lúc nộp) kèm lời nhắn tuỳ chọn cho nhà tuyển dụng của tin.
 * Không có AI trong luồng này.
 */
import { z } from "zod";
import { findPostingWarnings } from "@/lib/job-posting";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";

export const APPLICATION_STATUSES = [
  "SUBMITTED",
  "VIEWED",
  "SHORTLISTED",
  "INTERVIEW",
  "OFFERED",
  "HIRED",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type ApplicationStatusKey = (typeof APPLICATION_STATUSES)[number];

/** Mã ngắn để quản trị viên khớp bản CV đã gửi cho doanh nghiệp với email báo rút hồ sơ. */
export const applicationCode = (id: string) => id.slice(-8).toUpperCase();

/** Nhãn trạng thái ở phía ứng viên: hồ sơ sharejob.vn nhận thay thì người mở xem không phải nhà tuyển dụng. */
export const applicantStatusLabel = (status: ApplicationStatusKey, managed: boolean) =>
  managed && status === "VIEWED" ? "sharejob.vn đã xem" : APPLICATION_STATUS_LABELS[status];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatusKey, string> = {
  SUBMITTED: "Đã nộp",
  VIEWED: "Nhà tuyển dụng đã xem",
  SHORTLISTED: "Vào danh sách rút gọn",
  INTERVIEW: "Mời phỏng vấn",
  OFFERED: "Đã gửi đề nghị",
  HIRED: "Đã nhận việc",
  REJECTED: "Chưa phù hợp",
  WITHDRAWN: "Đã rút",
};

export type ApplicationTone = "neutral" | "success" | "warning" | "danger" | "brand" | "info";
export const APPLICATION_STATUS_TONES: Record<ApplicationStatusKey, ApplicationTone> = {
  SUBMITTED: "neutral",
  VIEWED: "info",
  SHORTLISTED: "brand",
  INTERVIEW: "brand",
  OFFERED: "success",
  HIRED: "success",
  REJECTED: "danger",
  WITHDRAWN: "neutral",
};

/** Hồ sơ còn hiệu lực với nhà tuyển dụng (chưa rút). */
export const isApplicationActive = (status: ApplicationStatusKey) => status !== "WITHDRAWN";

export const APPLICATION_MESSAGE_MAX = 1000;
/** Bản PDF lớn hơn mức này (thường do ảnh quá nặng) thì không nhận - tránh phình cơ sở dữ liệu. */
export const APPLICATION_PDF_MAX_BYTES = 8 * 1024 * 1024;

/** Dữ liệu ứng viên gửi lên khi nộp hồ sơ. `consentShare` phải là true: không có đồng ý thì không nộp. */
export const applyInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,140}$/, "Tin tuyển dụng không hợp lệ."),
  cvId: z
    .string()
    .trim()
    .regex(/^[a-z0-9]{10,40}$/i, "Chọn một CV để nộp."),
  message: z
    .string()
    .trim()
    .max(APPLICATION_MESSAGE_MAX, `Lời nhắn tối đa ${APPLICATION_MESSAGE_MAX} ký tự.`)
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE)
    .default(""),
  consentShare: z.literal(true, "Bạn cần đồng ý chia sẻ CV với nhà tuyển dụng thì mới nộp được."),
  /**
   * Đúng câu đồng ý đã hiển thị cho ứng viên (`buildApplicationConsent`). Máy chủ dựng lại câu này từ dữ liệu trong DB và
   * chỉ nhận khi trùng khớp: bằng chứng đồng ý (mã băm) luôn là của đúng câu người dùng đã đọc.
   */
  consentText: z.string().max(2000),
  /**
   * Câu hỏi sàng lọc đúng như ứng viên đã thấy và câu trả lời của họ. Máy chủ đối chiếu câu hỏi với tin trong DB và bắt
   * trả lời đủ; câu trả lời là ô văn bản tự do nên không được có số giấy tờ.
   */
  screening: z
    .array(
      z.object({
        question: z.string().max(200),
        answer: z
          .string()
          .trim()
          .max(500, "Mỗi câu trả lời tối đa 500 ký tự.")
          .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE),
      }),
    )
    .max(10)
    .default([]),
  /**
   * Câu đồng ý chia sẻ với người giới thiệu (`buildReferralConsent`) - chỉ có khi ứng viên tích ô riêng, không bắt buộc.
   * Máy chủ dựng lại và chỉ ghi nhận khi trùng khớp.
   */
  referralText: z.string().max(3000).optional(),
  /** Mã lời mời riêng (kênh Tuyển hộ) trên đường dẫn trang nộp */
  inviteCode: z
    .string()
    .regex(/^[a-z0-9]{16}$/, "Lời mời không hợp lệ.")
    .optional(),
});
export type ApplyInput = z.infer<typeof applyInputSchema>;

/** Nộp bằng tệp tải lên: như nộp CV đã tạo nhưng không có mã CV (tệp đi kèm trong FormData). */
export const applyUploadSchema = applyInputSchema.omit({ cvId: true });

/** Bản Điều khoản và Chính sách bảo mật tối thiểu (đã công bố) để nhận hồ sơ: bản này có mục 4b.7 và 4c về hồ sơ ứng viên. */
export const APPLICATION_MIN_DOC_VERSION = "1.4.0";
export const APPLICATION_DOCS_OUTDATED_MESSAGE =
  "Hiện chưa nhận hồ sơ được vì Điều khoản dịch vụ và Chính sách bảo mật đang được cập nhật. Bạn quay lại sau nhé.";
export const APPLICATION_CONSENT_CHANGED_MESSAGE =
  "Nội dung đồng ý đã thay đổi từ lúc bạn mở trang (tên CV, tên công ty hoặc thời hạn lưu). Bạn tải lại trang, đọc lại rồi nộp nhé.";

/** "1.4.0" → [1, 4, 0], kèm bản tiền phát hành ("1.4.0-rc1") nếu có; chuỗi lạ → null. */
export function parseSemver(version: string): { core: [number, number, number]; pre: boolean } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(version.trim());
  return m ? { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: Boolean(m[4]) } : null;
}

/** -1 / 0 / 1 như so sánh semver (bản tiền phát hành nhỏ hơn bản chính thức cùng số); không đọc được → null. */
export function compareSemver(a: string, b: string): -1 | 0 | 1 | null {
  const x = parseSemver(a);
  const y = parseSemver(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) {
    if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1;
  }
  if (x.pre === y.pre) return 0;
  return x.pre ? -1 : 1;
}

/** Văn bản pháp lý đã công bố có phiên bản từ `min` trở lên không? Thiếu hoặc không đọc được phiên bản → không. */
export function isDocVersionAtLeast(version: string | null | undefined, min = APPLICATION_MIN_DOC_VERSION): boolean {
  if (!version) return false;
  const c = compareSemver(version, min);
  return c !== null && c >= 0;
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Ai nhận hồ sơ. Câu cho tin thường giữ nguyên từng chữ như các bản đã ghi mã băm. */
function recipientClause(input: { company: string; jobTitle: string; viaPlatform?: boolean }): string {
  const company = oneLine(input.company);
  return input.viaPlatform
    ? `với sharejob.vn, đơn vị nhận hồ sơ thay ${company} cho tin "${oneLine(input.jobTitle)}", để sharejob.vn xem, sàng lọc và gửi cho ${company} xét tuyển cho vị trí này.`
    : `với người đăng tin "${oneLine(input.jobTitle)}", nhân danh ${company}, để họ xét tuyển cho vị trí này.`;
}

/**
 * Câu đồng ý chia sẻ CV, đúng từng chữ: form hiển thị câu này, máy chủ dựng lại từ dữ liệu trong DB (tên tin, tên công ty
 * của tin, tên CV đã chọn, thời hạn lưu hiện hành) rồi lưu mã băm SHA-256 làm bằng chứng. Chỉ một mục đích: chia sẻ gì
 * với ai (kèm thời hạn lưu của sharejob.vn); việc đã đọc chính sách nằm ở câu riêng bên dưới ô chọn.
 */
export function buildApplicationConsent(input: {
  company: string;
  jobTitle: string;
  cvTitle: string;
  retentionDays: number;
  /** Số câu hỏi sàng lọc ứng viên trả lời khi nộp */
  questionCount?: number;
  /** sharejob.vn nhận hồ sơ thay doanh nghiệp chưa có tài khoản */
  viaPlatform?: boolean;
}): string {
  const questions = input.questionCount ?? 0;
  const what = questions
    ? `(bản PDF chụp lúc nộp), lời nhắn của tôi (nếu có) và câu trả lời của tôi cho ${questions} câu hỏi của nhà tuyển dụng`
    : "(bản PDF chụp lúc nộp) và lời nhắn của tôi (nếu có)";
  return (
    `Tôi đồng ý chia sẻ CV "${oneLine(input.cvTitle)}" ${what} ${recipientClause(input)} ` +
    `sharejob.vn giữ ${questions ? "bản đã gửi và câu trả lời" : "bản đã gửi"} khi tin còn hiển thị và tối đa ${input.retentionDays} ngày sau khi tin đóng, bị từ chối hoặc hết hạn.`
  );
}

/** Câu đồng ý khi nộp bằng tệp PDF tải lên - cùng cách dùng với `buildApplicationConsent`, nêu đúng tên tệp. */
export function buildUploadConsent(input: {
  company: string;
  jobTitle: string;
  fileName: string;
  retentionDays: number;
  questionCount?: number;
  viaPlatform?: boolean;
}): string {
  const questions = input.questionCount ?? 0;
  const what = questions
    ? `họ tên trong tài khoản của tôi, lời nhắn (nếu có) và câu trả lời của tôi cho ${questions} câu hỏi của nhà tuyển dụng`
    : "họ tên trong tài khoản của tôi và lời nhắn (nếu có)";
  return (
    `Tôi đồng ý chia sẻ tệp CV "${oneLine(input.fileName)}" do tôi tải lên (toàn bộ nội dung trong tệp), ${what} ` +
    `${recipientClause(input)} ` +
    `sharejob.vn giữ ${questions ? "tệp đã gửi và câu trả lời" : "tệp đã gửi"} khi tin còn hiển thị và tối đa ${input.retentionDays} ngày sau khi tin đóng, bị từ chối hoặc hết hạn.`
  );
}

/** Tệp CV tải lên (chấm hoặc nộp): PDF tối đa 5 MB, 15 trang. Server action nhận tối đa 8 MB mỗi lần gửi. */
export const CV_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const CV_UPLOAD_MAX_PAGES = 15;
/** Điều khoản và Chính sách bảo mật tối thiểu để nhận hồ sơ bằng tệp: bản này nói về tệp ứng viên tải lên. */
export const UPLOAD_MIN_DOC_VERSION = "1.7.0";

/** Tên tệp dùng để hiển thị và đưa vào câu đồng ý: bỏ đường dẫn, ký tự điều khiển; tối đa 120 ký tự. */
export function uploadFileTitle(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = oneLine(base.normalize("NFC").replace(/[\p{Cc}\p{Cf}"]/gu, " "));
  if (!clean) return "CV.pdf";
  if (clean.length <= 120) return clean;
  const ext = /\.[a-z0-9]{2,5}$/i.exec(clean)?.[0] ?? "";
  return `${clean.slice(0, 120 - ext.length).trimEnd()}${ext}`;
}

/** Bốn ý "Thông tin bạn sẽ chia sẻ" trên form nộp hồ sơ - một nguồn để form và test dùng chung. */
export function applicationShareNotes(input: {
  company: string;
  retentionDays: number;
  upload?: boolean;
  questions?: boolean;
  viaPlatform?: boolean;
}) {
  const { company, retentionDays, upload, questions, viaPlatform } = input;
  const what = upload
    ? "Đúng tệp PDF bạn tải lên, giữ nguyên mọi thứ trong tệp (họ tên, thông tin liên hệ, ảnh, thông tin ẩn của tệp như tên người soạn) - cùng tên tệp, họ tên trong hồ sơ tài khoản của bạn và lời nhắn (nếu có). sharejob.vn không quét virus và không sửa nội dung tệp."
    : "CV bạn chọn dưới dạng bản PDF chụp ngay lúc nộp - gồm họ tên, email, số điện thoại, ảnh chân dung (nếu CV có) và mọi thông tin có trên CV - cùng lời nhắn của bạn (nếu có).";
  return [
    {
      label: "Gì",
      text: questions ? `${what} Kèm câu trả lời của bạn cho các câu hỏi ở trên.` : what,
    },
    {
      label: "Với ai",
      text: viaPlatform
        ? `sharejob.vn nhận hồ sơ thay ${company} vì doanh nghiệp này chưa có tài khoản. Quản trị viên được phân quyền của sharejob.vn xem, tải bản PDF, sàng lọc và gửi cho ${company}; ${company} có thể dùng email, số điện thoại trên CV để liên hệ bạn và tự chịu trách nhiệm về bản họ nhận. Mỗi lần sharejob.vn mở xem hoặc tải CV đều được ghi lại và bạn thấy lần mở đầu cùng số lần tải; bạn nhận email khi trạng thái hồ sơ đổi. sharejob.vn không gửi CV của bạn cho AI.`
        : `Người đăng tin này, nhân danh ${company}. sharejob.vn kiểm duyệt nội dung tin và quản trị viên đối chiếu mã số thuế, tên pháp lý họ khai với đăng ký kinh doanh, nhưng không bảo đảm người đăng là người đại diện hợp pháp của doanh nghiệp. Họ xem và tải được bản PDF, dùng email, số điện thoại trên CV để liên hệ bạn, và tự chịu trách nhiệm về dữ liệu họ nhận. ${questions ? "Họ tên, tên CV, lời nhắn và câu trả lời của bạn hiện trong hộp thư hồ sơ của họ" : "Họ tên, tên CV và lời nhắn của bạn hiện trong danh sách hồ sơ của họ"}; mỗi lần họ mở xem hoặc tải CV đều được ghi lại và bạn thấy lần mở đầu cùng số lần tải; bạn nhận email khi họ đổi trạng thái hồ sơ. sharejob.vn không gửi CV của bạn cho AI.`,
    },
    {
      label: "Bao lâu",
      text: `sharejob.vn giữ ${questions ? "bản CV và câu trả lời đã gửi" : "bản CV đã gửi"} khi tin còn hiển thị và tối đa ${retentionDays} ngày sau khi tin đóng, bị từ chối hoặc hết hạn, rồi xoá. ${viaPlatform ? `Bản đã gửi cho ${company} do họ tự quản lý theo pháp luật` : `Bản ${company} đã tải về hoặc lưu riêng do họ tự quản lý theo pháp luật và cam kết trong Điều khoản (mục 4b.7)`}; sharejob.vn không quyết định được họ giữ bao lâu.`,
    },
    {
      label: "Rút lại",
      text: `Bạn rút hồ sơ bất cứ lúc nào ở mục Việc đã ứng tuyển: ${questions ? "bản CV và câu trả lời đã gửi" : "bản CV đã gửi"} bị xoá khỏi sharejob.vn ngay, nhưng không thu hồi được bản ${viaPlatform ? `đã gửi cho ${company}` : "nhà tuyển dụng đã tải về hoặc lưu riêng"}. Chúng tôi chỉ giữ dòng ghi nhận tối thiểu (tên tin, công ty, lúc bạn đồng ý và rút, nhật ký ${viaPlatform ? "sharejob.vn" : "doanh nghiệp"} đã mở xem) để chứng minh tuân thủ. Bản sao lưu của chúng tôi hết hạn theo Chính sách bảo mật mục 7.`,
    },
  ] as const;
}

/** Ghi chú dưới danh sách CV: CV có phần do AI hỗ trợ trình bày, ứng viên tự chịu trách nhiệm về nội dung. */
export const APPLICATION_AI_NOTE =
  "CV có phần do AI hỗ trợ trình bày (nội dung được hỗ trợ bởi AI). Bạn đọc lại toàn bộ, nhất là họ tên, liên hệ và quá trình làm việc, rồi mới nộp. Bạn chịu trách nhiệm về thông tin trên CV.";

/** Lời nhắc cuối trang Việc đã ứng tuyển và trong hộp xác nhận rút hồ sơ - cùng ý với "Rút lại" và "Bao lâu" ở trên. */
export const APPLICATION_WITHDRAW_NOTE =
  "Bản CV đã gửi bị xoá khỏi sharejob.vn ngay, nhưng không thu hồi được bản nhà tuyển dụng đã tải về hoặc lưu riêng. Bản sao lưu của chúng tôi hết hạn theo Chính sách bảo mật mục 7.";

/** Câu trả lời FAQ ở /cv-ai: CV chỉ được chuyển khi chính ứng viên bấm nộp. */
export const CV_SHARING_FAQ_ANSWER =
  "Không tự động. CV nằm trong tài khoản của bạn. Chỉ khi bạn bấm nộp hồ sơ ở một tin trên sharejob.vn, bản PDF của CV bạn chọn mới được cho nhà tuyển dụng của tin đó xem và tải về. Bạn rút hồ sơ khỏi sharejob.vn được bất cứ lúc nào; bản nhà tuyển dụng đã tải về hoặc lưu riêng thì chúng tôi không thu hồi được. Bạn cũng có thể tải PDF về máy.";

/** Câu trả lời FAQ "Tôi ứng tuyển bằng cách nào?" ở trang chủ. */
export const APPLY_FAQ_ANSWER =
  'Mở tin bạn quan tâm, bấm "Ứng tuyển qua sharejob.vn", chọn một CV bạn đã tạo (hoặc tải tệp PDF có sẵn, khi form nộp có mục này) rồi nộp. sharejob.vn chuyển hồ sơ tới nhà tuyển dụng của tin; bạn theo dõi trạng thái và rút hồ sơ ở mục Việc đã ứng tuyển. CV chỉ được chuyển khi chính bạn bấm nộp.';

/** Trạng thái các ô trên form nộp hồ sơ. */
export type ApplyForm = { cvId: string; message: string; consentShare: boolean };

export type ApplyBlockReason =
  "not-published" | "expired" | "not-accepting" | "employer-unverified" | "owner-inactive" | "own-posting";

export const APPLY_BLOCK_MESSAGES: Record<ApplyBlockReason, string> = {
  "not-published": "Tin này không còn hiển thị nên không nhận hồ sơ.",
  expired: "Tin này đã hết hạn nộp hồ sơ.",
  "not-accepting": "Tin này chưa nhận hồ sơ trên sharejob.vn. Bạn xem thêm các việc khác nhé.",
  "employer-unverified":
    "Doanh nghiệp này chưa được sharejob.vn xác minh nên tin chưa nhận hồ sơ. Bạn xem thêm các việc khác nhé.",
  "owner-inactive": "Tin này tạm thời không nhận hồ sơ.",
  "own-posting": "Đây là tin do chính bạn đăng nên bạn không nộp hồ sơ cho tin này được.",
};

export type ApplyCheck = { ok: true } | { ok: false; reason: ApplyBlockReason; message: string };

/**
 * Tin này có nhận hồ sơ của người này lúc này không? Mọi nơi (trang nộp, action, nút trên tin) dùng chung một luật.
 * Thứ tự kiểm tra: tin đang hiển thị → còn hạn → tin nhận hồ sơ qua sharejob.vn → doanh nghiệp đã được
 * quản trị viên xác minh → tài khoản đăng tin còn hoạt động → không phải tin của chính mình.
 */
export function canApply(input: {
  posting: { status: string; deadline: Date | null; acceptApplications: boolean };
  /** Doanh nghiệp đăng tin đã được quản trị viên xác minh (Employer.verifiedAt khác null) */
  employerVerified: boolean;
  ownerStatus: string;
  ownerId: string;
  applicantId: string;
  now?: Date;
}): ApplyCheck {
  const block = (reason: ApplyBlockReason): ApplyCheck => ({
    ok: false,
    reason,
    message: APPLY_BLOCK_MESSAGES[reason],
  });
  const now = input.now ?? new Date();
  const { posting } = input;
  if (posting.status !== "PUBLISHED" || !posting.deadline) return block("not-published");
  if (posting.deadline.getTime() <= now.getTime()) return block("expired");
  if (!posting.acceptApplications) return block("not-accepting");
  if (!input.employerVerified) return block("employer-unverified");
  if (input.ownerStatus !== "ACTIVE") return block("owner-inactive");
  if (input.ownerId === input.applicantId) return block("own-posting");
  return { ok: true };
}

/** Điều kiện để doanh nghiệp (chủ tài khoản đăng tin) xem được hồ sơ: lấy từ tin, doanh nghiệp và cài đặt tại lúc xem. */
export type ApplicationViewContext = {
  /** Chủ tài khoản đăng tin */
  posterId: string;
  /** Tài khoản đăng tin còn hoạt động */
  posterActive: boolean;
  /** Doanh nghiệp đã được quản trị viên xác minh */
  employerVerified: boolean;
  /** Cài đặt jobs.applicationViewEnabled (công tắc khẩn cấp của admin) */
  viewEnabled: boolean;
  /**
   * Tài khoản ứng viên còn hoạt động. Ứng viên đã xoá tài khoản (đang chờ job xoá cứng) thì doanh nghiệp không xem được
   * nữa - cửa sổ chờ job không được kéo dài quyền xem.
   */
  applicantActive: boolean;
  /**
   * Tin của doanh nghiệp chưa có tài khoản: sharejob.vn nhận hồ sơ thay (`Employer.managed`). Khi đó chủ tin là tài khoản
   * hệ thống và chỉ quản trị viên có quyền `applications.handle` (`viewerHandles`) được xem.
   */
  platformManaged?: boolean;
  viewerHandles?: boolean;
};

export type ApplicationViewerRole = "applicant" | "employer" | "platform";

/**
 * Ai đang xem bản PDF của hồ sơ, và có được xem không? Một chỗ duy nhất quyết định quyền xem hồ sơ (route tải file,
 * trang hộp thư, action đổi trạng thái đều dùng):
 * - ứng viên đã nộp: luôn xem lại được hồ sơ của mình;
 * - doanh nghiệp: chỉ chủ tài khoản đăng tin đó, khi doanh nghiệp đã được xác minh, tài khoản đăng tin và tài khoản ứng viên
 *   còn hoạt động, công tắc xem hồ sơ đang bật và hồ sơ chưa rút;
 * - sharejob.vn nhận thay (`platformManaged`): chỉ quản trị viên được phân quyền, cùng các điều kiện còn lại; ứng viên đã
 *   đồng ý câu nói rõ việc này khi nộp;
 * - hồ sơ tuyển hộ đang chờ sharejob.vn duyệt (`heldAt`): chỉ ứng viên; người duyệt cũng không mở CV;
 * - người khác (kể cả quản trị viên, với tin không nhận thay): không.
 * Không có `ctx` thì chỉ ứng viên.
 */
export function applicationViewerRole(
  viewerId: string,
  /** `heldAt`: hồ sơ tuyển hộ sharejob.vn chưa chuyển - nhà tuyển dụng không được xem, như thể hồ sơ không tồn tại */
  application: { applicantId: string; status: string; heldAt?: Date | null },
  ctx?: ApplicationViewContext,
): ApplicationViewerRole | null {
  if (application.applicantId === viewerId) return "applicant";
  const open =
    ctx &&
    ctx.posterActive &&
    ctx.employerVerified &&
    ctx.viewEnabled &&
    ctx.applicantActive &&
    !application.heldAt &&
    application.status !== "WITHDRAWN";
  if (!open) return null;
  if (ctx.platformManaged) return ctx.viewerHandles ? "platform" : null;
  return ctx.posterId === viewerId ? "employer" : null;
}

export function canViewApplicationFile(
  viewerId: string,
  application: { applicantId: string; status?: string },
  ctx?: ApplicationViewContext,
): boolean {
  return applicationViewerRole(viewerId, { status: "SUBMITTED", ...application }, ctx) !== null;
}

/* ---------------- Doanh nghiệp xử lý hồ sơ (phần 2) ---------------- */

/** Trạng thái doanh nghiệp được đặt. "Đã nộp" và "Đã rút" do hệ thống / ứng viên đặt. */
export const EMPLOYER_STATUSES = ["VIEWED", "SHORTLISTED", "INTERVIEW", "OFFERED", "HIRED", "REJECTED"] as const;
export type EmployerStatus = (typeof EMPLOYER_STATUSES)[number];

/** Đổi sang các trạng thái này thì báo ứng viên bằng email (không báo "đã xem": bước đó tự động). */
export const STATUS_NOTIFY_STATUSES: readonly ApplicationStatusKey[] = [
  "SHORTLISTED",
  "INTERVIEW",
  "OFFERED",
  "HIRED",
  "REJECTED",
];

/** Cụm từ nối vào câu "Hồ sơ của bạn cho vị trí ... tại ... {statusText}" trong email báo ứng viên. */
export const STATUS_NOTICE_TEXT: Partial<Record<ApplicationStatusKey, string>> = {
  SHORTLISTED: "đã vào danh sách rút gọn",
  INTERVIEW: "được mời phỏng vấn",
  OFFERED: "đã nhận đề nghị làm việc",
  HIRED: "đã được nhận việc",
  REJECTED: "chưa phù hợp với vị trí này",
};

export const STATUS_NOTE_MAX = 300;
export const STATUS_NOTE_LINK_MESSAGE =
  "Ghi chú không chứa đường dẫn. Bạn viết địa điểm, thời gian hoặc cách liên hệ bằng chữ để ứng viên dễ kiểm chứng.";

const LINK =
  /(?:https?:\/\/|www\.|(?<![\p{L}\p{N}])[a-z0-9-]+\.(?:com|net|org|vn|io|me|co|info|xyz|top|club|online|site|app|link|ly|gl|cc)(?![\p{L}\p{N}]))/iu;

/** Địa chỉ email là thông tin liên hệ được phép; gỡ ra trước khi dò đường dẫn để phần tên miền của email không bị tính là link. */
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

/** Nhóm cảnh báo của tin tuyển dụng cũng cấm trong ghi chú gửi ứng viên (phân biệt đối xử, thu tiền). Thông tin liên hệ thì được. */
const NOTE_FORBIDDEN_RULES = new Set([
  "gender",
  "age",
  "hometown",
  "appearance",
  "family",
  "belief",
  "fee",
  "disability",
]);

/**
 * Kiểm tra ghi chú doanh nghiệp gửi ứng viên cùng trạng thái hồ sơ: không số giấy tờ, không đường dẫn, không yêu cầu
 * đóng tiền, không xét giới tính / tuổi / ngoại hình... Trả câu báo lỗi, hoặc null khi hợp lệ.
 */
export function checkStatusNote(text: string): string | null {
  if (containsIdNumber(text)) return ID_NUMBER_MESSAGE;
  if (LINK.test(text.replace(EMAIL, " "))) return STATUS_NOTE_LINK_MESSAGE;
  const hit = findPostingWarnings({ title: text, requirements: "", description: "", benefits: "" }).find((w) =>
    NOTE_FORBIDDEN_RULES.has(w.key),
  );
  return hit
    ? `Ghi chú đang có nội dung không được phép (${hit.label.toLowerCase()}). sharejob.vn không cho thu tiền ứng viên hay xét giới tính, tuổi, ngoại hình, hôn nhân, quê quán.`
    : null;
}

export const updateStatusInputSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{10,40}$/i, "Hồ sơ không hợp lệ."),
  status: z.enum(EMPLOYER_STATUSES, "Chọn trạng thái hồ sơ."),
  note: z
    .string()
    .trim()
    .max(STATUS_NOTE_MAX, `Ghi chú tối đa ${STATUS_NOTE_MAX} ký tự.`)
    .superRefine((v, ctx) => {
      const message = checkStatusNote(v);
      if (message) ctx.addIssue({ code: "custom", message });
    })
    .default(""),
  /** Lịch phỏng vấn (chỉ dùng khi trạng thái là "Mời phỏng vấn"); kiểm tra chi tiết ở src/lib/interview.ts */
  interviewAt: z.string().trim().max(16, "Giờ hẹn không hợp lệ.").default(""),
  interviewPlace: z.string().trim().max(200, "Địa điểm tối đa 200 ký tự.").default(""),
  /** Vòng phỏng vấn, không bắt buộc */
  interviewRound: z.number().int().min(1, "Vòng từ 1 đến 5.").max(5, "Vòng từ 1 đến 5.").nullable().default(null),
  /** Lý do khi "Chưa phù hợp": phải thuộc danh mục của Admin (action kiểm tra) */
  rejectReason: z.string().trim().max(100, "Lý do tối đa 100 ký tự.").default(""),
  /** Đề nghị làm việc (khi "Đã gửi đề nghị" / "Đã nhận việc"): triệu đồng/tháng và ngày đi làm yyyy-mm-dd */
  offerSalary: z.string().trim().max(10, "Mức lương không hợp lệ.").default(""),
  offerStartDate: z.string().trim().max(10, "Ngày đi làm không hợp lệ.").default(""),
});
export type UpdateStatusInput = z.infer<typeof updateStatusInputSchema>;

/** Doanh nghiệp có đổi được trạng thái hồ sơ này không? Hồ sơ đã rút thì không (không còn dữ liệu để xử lý). */
export function canChangeStatus(current: ApplicationStatusKey): boolean {
  return current !== "WITHDRAWN";
}

/** Bộ lọc trạng thái trên hộp thư hồ sơ: theo đúng khoá trạng thái, hoặc "tat-ca". */
export function parseInboxFilter(value: string | undefined): ApplicationStatusKey | null {
  return (APPLICATION_STATUSES as readonly string[]).includes(value ?? "") ? (value as ApplicationStatusKey) : null;
}

/** Hộp thư hồ sơ hiện số lần doanh nghiệp xem và tải; lời nhắc doanh nghiệp cần đọc trước khi mở CV. */
export const EMPLOYER_HANDLING_NOTES = [
  "Hồ sơ là dữ liệu cá nhân của ứng viên. Bạn chỉ dùng để xét tuyển cho đúng tin này, giữ bảo mật và không chuyển cho bên khác.",
  "Không tải hàng loạt, không dựng cơ sở dữ liệu ứng viên, không dùng thông tin liên hệ để quảng cáo. Mỗi lần bạn mở xem hoặc tải CV đều được ghi lại; ứng viên thấy thời điểm bạn mở lần đầu và số lần bạn tải.",
  "Khi ứng viên rút hồ sơ, khi bạn không tuyển họ (trừ khi họ đồng ý cho bạn lưu lại) hoặc hết nhu cầu tuyển, bạn xoá bản đã tải về hoặc lưu riêng. Nếu ứng viên rút hồ sơ sau khi bạn đã mở xem hoặc tải, chúng tôi báo cho bạn bằng email.",
  "CV có thể có phần do AI hỗ trợ trình bày (nội dung được hỗ trợ bởi AI) và do ứng viên tự chịu trách nhiệm. Bạn tự đánh giá hồ sơ, đừng chuyển CV cho công cụ AI bên ngoài khi chưa có đồng ý của ứng viên.",
] as const;

export const EMPLOYER_UNVERIFIED_MESSAGE =
  "Doanh nghiệp của bạn chưa được sharejob.vn xác minh nên chưa xem được hồ sơ. Quản trị viên đối chiếu mã số thuế và tên pháp lý bạn đã khai với đăng ký kinh doanh; xác minh xong bạn xem được hồ sơ ngay.";
export const VIEW_DISABLED_MESSAGE =
  "Hiện sharejob.vn tạm ngừng cho doanh nghiệp xem hồ sơ để rà soát hệ thống. Hồ sơ vẫn được giữ an toàn, bạn quay lại sau nhé.";
export const RECONSENT_MESSAGE =
  "Điều khoản dịch vụ hoặc Chính sách bảo mật vừa có bản mới cần bạn đồng ý. Bạn vào trang Đồng ý lại để xem và xác nhận, sau đó mở hồ sơ được ngay.";
export const VIEW_LIMIT_MESSAGE = (max: number) =>
  `Bạn đã mở hoặc tải ${max} bản CV hôm nay - đây là mức tối đa mỗi ngày để tránh tải hàng loạt. Bạn quay lại vào ngày mai nhé.`;
