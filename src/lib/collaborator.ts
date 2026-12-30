import { z } from "zod";
import type { PlanId, SchedulePlan } from "@/lib/fee-schedule";
import { containsIdNumber } from "@/lib/sensitive-id";

/**
 * Chương trình cộng tác viên: phần tính toán thuần (hạng, hoa hồng, mốc chi) và câu chữ đồng ý.
 * Không đọc cơ sở dữ liệu, dùng được ở cả máy chủ lẫn trình duyệt. Mọi con số lấy từ Admin › Cài đặt.
 */

/** Phiên bản Điều khoản và Chính sách bảo mật tối thiểu phải công bố thì chương trình mới mở. */
export const REFERRAL_MIN_DOC_VERSION = "1.8.0";

/** Cookie nhớ link giới thiệu đã bấm (mã link theo từng tin). Không chứa dữ liệu của người xem. */
export const REFERRAL_COOKIE = "aicv_ref";
export const REFERRAL_COOKIE_MAX_JOBS = 10;
/** Cookie link giới thiệu chỉ đặt khi Chính sách cookie đang công bố đã nêu nó. */
/** Số việc tối đa một cộng tác viên lưu để xem sau (chung cho kênh Tuyển hộ và kênh Chia sẻ link) */
export const COLLABORATOR_SAVED_MAX = 200;
export const REFERRAL_MIN_COOKIE_VERSION = "1.1.0";

export const LINK_CODE_RE = /^[a-z0-9]{8}$/;
export const LINK_LABEL_MAX = 40;
export const DISPLAY_NAME_MAX = 60;

// ---------------------------------------------------------------------------
// Bước hồ sơ
// ---------------------------------------------------------------------------

/** Các bước theo thứ tự tiến lên. "Chưa phù hợp" và "Đã rút" không phải bước tiến. */
const STAGES = ["SUBMITTED", "VIEWED", "SHORTLISTED", "INTERVIEW", "OFFERED", "HIRED"] as const;
export type Stage = (typeof STAGES)[number];

export const stageIndex = (status: string): number => (STAGES as readonly string[]).indexOf(status);

/** Bước xa nhất sau khi hồ sơ chuyển sang `next`. */
export function furthestStage(current: Stage, next: string): Stage {
  const i = stageIndex(next);
  return i > stageIndex(current) ? STAGES[i]! : current;
}

// ---------------------------------------------------------------------------
// Hạng
// ---------------------------------------------------------------------------

export const TIERS = ["DONG", "BAC", "VANG", "BACH_KIM", "KIM_CUONG"] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_LABELS: Record<Tier, string> = {
  DONG: "Đồng",
  BAC: "Bạc",
  VANG: "Vàng",
  BACH_KIM: "Bạch kim",
  KIM_CUONG: "Kim cương",
};

/** Kết quả tối thiểu trong kỳ để lên hạng, ngoài điểm: số người được mời nhận việc / đã đi làm. */
export const TIER_MINIMUMS: Record<Tier, { offers: number; onboards: number }> = {
  DONG: { offers: 0, onboards: 0 },
  BAC: { offers: 1, onboards: 0 },
  VANG: { offers: 0, onboards: 2 },
  BACH_KIM: { offers: 0, onboards: 5 },
  KIM_CUONG: { offers: 0, onboards: 10 },
};

export type RankCounts = {
  /** S: hồ sơ giới thiệu có đồng ý của ứng viên */
  submitted: number;
  /** A: được doanh nghiệp đưa vào danh sách rút gọn trở lên */
  qualified: number;
  /** I: được mời phỏng vấn trở lên */
  interviewed: number;
  /** O: được gửi đề nghị trở lên */
  offered: number;
  /** B: đã đi làm (đã chốt) */
  onboarded: number;
  /** F: nghỉ trong thời gian bảo hành */
  left: number;
};

export const EMPTY_COUNTS: RankCounts = {
  submitted: 0,
  qualified: 0,
  interviewed: 0,
  offered: 0,
  onboarded: 0,
  left: 0,
};

export type RankRules = {
  weightQualified: number;
  weightInterview: number;
  weightOffer: number;
  weightOnboard: number;
  penaltyLeft: number;
  qBaselineQualified: number;
  qBaselineInterview: number;
  qMin: number;
  qMax: number;
  qMinSubmissions: number;
  silverScore: number;
  goldScore: number;
  platinumScore: number;
  diamondScore: number;
};

export type Score = { funnel: number; q: number; personal: number; network: number; total: number };

/**
 * Điểm phễu × hệ số chất lượng = điểm cá nhân; điểm mạng lưới (nếu có) không vượt điểm cá nhân.
 * Chương trình hiện chưa mở hoa hồng mạng lưới nên nơi gọi không truyền `network`.
 */
export function computeScore(c: RankCounts, r: RankRules, network = 0): Score {
  const funnel = Math.max(
    0,
    r.weightQualified * c.qualified +
      r.weightInterview * c.interviewed +
      r.weightOffer * c.offered +
      r.weightOnboard * c.onboarded -
      r.penaltyLeft * c.left,
  );
  let q = 1;
  if (c.submitted >= r.qMinSubmissions && c.submitted > 0) {
    const a = c.qualified / c.submitted / r.qBaselineQualified;
    const i = c.qualified > 0 ? c.interviewed / c.qualified / r.qBaselineInterview : 0;
    q = Math.min(r.qMax, Math.max(r.qMin, 0.5 * a + 0.5 * i));
  }
  const personal = funnel * q;
  const capped = Math.min(personal, Math.max(0, network));
  return { funnel, q, personal, network: capped, total: personal + capped };
}

const thresholdOf = (tier: Tier, r: RankRules): number =>
  ({ DONG: 0, BAC: r.silverScore, VANG: r.goldScore, BACH_KIM: r.platinumScore, KIM_CUONG: r.diamondScore })[tier];

const meets = (tier: Tier, score: number, c: RankCounts, r: RankRules) =>
  score >= thresholdOf(tier, r) &&
  c.offered >= TIER_MINIMUMS[tier].offers &&
  c.onboarded >= TIER_MINIMUMS[tier].onboards;

export function tierFor(score: number, c: RankCounts, r: RankRules): Tier {
  return [...TIERS].reverse().find((t) => meets(t, score, c, r)) ?? "DONG";
}

/** Còn thiếu gì để lên hạng kế tiếp; null nếu đã cao nhất. */
export function nextTierGap(score: number, c: RankCounts, r: RankRules) {
  const tier = TIERS[TIERS.indexOf(tierFor(score, c, r)) + 1];
  if (!tier) return null;
  return {
    tier,
    points: Math.max(0, Math.ceil(thresholdOf(tier, r) - score)),
    offers: Math.max(0, TIER_MINIMUMS[tier].offers - c.offered),
    onboards: Math.max(0, TIER_MINIMUMS[tier].onboards - c.onboarded),
  };
}

const higher = (a: Tier, b: Tier): Tier => (TIERS.indexOf(a) >= TIERS.indexOf(b) ? a : b);
const isTier = (v: string | null | undefined): v is Tier => (TIERS as readonly string[]).includes(v ?? "");

/** Hạng đã lưu của một người: `heldTier` là hạng đang giữ, `belowSince` là lúc kết quả bắt đầu thấp hơn hạng đó. */
export type HeldRank = { heldTier: string | null; belowSince: Date | null };

/**
 * Hạng đang áp dụng: lên hạng tính ngay, xuống hạng chỉ sau `graceDays` ngày (0 = không giữ). Chỉ đọc; việc hạ hạng do
 * `nextHeldRank` ghi trong lần bảo trì hằng ngày. `heldUntil` có giá trị khi người này đang giữ hạng cao hơn kết quả.
 */
export function effectiveRank(earned: Tier, held: HeldRank | null, graceDays: number, now: Date) {
  if (graceDays <= 0 || !isTier(held?.heldTier)) return { tier: earned, heldUntil: null };
  const tier = higher(earned, held.heldTier);
  if (tier === earned) return { tier, heldUntil: null };
  return { tier, heldUntil: new Date((held.belowSince ?? now).getTime() + graceDays * DAY_MS) };
}

/**
 * Giá trị cần lưu sau một ngày. Chỉ hạ khi đã thấp hơn đủ `graceDays` ngày VÀ không còn người nào mình giới thiệu đang
 * trong thời gian bảo hành (kết quả của họ chưa ngã ngũ).
 */
export function nextHeldRank(
  earned: Tier,
  held: HeldRank,
  o: { graceDays: number; guaranteeOpen: boolean; now: Date },
): HeldRank {
  const current = isTier(held.heldTier) ? held.heldTier : null;
  if (o.graceDays <= 0 || !current || higher(earned, current) === earned) return { heldTier: earned, belowSince: null };
  const since = held.belowSince ?? o.now;
  const expired = o.now.getTime() - since.getTime() >= o.graceDays * DAY_MS;
  return expired && !o.guaranteeOpen
    ? { heldTier: earned, belowSince: null }
    : { heldTier: current, belowSince: since };
}

/** Thử thêm `extra` người đi làm (mỗi người đã qua đủ các bước trước đó) thì điểm và hạng thay đổi thế nào. */
export function simulateOnboards(c: RankCounts, r: RankRules, extra = 1): { score: number; tier: Tier } {
  const next: RankCounts = {
    ...c,
    submitted: c.submitted + extra,
    qualified: c.qualified + extra,
    interviewed: c.interviewed + extra,
    offered: c.offered + extra,
    onboarded: c.onboarded + extra,
  };
  const score = computeScore(next, r).total;
  return { score, tier: tierFor(score, next, r) };
}

export type CommissionRates = {
  commissionBronze: number;
  commissionSilver: number;
  commissionGold: number;
  commissionPlatinum: number;
  commissionDiamond: number;
};

export const rateFor = (tier: Tier, r: CommissionRates): number =>
  ({
    DONG: r.commissionBronze,
    BAC: r.commissionSilver,
    VANG: r.commissionGold,
    BACH_KIM: r.commissionPlatinum,
    KIM_CUONG: r.commissionDiamond,
  })[tier];

// ---------------------------------------------------------------------------
// Tiền
// ---------------------------------------------------------------------------

/** Tình trạng tham gia chương trình, dùng ở các màn quản trị. */
export const PROGRAM_STATUS = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  ACTIVE: { label: "Đang hoạt động", tone: "success" },
  SUSPENDED: { label: "Tạm khoá", tone: "danger" },
} as const;

export const PLAN_IDS = ["pro", "early", "worker", "technician"] as const satisfies readonly PlanId[];

export const commissionVnd = (feeVnd: number, ratePct: number) => Math.round((feeVnd * ratePct) / 100);

export type MilestonePlan = { seq: number; day: number; label: string; collectVnd: number; payoutVnd: number };

/** Chia `total` theo phần trăm; mốc cuối có phần nhận phần dư nên tổng luôn khớp từng đồng. */
function split(total: number, pcts: number[]): number[] {
  const out = pcts.map((p) => Math.round((total * p) / 100));
  const last = pcts.reduce((found, p, i) => (p > 0 ? i : found), -1);
  if (last >= 0) out[last] = total - out.reduce((sum, v, i) => (i === last ? sum : sum + v), 0);
  return out;
}

export function buildMilestones(plan: SchedulePlan, feeVnd: number, ratePct: number): MilestonePlan[] {
  const collect = split(
    feeVnd,
    plan.rows.map((r) => r.collectPct),
  );
  const payout = split(
    commissionVnd(feeVnd, ratePct),
    plan.rows.map((r) => r.payoutPct),
  );
  return plan.rows.map((r, i) => ({
    seq: i + 1,
    day: r.day,
    label: r.when,
    collectVnd: collect[i]!,
    payoutVnd: payout[i]!,
  }));
}

export type MilestoneRow = {
  seq: number;
  day: number;
  collectVnd: number;
  payoutVnd: number;
  collectedAt: Date | null;
  paidAt: Date | null;
  cancelledAt: Date | null;
};

export type PayoutState = "none" | "waiting" | "available" | "paid" | "cancelled";

export const PAYOUT_STATE_LABELS: Record<PayoutState, string> = {
  none: "Không chi ở mốc này",
  waiting: "Đang chờ",
  available: "Khả dụng",
  paid: "Đã chi",
  cancelled: "Đã huỷ",
};

const DAY_MS = 86_400_000;
export const dueDate = (startDate: Date, day: number) => new Date(startDate.getTime() + day * DAY_MS);

/**
 * Trạng thái hoa hồng của một mốc. Chỉ "khả dụng" khi đủ CẢ HAI: doanh nghiệp đã trả mọi đợt tới mốc này và đã qua
 * mốc đó - không bao giờ ứng tiền trước cho cộng tác viên.
 */
export function payoutState(
  m: MilestoneRow,
  all: MilestoneRow[],
  startDate: Date,
  now: Date,
): { state: PayoutState; waitingFor: "day" | "client" | null } {
  const done = (state: PayoutState) => ({ state, waitingFor: null });
  if (m.paidAt) return done("paid");
  if (m.payoutVnd <= 0) return done("none");
  if (m.cancelledAt) return done("cancelled");
  if (now.getTime() < dueDate(startDate, m.day).getTime()) return { state: "waiting", waitingFor: "day" };
  const unpaid = all.some((x) => x.day <= m.day && x.collectVnd > 0 && !x.collectedAt && !x.cancelledAt);
  return unpaid ? { state: "waiting", waitingFor: "client" } : done("available");
}

/**
 * Người được giới thiệu nghỉ việc: số thứ tự các mốc bị huỷ - mọi mốc chưa tới hạn vào ngày nghỉ và chưa chi hoa hồng
 * (kể cả khi doanh nghiệp đã trả sớm: hoa hồng của mốc đó chỉ chi khi người đó còn đang làm). Khoản đã chi không thu hồi.
 */
export function milestonesToCancel(all: MilestoneRow[], startDate: Date, leftAt: Date): number[] {
  return all.filter((m) => !m.paidAt && !m.cancelledAt && dueDate(startDate, m.day) > leftAt).map((m) => m.seq);
}

export type Wallet = { waiting: number; available: number; paid: number };

export function walletTotals(placements: { startDate: Date; milestones: MilestoneRow[] }[], now: Date): Wallet {
  const out: Wallet = { waiting: 0, available: 0, paid: 0 };
  for (const p of placements)
    for (const m of p.milestones) {
      const { state } = payoutState(m, p.milestones, p.startDate, now);
      if (state === "waiting" || state === "available" || state === "paid") out[state] += m.payoutVnd;
    }
  return out;
}

/** Thuế thu nhập cá nhân khấu trừ khi một lần chi đạt ngưỡng. */
export function withholdingVnd(grossVnd: number, rules: { taxRatePct: number; taxThresholdMillion: number }): number {
  if (grossVnd < rules.taxThresholdMillion * 1_000_000) return 0;
  return Math.round((grossVnd * rules.taxRatePct) / 100);
}

export type FeeSettings = {
  proFeeMonthsMin: number;
  proFeeMonthsMax: number;
  proFeeMinMillion: number;
  earlyFeeMinMillion: number;
  workerFeeMinMillion: number;
  technicianFeeMonthsMin: number;
  technicianFeeMonthsMax: number;
};

/** Mức phí gợi ý (triệu) khi mở tuyển hộ cho một tin; quản trị viên sửa theo thoả thuận thật. */
export function suggestedFeeMillion(
  plan: PlanId,
  salary: { min: number | null; max: number | null },
  s: FeeSettings,
): number {
  const known = [salary.min, salary.max].filter((v): v is number => typeof v === "number" && v > 0);
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  const round = (v: number) => Math.round(v * 2) / 2;
  if (plan === "early") return s.earlyFeeMinMillion;
  if (plan === "worker") return s.workerFeeMinMillion;
  if (plan === "technician") return round((avg * (s.technicianFeeMonthsMin + s.technicianFeeMonthsMax)) / 2);
  return Math.max(s.proFeeMinMillion, round((avg * (s.proFeeMonthsMin + s.proFeeMonthsMax)) / 2));
}

// ---------------------------------------------------------------------------
// Đồng ý
// ---------------------------------------------------------------------------

/** Câu cộng tác viên phải tích khi đăng ký chương trình. Đổi chữ là phải sửa test mã băm và Chính sách bảo mật. */
export function collaboratorTermsText(displayName: string): string {
  return `Tôi đồng ý quy tắc cộng tác viên: chỉ gửi link cho người tôi biết, không gửi tin hàng loạt, không thu bất kỳ khoản tiền nào của người tìm việc, không tạo hoặc nộp hồ sơ thay họ. Tôi đồng ý để tên "${displayName}" hiển thị cho người mở link của tôi và cho sharejob.vn lưu link, lượt bấm, hồ sơ được tính cho tôi và các khoản hoa hồng của tôi.`;
}

/** Câu ứng viên có thể tích (không bắt buộc) lúc nộp hồ sơ qua link giới thiệu. */
export function buildReferralConsent(input: { collaboratorName: string; company: string }): string {
  return `Tôi đồng ý để sharejob.vn cho cộng tác viên "${input.collaboratorName}" (người gửi link cho tôi) biết họ tên của tôi, tin tôi nộp và trạng thái hồ sơ, và ghi nhận họ là người giới thiệu. Nếu tôi được nhận việc, người này còn biết ngày tôi đi làm (và ngày nghỉ nếu tôi nghỉ sớm), phí nhà tuyển dụng trả cho việc tuyển tôi và hoa hồng của họ (từ đó có thể ước đoán mức lương của tôi). Tôi rút đồng ý được bất cứ lúc nào tại mục Việc đã ứng tuyển. ${input.company} được biết hồ sơ này đến từ giới thiệu. Cộng tác viên không xem được CV, số điện thoại, email hay lời nhắn của tôi. Không tích ô này tôi vẫn nộp hồ sơ bình thường.`;
}

// ---------------------------------------------------------------------------
// Dữ liệu nhập
// ---------------------------------------------------------------------------

const noIdNumber = (v: string) => !containsIdNumber(v);
const ID_MESSAGE = "Không nhập số CCCD, hộ chiếu vào ô này.";
const cuid = z.string().regex(/^[a-z0-9]{10,40}$/i, "Mã không hợp lệ.");

export const joinInputSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Nhập tên hiển thị (ít nhất 2 ký tự).")
    .max(DISPLAY_NAME_MAX, `Tên tối đa ${DISPLAY_NAME_MAX} ký tự.`)
    .refine(noIdNumber, ID_MESSAGE)
    // Tên hiện cho người lạ: chỉ chữ, số, dấu cách và vài dấu câu - không nhét được đường dẫn, email hay số điện thoại
    .refine(
      (v) => /^[\p{L}\p{M}\p{N} .'-]+$/u.test(v) && !/\d{6,}/.test(v.replace(/[ .-]/g, "")) && !/\.[a-z]{2,}/i.test(v),
      {
        message: "Tên chỉ gồm chữ và số, không ghi đường dẫn, email hay số điện thoại.",
      },
    ),
  accept: z.literal(true, "Bạn cần tích ô đồng ý quy tắc."),
  termsText: z.string().max(2000),
});

export const linkInputSchema = z.object({
  postingId: cuid,
  label: z
    .string()
    .trim()
    .min(1, "Đặt tên kênh, ví dụ Zalo lớp cũ.")
    .max(LINK_LABEL_MAX, `Tên kênh tối đa ${LINK_LABEL_MAX} ký tự.`)
    .refine(noIdNumber, ID_MESSAGE),
});

export const openReferralJobSchema = z.object({
  postingId: cuid,
  plan: z.enum(PLAN_IDS, "Chọn nhóm phí."),
  feeMillion: z
    .number({ error: "Nhập mức phí (triệu đồng)." })
    .positive("Mức phí phải lớn hơn 0.")
    .max(1000, "Mức phí tối đa 1.000 triệu."),
  agreedBy: z.enum(["EMAIL", "PHONE", "CONTRACT"], "Chọn cách doanh nghiệp đã đồng ý."),
});

/** Hai cách giới thiệu của cộng tác viên (`Referral.kind`). */
export const REFERRAL_KIND_LABELS = { HEADHUNT: "Tuyển hộ", AFFILIATE: "Chia sẻ link" } as const;

export const AGREED_BY_LABELS = { EMAIL: "Email", PHONE: "Gọi điện", CONTRACT: "Hợp đồng" } as const;

export const placementInputSchema = z.object({
  referralId: cuid,
  /** Bỏ trống khi chốt người thay thế: phí lấy từ phần chưa tới mốc của lượt đã nghỉ */
  feeMillion: openReferralJobSchema.shape.feeMillion.optional(),
  /** Lượt đi làm đã nghỉ mà người này thay thế */
  replacesId: cuid.optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Chọn ngày đi làm."),
});

export const leftInputSchema = z.object({
  placementId: cuid,
  leftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Chọn ngày nghỉ việc."),
  /** Doanh nghiệp chọn tìm người thay thế hay dừng các đợt phí còn lại; chỉ có nghĩa khi lượt đó còn bảo hành */
  replace: z.boolean().default(false),
});

/**
 * Nhóm phí có bảo hành: người mới nghỉ sớm thì doanh nghiệp được chọn tìm người thay thế. Thực tập sinh và khu công nghiệp
 * (tính theo mốc ngày công) không có.
 */
export const hasReplacement = (plan: string, level?: string | null) =>
  plan === "pro" || (plan === "early" && level !== "intern");

/**
 * Phí của người thay thế = các đợt đã huỷ của lượt nghỉ, nên tổng phí hai người không vượt mức đã đồng ý cho một người.
 * `prepaidVnd`: phần trong đó doanh nghiệp đã trả sớm, được trừ vào các đợt mới.
 */
export function replacementFee(
  milestones: { collectVnd: number; collectedAt: Date | null; cancelledAt: Date | null }[],
) {
  const cancelled = milestones.filter((m) => m.cancelledAt);
  const sum = (rows: typeof cancelled) => rows.reduce((n, m) => n + m.collectVnd, 0);
  return { feeVnd: sum(cancelled), prepaidVnd: sum(cancelled.filter((m) => m.collectedAt)) };
}
