/**
 * Dịch vụ tuyển hộ: doanh nghiệp đề nghị tuyển hộ cho một tin, và quản trị viên đăng tin hộ doanh nghiệp. Phần thuần
 * (câu đồng ý, kiểm tra dữ liệu, nhãn) - không đọc cơ sở dữ liệu, dùng được ở cả máy chủ lẫn trình duyệt.
 */
import { z } from "zod";
import { AGREED_BY_LABELS, PLAN_IDS, hasReplacement, openReferralJobSchema } from "@/lib/collaborator";
import { normalizeVnPhone } from "@/lib/employer-verify";
import { collectSummary, type PlanId, type SchedulePlan } from "@/lib/fee-schedule";
import { formatCurrency } from "@/lib/format";
import type { JobLevel } from "@/lib/jobboard";
import { containsIdNumber } from "@/lib/sensitive-id";

/** Điều khoản và Chính sách bảo mật tối thiểu phải công bố thì hai tính năng này mới mở. */
export const RECRUIT_MIN_DOC_VERSION = "2.0.0";

/** Cách nhận đồng ý "ONLINE" = doanh nghiệp tự tích trên trang; không chọn tay được. */
export const AGREED_ONLINE = "ONLINE";
export const agreedByLabel = (value: string) =>
  value === AGREED_ONLINE
    ? "Doanh nghiệp đồng ý trên trang"
    : `Đồng ý qua ${(AGREED_BY_LABELS[value as keyof typeof AGREED_BY_LABELS] ?? value).toLowerCase()}`;

export const REQUEST_STATUSES = ["PENDING", "CONFIRM", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  PENDING: "Chờ sharejob.vn xem",
  CONFIRM: "Chờ bạn đồng ý mức phí",
  APPROVED: "Đã duyệt",
  REJECTED: "Chưa được duyệt",
  CANCELLED: "Đã huỷ",
};

const scheduleSchema = z.object({
  id: z.enum(PLAN_IDS),
  name: z.string(),
  guarantee: z.string(),
  footnote: z.string().optional(),
  rows: z
    .array(
      z.object({
        when: z.string(),
        short: z.string(),
        day: z.number(),
        note: z.string().optional(),
        collectPct: z.number(),
        payoutPct: z.number(),
      }),
    )
    .min(1),
});

/** Lịch mốc đã lưu lúc đồng ý / lúc mở tuyển hộ; dữ liệu hỏng hoặc chưa lưu → null (người gọi dùng cài đặt hiện hành). */
export function readSchedule(value: unknown): SchedulePlan | null {
  const parsed = scheduleSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Nhóm phí gợi ý theo cấp bậc của tin; người đăng đổi được. */
export function suggestPlan(level: JobLevel | string): PlanId {
  return level === "intern" || level === "fresher" ? "early" : "pro";
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Khớp với `hasReplacement` và cách tính phí của người thay thế (`replacementFee`). */
const guaranteeNote = (plan: string) =>
  hasReplacement(plan)
    ? `Nếu người đó nghỉ trước mốc cuối${plan === "early" ? " (trừ thực tập sinh)" : ""}, công ty chọn dừng các mốc còn lại ` +
      "hoặc để sharejob.vn tìm người thay thế; tổng phí cho cả hai người không vượt phí của một người. "
    : "";

/**
 * Câu doanh nghiệp tích khi đề nghị tuyển hộ (hoặc đồng ý mức phí mới). Máy chủ dựng lại câu này từ dữ liệu trong DB và
 * chỉ nhận khi trùng từng chữ, rồi lưu mã băm làm bằng chứng. Đổi chữ là phải sửa test mã băm và Điều khoản.
 */
export function buildServiceConsent(input: {
  company: string;
  jobTitle: string;
  plan: SchedulePlan;
  /** 0 = chưa có mức phí, sharejob.vn báo sau để công ty đồng ý */
  feeVnd: number;
}): string {
  const fee = input.feeVnd
    ? `Phí ${formatCurrency(input.feeVnd)} cho mỗi người được nhận việc do cộng tác viên của sharejob.vn giới thiệu vào tin này`
    : "Phí cho mỗi người được nhận việc do cộng tác viên của sharejob.vn giới thiệu vào tin này: sharejob.vn gửi mức phí để công ty đồng ý trước khi mở tuyển hộ";
  return (
    `Tôi thay mặt ${oneLine(input.company)} đề nghị sharejob.vn tuyển hộ cho tin "${oneLine(input.jobTitle)}". ` +
    `${fee} (nhóm phí "${input.plan.name}"). Công ty trả ${collectSummary(input.plan)}, tính từ ngày người đó đi làm. ` +
    "Người đó nghỉ việc trước mốc nào thì công ty không phải trả mốc đó. " +
    guaranteeNote(input.plan.id) +
    "Người tự nộp hồ sơ, không qua giới thiệu, thì không tính phí."
  );
}

const cuid = z.string().regex(/^[a-z0-9]{10,40}$/i, "Mã không hợp lệ.");

export const serviceRequestSchema = z.object({
  postingId: cuid,
  plan: z.enum(PLAN_IDS, "Chọn nhóm phí."),
  agreed: z.literal(true, "Bạn cần tích đồng ý thì mới gửi được."),
  consentText: z.string().max(2000),
});

export const confirmServiceSchema = serviceRequestSchema.omit({ plan: true });

export const rejectRequestSchema = z.object({
  postingId: cuid,
  note: z
    .string()
    .trim()
    .min(5, "Ghi lý do để doanh nghiệp biết.")
    .max(300, "Tối đa 300 ký tự.")
    .refine((v) => !containsIdNumber(v), "Không nhập số CCCD, hộ chiếu vào ô này."),
});

export const approveRequestSchema = z.object({ postingId: cuid, feeMillion: openReferralJobSchema.shape.feeMillion });

const freeText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .refine((v) => !containsIdNumber(v), "Không nhập số CCCD, hộ chiếu vào ô này.")
    .default("");

/** Phần riêng của form quản trị viên đăng tin hộ (nội dung tin kiểm bằng `jobPostingInputSchema`). */
export const onBehalfSchema = z
  .object({
    mode: z.enum(["account", "external"]),
    /** mode=account: email đăng nhập của tài khoản doanh nghiệp */
    accountEmail: z.string().trim().max(120).default(""),
    contactName: freeText(80),
    contactTitle: freeText(80),
    contactEmail: z.string().trim().max(120, "Tối đa 120 ký tự.").default(""),
    contactPhone: freeText(20),
    contactConsent: z.boolean().default(false),
    /** Bằng chứng người liên hệ đã đồng ý, ví dụ "email ngày 19/12 từ hr@..." */
    consentRef: freeText(160),
    identityChecked: z.boolean().default(false),
    method: z.enum(["EMAIL_DOMAIN", "PHONE_CALL"]).default("PHONE_CALL"),
    agreedBy: openReferralJobSchema.shape.agreedBy,
    plan: openReferralJobSchema.shape.plan,
    feeMillion: openReferralJobSchema.shape.feeMillion,
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.mode === "account") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.accountEmail))
        issue("accountEmail", "Nhập email đăng nhập của doanh nghiệp.");
      return;
    }
    if (v.contactName.length < 2) issue("contactName", "Nhập họ tên người nhận hồ sơ.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.contactEmail))
      issue("contactEmail", "Nhập email công việc của người nhận hồ sơ.");
    const phone = normalizeVnPhone(v.contactPhone);
    if (v.contactPhone && !(/^[\d\s.+()-]+$/.test(v.contactPhone) && /^0\d{9}$/.test(phone)))
      issue("contactPhone", "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.");
    if (!v.contactConsent) issue("contactConsent", "Cần người liên hệ đồng ý thì mới lưu được.");
    if (v.consentRef.length < 5) issue("consentRef", "Ghi nơi lưu bằng chứng đồng ý (email, hợp đồng, ngày).");
    if (!v.identityChecked) issue("identityChecked", "Bạn đối chiếu đăng ký kinh doanh rồi tích ô này.");
  });
export type OnBehalfInput = z.input<typeof onBehalfSchema>;
