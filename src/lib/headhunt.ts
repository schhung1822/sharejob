import { z } from "zod";
import { TIERS, buildReferralConsent, stageIndex, type Tier } from "@/lib/collaborator";
import { checkStatusNote } from "@/lib/job-application";
import { findPersonalTopic } from "@/lib/hiring";

/**
 * Kênh "Tuyển hộ" của cộng tác viên: nhận việc, mời đúng từng người kèm nhận xét, sharejob.vn duyệt theo hạng, theo dõi
 * từng vòng. Tách khỏi kênh "Chia sẻ link" (src/lib/collaborator.ts, cookie last-click); hai kênh dùng chung hạng, hoa hồng
 * và ví. Phần thuần: không đọc cơ sở dữ liệu. Mọi con số lấy từ Admin › Cài đặt › Phân phối tuyển hộ.
 */

/** Phiên bản văn bản tối thiểu phải công bố thì kênh Tuyển hộ mới mở (bản nói về lời mời, nhận xét và bước duyệt). */
export const HEADHUNT_MIN_TERMS_VERSION = "2.6.0";
export const HEADHUNT_MIN_PRIVACY_VERSION = "2.7.0";
/** Chính sách cookie phải nêu cookie nhớ lời mời */
export const HEADHUNT_MIN_COOKIE_VERSION = "1.4.0";

export const INVITE_CODE_LENGTH = 16;
export const INVITE_CODE_RE = /^[a-z0-9]{16}$/;
export const PITCH_MIN = 80;
export const PITCH_MAX = 800;
export const INVITE_LABEL_MAX = 40;
export const BRIEF_MAX = 3000;
/** Lời mời không dùng được giữ thêm chừng này ngày (để cộng tác viên biết kết quả) rồi xoá hẳn. */
export const INVITE_PURGE_DAYS = 7;
/** Không được giới thiệu lại người mình đã đưa đi làm trong thời gian này. */
export const REPLACED_COOLDOWN_DAYS = 365;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------
// Phân phối: ai thấy việc lúc nào, được giữ bao nhiêu hồ sơ chờ, hồ sơ nào phải duyệt
// ---------------------------------------------------------------------------

export type HeadhuntRules = {
  delayBronzeHours: number;
  delaySilverHours: number;
  delayGoldHours: number;
  delayPlatinumHours: number;
  delayDiamondHours: number;
  capBronze: number;
  capSilver: number;
  capGold: number;
  capPlatinum: number;
  capDiamond: number;
  reviewBronze: boolean;
  reviewSilver: boolean;
  reviewGold: boolean;
  reviewPlatinum: boolean;
  reviewDiamond: boolean;
};

export const delayHoursFor = (tier: Tier, r: HeadhuntRules): number =>
  ({
    DONG: r.delayBronzeHours,
    BAC: r.delaySilverHours,
    VANG: r.delayGoldHours,
    BACH_KIM: r.delayPlatinumHours,
    KIM_CUONG: r.delayDiamondHours,
  })[tier];

/** Số lời mời + hồ sơ tuyển hộ đang chờ trả lời tối đa của một người cho một việc. */
export const pendingCapFor = (tier: Tier, r: HeadhuntRules): number =>
  ({
    DONG: r.capBronze,
    BAC: r.capSilver,
    VANG: r.capGold,
    BACH_KIM: r.capPlatinum,
    KIM_CUONG: r.capDiamond,
  })[tier];

export const reviewRequiredFor = (tier: Tier, r: HeadhuntRules): boolean =>
  ({
    DONG: r.reviewBronze,
    BAC: r.reviewSilver,
    VANG: r.reviewGold,
    BACH_KIM: r.reviewPlatinum,
    KIM_CUONG: r.reviewDiamond,
  })[tier];

/**
 * Lúc việc mở cho một hạng. Chỉ nhóm phí Chuyên viên và quản lý (`pro`) mở dần theo hạng; thực tập, mới tốt nghiệp và khu
 * công nghiệp mở cho mọi hạng ngay. Người được mời đích danh không phải chờ.
 */
export function opensAt(
  job: { plan: string; openedAt: Date },
  tier: Tier,
  rules: HeadhuntRules,
  invited = false,
): Date {
  if (invited || job.plan !== "pro") return job.openedAt;
  return new Date(job.openedAt.getTime() + delayHoursFor(tier, rules) * HOUR_MS);
}

/** Hạng cao không được mở muộn hơn hạng thấp: kiểm tra khi lưu cài đặt. */
export function delaysAreOrdered(r: HeadhuntRules): boolean {
  const hours = TIERS.map((t) => delayHoursFor(t, r));
  return hours.every((h, i) => i === 0 || h <= hours[i - 1]!);
}

/** Việc chậm có hồ sơ đạt: 0 = bình thường, 1 = cần để ý, 2 = nên mời đích danh cộng tác viên hạng cao. */
export function slowLevel(
  job: { openedAt: Date; qualified: number },
  cfg: { slowWarnDays: number; slowInviteDays: number },
  now: Date,
): 0 | 1 | 2 {
  if (job.qualified > 0) return 0;
  const days = (now.getTime() - job.openedAt.getTime()) / DAY_MS;
  return days >= cfg.slowInviteDays ? 2 : days >= cfg.slowWarnDays ? 1 : 0;
}

/** Hồ sơ "đạt": đã qua bước duyệt của sharejob.vn, hoặc nhà tuyển dụng đưa vào danh sách rút gọn trở lên. */
export const isQualified = (r: { stage: string; review?: string }): boolean =>
  r.review === "APPROVED" || stageIndex(r.stage) >= stageIndex("SHORTLISTED");

// ---------------------------------------------------------------------------
// Lời mời
// ---------------------------------------------------------------------------

/** Mời lại được nhiều lần nhưng một lời mời không sống quá số ngày này kể từ lúc tạo. */
export const INVITE_MAX_DAYS = 14;
export const inviteLimit = (createdAt: Date): Date => new Date(createdAt.getTime() + INVITE_MAX_DAYS * DAY_MS);

/** Cookie httpOnly nhớ mã lời mời theo tin, dạng `slug:mã|slug:mã`, mục mới nhất đứng đầu. */
export const INVITE_COOKIE = "aicv_invite";
const INVITE_COOKIE_MAX_JOBS = 5;

export function parseInviteCookie(value: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (value ?? "").slice(0, 1000).split("|")) {
    const [slug, code] = part.split(":");
    if (slug && code && /^[a-z0-9-]{1,140}$/.test(slug) && INVITE_CODE_RE.test(code) && !out.has(slug))
      out.set(slug, code);
  }
  return out;
}

export function writeInviteCookie(value: string | undefined, slug: string, code: string): string {
  const map = parseInviteCookie(value);
  map.delete(slug);
  return [[slug, code] as const, ...map]
    .slice(0, INVITE_COOKIE_MAX_JOBS)
    .map(([s, c]) => `${s}:${c}`)
    .join("|");
}

export type InviteState = "ACTIVE" | "EXPIRED" | "USED" | "DECLINED" | "CANCELLED";

export const inviteState = (i: { status: string; expiresAt: Date }, now: Date): InviteState =>
  i.status === "ACTIVE" && i.expiresAt <= now ? "EXPIRED" : (i.status as InviteState);

export const INVITE_STATE_LABELS: Record<InviteState, string> = {
  ACTIVE: "Chờ trả lời",
  EXPIRED: "Hết hạn",
  USED: "Đã nộp hồ sơ",
  DECLINED: "Không nhận lời mời",
  CANCELLED: "Đã huỷ",
};

const PHONE_LIKE = /(?:\+?84|0)(?:[\s().-]*\d){8,10}/;
const EMAIL_LIKE = /[^\s@]+@[^\s@]+/;
const LINK_LIKE = /https?:|www\.|\b[a-z0-9-]+\.(?:com|vn|net|org|me|io)\b/i;

/** Lời nhận xét đi tới nhà tuyển dụng: chỉ nói về công việc, không liên hệ, đường dẫn, số giấy tờ hay chuyện cá nhân. */
export function checkPitch(text: string): string | null {
  if (EMAIL_LIKE.test(text) || PHONE_LIKE.test(text))
    return "Nhận xét không chứa email hay số điện thoại. Nhà tuyển dụng lấy liên hệ từ CV khi ứng viên nộp.";
  const blocked = checkStatusNote(text);
  if (blocked) return blocked.replace(/^Ghi chú/, "Nhận xét");
  const topic = findPersonalTopic(text);
  return topic ? `Nhận xét không nhắc tới ${topic}. Chỉ viết về kinh nghiệm, kỹ năng và lý do hợp với việc.` : null;
}

/** Biệt danh chỉ cộng tác viên đọc, nhưng vẫn không được chứa liên hệ của người chưa đồng ý. */
export function checkInviteLabel(text: string): string | null {
  return text.includes("@") || LINK_LIKE.test(text) || /\d{6,}/.test(text.replace(/[\s().+-]/g, ""))
    ? "Biệt danh không chứa email, số điện thoại, số giấy tờ, đường dẫn hay tên tài khoản mạng xã hội."
    : null;
}

const cuid = z.string().regex(/^[a-z0-9]{10,40}$/i, "Mã không hợp lệ.");
const checked = (check: (v: string) => string | null) => (v: string, ctx: z.RefinementCtx) => {
  const message = check(v);
  if (message) ctx.addIssue({ code: "custom", message });
};

export const inviteInputSchema = z.object({
  postingId: cuid,
  label: z
    .string()
    .trim()
    .min(1, "Đặt một biệt danh để bạn nhận ra người này.")
    .max(INVITE_LABEL_MAX, `Biệt danh tối đa ${INVITE_LABEL_MAX} ký tự.`)
    .superRefine(checked(checkInviteLabel)),
  pitch: z
    .string()
    .trim()
    .min(PITCH_MIN, `Viết ít nhất ${PITCH_MIN} ký tự: người này hợp với việc ở điểm nào.`)
    .max(PITCH_MAX, `Nhận xét tối đa ${PITCH_MAX} ký tự.`)
    .superRefine(checked(checkPitch)),
  talked: z.literal(true, "Bạn cần trao đổi với người này trước khi tạo lời mời."),
});

/** Đúng câu cộng tác viên tích khi tạo lời mời. */
export const INVITE_PLEDGE =
  "Tôi đã trao đổi với người này về công việc; họ muốn nhận lời mời và đồng ý để tôi viết, gửi nhận xét này qua sharejob.vn. Nhận xét đúng theo hiểu biết của tôi, không ghi họ tên hay liên hệ của họ.";

export const reviewInputSchema = z
  .object({
    referralId: cuid,
    decision: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(100).default(""),
  })
  .refine((v) => v.decision === "approve" || v.reason.length > 0, { path: ["reason"], message: "Chọn một lý do." });

export const jobChannelSchema = z
  .object({
    postingId: cuid,
    headhunt: z.boolean(),
    affiliate: z.boolean(),
    brief: z
      .string()
      .trim()
      .max(BRIEF_MAX, `Ghi chú tối đa ${BRIEF_MAX} ký tự.`)
      .superRefine(checked((v) => checkStatusNote(v))),
    briefAi: z.boolean().default(false),
  })
  .refine((v) => v.headhunt || v.affiliate, { path: ["headhunt"], message: "Bật ít nhất một kênh." });

export const directInviteSchema = z.object({ postingId: cuid, collaboratorId: cuid });

export const DEFAULT_REVIEW_REASONS = [
  "Nhận xét chưa nêu rõ vì sao hợp với việc",
  "Kinh nghiệm nêu trong nhận xét chưa khớp yêu cầu của tin",
  "Kỹ năng chưa khớp yêu cầu của tin",
  "Việc này đã đủ hồ sơ",
];

// ---------------------------------------------------------------------------
// Dòng thời gian
// ---------------------------------------------------------------------------

export const REFERRAL_STEPS = [
  "SUBMITTED",
  "REVIEW_APPROVED",
  "REVIEW_REJECTED",
  "VIEWED",
  "SHORTLISTED",
  "INTERVIEW",
  "OFFERED",
  "HIRED",
  "REJECTED",
] as const;
export type ReferralStep = (typeof REFERRAL_STEPS)[number];

export const REFERRAL_STEP_LABELS: Record<ReferralStep, string> = {
  SUBMITTED: "Ứng viên đồng ý và nộp hồ sơ",
  REVIEW_APPROVED: "sharejob.vn đã chuyển cho nhà tuyển dụng",
  REVIEW_REJECTED: "sharejob.vn chưa chuyển hồ sơ",
  VIEWED: "Nhà tuyển dụng đã xem CV",
  SHORTLISTED: "Vào danh sách rút gọn",
  INTERVIEW: "Mời phỏng vấn",
  OFFERED: "Gửi đề nghị làm việc",
  HIRED: "Nhận việc",
  REJECTED: "Chưa phù hợp",
};

export const stepLabel = (step: string, round?: number | null): string =>
  step === "INTERVIEW" && round
    ? `Mời phỏng vấn vòng ${round}`
    : (REFERRAL_STEP_LABELS[step as ReferralStep] ?? "Cập nhật");

export type TrackPhase = "review" | "employer" | "interview" | "offer" | "placed" | "closed";

export const TRACK_PHASES: { id: TrackPhase; label: string }[] = [
  { id: "review", label: "sharejob.vn duyệt" },
  { id: "employer", label: "Nhà tuyển dụng xem" },
  { id: "interview", label: "Phỏng vấn" },
  { id: "offer", label: "Đề nghị, nhận việc" },
  { id: "placed", label: "Đã đi làm" },
  { id: "closed", label: "Đã dừng" },
];

/** Cột của hồ sơ trong bảng theo dõi. */
export function trackPhase(r: { status: string; review: string; placed: boolean }): TrackPhase {
  if (r.placed) return "placed";
  if (r.review === "REJECTED" || r.status === "REJECTED" || r.status === "WITHDRAWN") return "closed";
  if (r.review === "PENDING") return "review";
  if (r.status === "INTERVIEW") return "interview";
  if (r.status === "OFFERED" || r.status === "HIRED") return "offer";
  return "employer";
}

// ---------------------------------------------------------------------------
// Đồng ý của ứng viên
// ---------------------------------------------------------------------------

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Phần người giới thiệu mà form nộp hồ sơ cần để dựng đúng câu đồng ý của từng kênh. */
export type ReferrerView = {
  kind: "AFFILIATE" | "HEADHUNT";
  name: string;
  pitch: string | null;
  review: boolean;
};

/** Một nguồn cho form và máy chủ: máy chủ dựng lại và so từng chữ. */
export const referralConsentFor = (
  r: ReferrerView,
  job: { company: string; jobTitle: string; viaPlatform?: boolean },
): string =>
  r.kind === "HEADHUNT"
    ? buildHeadhuntConsent({ collaboratorName: r.name, reviewed: r.review, ...job })
    : buildReferralConsent({ collaboratorName: r.name, company: job.company });

/**
 * Câu ứng viên có thể tích (không bắt buộc) khi nộp hồ sơ từ một lời mời riêng. Rộng hơn câu của kênh Chia sẻ link vì
 * cộng tác viên theo dõi từng vòng và nhà tuyển dụng đọc nhận xét. Đổi chữ là phải sửa test mã băm và Chính sách bảo mật.
 */
export function buildHeadhuntConsent(input: {
  collaboratorName: string;
  company: string;
  jobTitle: string;
  /** Hồ sơ phải qua bước duyệt của sharejob.vn trước */
  reviewed: boolean;
  /** Tin sharejob.vn nhận hồ sơ thay: người đọc nhận xét gồm cả sharejob.vn */
  viaPlatform?: boolean;
}): string {
  const name = oneLine(input.collaboratorName);
  const company = oneLine(input.company);
  const reader = input.viaPlatform ? `sharejob.vn (nhận hồ sơ thay ${company}) và ${company}` : company;
  const review = input.reviewed
    ? ` Trước khi chuyển hồ sơ cho ${company}, người phụ trách của sharejob.vn đọc họ tên của tôi, nhận xét đó và câu trả lời sàng lọc (không mở CV); nếu chưa chuyển, tôi được báo lý do và vẫn tự nộp trực tiếp được.`
    : "";
  return `Tôi đồng ý để cộng tác viên "${name}" giới thiệu tôi vào vị trí "${oneLine(input.jobTitle)}" tại ${company}, và để ${reader} đọc nhận xét về tôi ở trên.${review} sharejob.vn cho người này biết họ tên của tôi và từng bước của hồ sơ: ${input.reviewed ? "kết quả duyệt và lý do nếu chưa chuyển, " : ""}đã xem, rút gọn, vòng và giờ phỏng vấn, đề nghị, nhận việc, lý do nếu chưa phù hợp. Nếu tôi được nhận, họ còn biết ngày tôi đi làm (và ngày nghỉ nếu tôi nghỉ sớm), phí nhà tuyển dụng trả và hoa hồng của họ (từ đó có thể ước đoán mức lương của tôi). Họ không xem được CV, số điện thoại, email, địa điểm phỏng vấn hay lời nhắn của tôi. Tôi rút đồng ý được bất cứ lúc nào tại mục Việc đã ứng tuyển. Không tích ô này tôi vẫn nộp hồ sơ bình thường.`;
}
