import { z } from "zod";
import { payoutState, type MilestoneRow } from "@/lib/collaborator";
import { containsIdNumber } from "@/lib/sensitive-id";

/**
 * Ví và rút tiền của cộng tác viên: phần thuần (tài khoản nhận tiền, số rút được, kỳ chi, thuế, câu đồng ý).
 * Không đọc cơ sở dữ liệu, dùng được ở cả máy chủ lẫn trình duyệt. Tiền vẫn chuyển ở ngân hàng: website chỉ ghi nhận
 * yêu cầu và việc đã chi.
 *
 * Tài khoản ngân hàng là ngoại lệ có đồng ý riêng của quy tắc "không lưu tài khoản ngân hàng" (chủ dịch vụ chốt
 * 23/12/2026, CLAUDE.md mục 7): chỉ nhập ở đúng form tài khoản nhận tiền, lưu mã hoá.
 */

/** Bản Điều khoản và Chính sách bảo mật đầu tiên nói về tài khoản nhận tiền và yêu cầu rút. Thấp hơn thì chưa mở. */
export const PAYOUT_MIN_TERMS_VERSION = "2.3.0";
export const PAYOUT_MIN_PRIVACY_VERSION = "2.4.0";

// ---------------------------------------------------------------------------
// Ngân hàng (danh sách sửa ở Admin › Cài đặt › Ví và rút tiền)
// ---------------------------------------------------------------------------

/** Giá trị mặc định khi seed; quản trị viên thêm bớt ở Cài đặt (mỗi dòng một ngân hàng). */
export const DEFAULT_BANKS = [
  "Vietcombank",
  "VietinBank",
  "BIDV",
  "Agribank",
  "Techcombank",
  "MB Bank",
  "ACB",
  "VPBank",
  "TPBank",
  "Sacombank",
  "HDBank",
  "VIB",
  "SHB",
  "OCB",
  "MSB",
  "SeABank",
  "Eximbank",
  "LPBank",
  "Nam A Bank",
  "Bac A Bank",
].join("\n");

export const BANK_NAME_MAX = 60;

/** Mỗi dòng một ngân hàng; bỏ dòng trống, dòng trùng và dòng quá dài. */
export function parseBanks(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.slice(0, 8000).split("\n")) {
    const name = line.replace(/\s+/g, " ").trim();
    const key = name.toLowerCase();
    if (!name || name.length > BANK_NAME_MAX || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= 100) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tài khoản nhận tiền
// ---------------------------------------------------------------------------

export type PayeeAccount = { bank: string; number: string; holder: string };

export const ACCOUNT_NUMBER_MESSAGE = "Số tài khoản gồm 6 đến 19 chữ số.";
export const HOLDER_MESSAGE = "Nhập tên chủ tài khoản như trên thẻ, chỉ gồm chữ cái (2 đến 60 ký tự).";

/** "0123 456 789" / "0123.456.789" → "0123456789"; không phải dãy 6-19 chữ số → null. */
export function normalizeAccountNumber(raw: string): string | null {
  if (!/^[\d\s.-]+$/.test(raw)) return null;
  const digits = raw.replace(/[\s.-]/g, "");
  return /^\d{6,19}$/.test(digits) ? digits : null;
}

/** Tên chủ tài khoản như ngân hàng ghi: chữ hoa, không dấu. "Nguyễn Văn Đạt" → "NGUYEN VAN DAT". */
export function normalizeHolder(raw: string): string {
  return raw.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "D").replace(/\s+/g, " ").trim().toUpperCase();
}

export function isHolderName(raw: string): boolean {
  const name = normalizeHolder(raw);
  return /^[A-Z][A-Z ]{1,59}$/.test(name) && !containsIdNumber(raw);
}

/** "0123456789" → "••••6789": đủ để chủ tài khoản nhận ra, không đủ để dùng lại số. */
export function maskAccountNumber(digits: string): string {
  return `••••${digits.slice(-4)}`;
}

/** Dòng ghi cùng yêu cầu rút: ngân hàng và 4 số cuối. */
export const payeeHint = (account: PayeeAccount) => `${account.bank} ${maskAccountNumber(account.number)}`;

const storedPayee = z.object({
  bank: z.string().min(1).max(BANK_NAME_MAX),
  number: z.string().regex(/^\d{6,19}$/),
  holder: z.string().min(2).max(60),
});

/** Đọc bản JSON đã giải mã; dữ liệu hỏng → null (coi như chưa có tài khoản). */
export function readPayee(json: string | null | undefined): PayeeAccount | null {
  if (!json) return null;
  try {
    const parsed = storedPayee.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const payeeInputSchema = z.object({
  bank: z.string().trim().min(1, "Chọn ngân hàng.").max(BANK_NAME_MAX, "Chọn ngân hàng trong danh sách."),
  number: z
    .string()
    .trim()
    .max(30, ACCOUNT_NUMBER_MESSAGE)
    .refine((v) => normalizeAccountNumber(v) !== null, ACCOUNT_NUMBER_MESSAGE),
  holder: z.string().trim().max(80, HOLDER_MESSAGE).refine(isHolderName, HOLDER_MESSAGE),
  consent: z.literal(true, "Bạn cần đồng ý thì mới lưu được."),
  consentHash: z.string().min(1).max(100),
});

/**
 * Câu đồng ý riêng khi cộng tác viên lưu tài khoản nhận tiền. Mã băm của đúng chuỗi này lưu cùng `ConsentRecord`
 * `COLLABORATOR_PAYEE`; máy chủ dựng lại và từ chối nếu khác bản người dùng đã đọc. Đổi chữ ở đây là đổi nội dung đồng ý:
 * phải sửa test mã băm, người dùng đồng ý lại và Chính sách bảo mật khớp.
 */
export function payeeConsentText(company: string): string {
  return `Đây là tài khoản ngân hàng của chính tôi. Tôi đồng ý để ${company} lưu tên ngân hàng, số tài khoản và tên chủ tài khoản (đã mã hoá) chỉ để chuyển hoa hồng cộng tác viên cho tôi. Người được ${company} phân quyền chi hoa hồng xem được khi chuyển khoản (phải nhập mã xác thực 2 bước; mỗi lần xem hoặc xuất danh sách chi đều được ghi nhật ký) và thông tin được gửi cho ngân hàng để thực hiện lệnh chuyển. Thông tin này không hiển thị công khai, không gửi cho AI hay nhà tuyển dụng, không dùng cho tin quảng cáo. Tôi sửa hoặc xoá được bất cứ lúc nào; xoá thì yêu cầu rút đang chờ bị huỷ và tôi chưa rút được cho tới khi thêm lại. ${company} cũng xoá khi tôi rời chương trình, đổi vai trò hoặc xoá tài khoản. Chứng từ của các lần đã chi (số tiền, thuế, ngày, tài khoản đã nhận) vẫn được ${company} và ngân hàng giữ theo pháp luật về kế toán và thuế.`;
}

export const PAYEE_CONSENT_STALE_MESSAGE = "Nội dung đồng ý vừa được cập nhật. Bạn tải lại trang, đọc lại rồi lưu nhé.";

// ---------------------------------------------------------------------------
// Kỳ chi
// ---------------------------------------------------------------------------

const VN_OFFSET_MS = 7 * 3_600_000;

/** "10, 25" → [10, 25]. Chỉ nhận ngày 1-28 (tháng nào cũng có). Trống = chi bất cứ ngày nào. */
export function parsePayoutDays(text: string): number[] {
  const days = text
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number)
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 28);
  return [...new Set(days)].sort((a, b) => a - b);
}

/**
 * Ngày chi kế tiếp tính theo giờ Việt Nam: ngày chi đầu tiên SAU hôm nay (yêu cầu gửi đúng ngày chi được xử lý ở kỳ
 * sau). Không có ngày chi cố định → null.
 */
export function nextPayoutDate(now: Date, days: number[]): Date | null {
  if (!days.length) return null;
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  const year = vn.getUTCFullYear();
  const month = vn.getUTCMonth();
  const today = vn.getUTCDate();
  const day = days.find((d) => d > today);
  // Date.UTC tự chuyển tháng 12 thành tháng 1 năm sau
  const utc = day !== undefined ? Date.UTC(year, month, day) : Date.UTC(year, month + 1, days[0]!);
  return new Date(utc - VN_OFFSET_MS);
}

export const payoutDaysLabel = (days: number[]) =>
  days.length ? `ngày ${days.join(" và ")} hằng tháng` : "trong vài ngày làm việc";

// ---------------------------------------------------------------------------
// Số dư và số rút được
// ---------------------------------------------------------------------------

export type WalletMilestone = MilestoneRow & { id: string; withdrawalId: string | null; taxVnd?: number | null };
export type WalletPlacement = { startDate: Date; milestones: WalletMilestone[] };

export type WalletView = {
  /** Chưa tới mốc hoặc chờ doanh nghiệp trả phí */
  waiting: number;
  /** Đủ điều kiện, chưa nằm trong yêu cầu rút nào */
  available: number;
  /** Đang nằm trong yêu cầu rút chờ chuyển khoản */
  requested: number;
  /** Đã chi (trước thuế) */
  paid: number;
  /** Thuế đã khấu trừ ở các khoản đã chi */
  taxPaid: number;
  /** Các mốc gom được vào một yêu cầu rút mới */
  items: { id: string; payoutVnd: number }[];
};

/**
 * Một mốc chỉ rút được khi đang "khả dụng" (đã qua mốc VÀ doanh nghiệp đã trả phí tới mốc đó) và chưa nằm trong yêu cầu
 * nào. Mốc thuộc yêu cầu bị huỷ hoặc từ chối đã được thả ra (`withdrawalId` về null) nên rút lại được.
 */
export function walletView(placements: WalletPlacement[], now: Date): WalletView {
  const out: WalletView = { waiting: 0, available: 0, requested: 0, paid: 0, taxPaid: 0, items: [] };
  for (const p of placements)
    for (const m of p.milestones) {
      const { state } = payoutState(m, p.milestones, p.startDate, now);
      if (state === "paid") {
        out.paid += m.payoutVnd;
        out.taxPaid += m.taxVnd ?? 0;
      } else if (state === "waiting") out.waiting += m.payoutVnd;
      else if (state === "available") {
        if (m.withdrawalId) out.requested += m.payoutVnd;
        else {
          out.available += m.payoutVnd;
          out.items.push({ id: m.id, payoutVnd: m.payoutVnd });
        }
      }
    }
  return out;
}

/** Chia thuế của cả lần chi về từng mốc theo tỉ lệ; mốc cuối nhận phần dư nên tổng luôn khớp từng đồng. */
export function splitTax(taxVnd: number, amounts: number[]): number[] {
  const total = amounts.reduce((sum, v) => sum + v, 0);
  if (!amounts.length || total <= 0 || taxVnd <= 0) return amounts.map(() => 0);
  const out = amounts.map((v) => Math.floor((taxVnd * v) / total));
  out[out.length - 1]! += taxVnd - out.reduce((sum, v) => sum + v, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Điều kiện rút
// ---------------------------------------------------------------------------

export type WithdrawBlock = "closed" | "status" | "payee" | "identity" | "pending" | "empty" | "min";

export type WithdrawFacts = {
  gateOpen: boolean;
  collaboratorActive: boolean;
  hasPayee: boolean;
  /** Cài đặt bắt nhập họ tên + số CCCD trước lần rút */
  requireIdentity: boolean;
  hasIdentity: boolean;
  hasPending: boolean;
  availableVnd: number;
  minVnd: number;
};

/** Lý do đầu tiên khiến chưa rút được; null = rút được. Một nguồn cho cả trang ví và máy chủ. */
export function withdrawBlock(f: WithdrawFacts): WithdrawBlock | null {
  if (!f.gateOpen) return "closed";
  if (!f.collaboratorActive) return "status";
  if (f.hasPending) return "pending";
  if (!f.hasPayee) return "payee";
  if (f.requireIdentity && !f.hasIdentity) return "identity";
  if (f.availableVnd <= 0) return "empty";
  if (f.availableVnd < f.minVnd) return "min";
  return null;
}

export const WITHDRAW_BLOCK_MESSAGES: Record<WithdrawBlock, string> = {
  closed: "Chức năng rút tiền chưa mở.",
  status:
    "Tài khoản cộng tác viên của bạn đang chờ duyệt hoặc tạm khoá nên chưa rút được. Bạn liên hệ sharejob.vn nhé.",
  pending: "Bạn đang có một yêu cầu rút chờ chuyển khoản.",
  payee: "Bạn thêm tài khoản nhận tiền trước nhé.",
  identity: "Bạn nhập họ tên và số CCCD ở mục Xác minh danh tính trước khi rút lần đầu nhé.",
  empty: "Chưa có khoản nào khả dụng để rút.",
  min: "Số khả dụng chưa đạt mức rút tối thiểu.",
};

// ---------------------------------------------------------------------------
// Trạng thái yêu cầu và lý do không chi
// ---------------------------------------------------------------------------

export const WITHDRAWAL_STATUSES = ["PENDING", "PAID", "REJECTED", "CANCELLED"] as const;
export type WithdrawalState = (typeof WITHDRAWAL_STATUSES)[number];

export const WITHDRAWAL_STATUS_LABELS: Record<WithdrawalState, string> = {
  PENDING: "Chờ chuyển khoản",
  PAID: "Đã chuyển",
  REJECTED: "Không chi",
  CANCELLED: "Đã huỷ",
};

/** Lý do không chi là danh sách cố định (không có ô chữ tự do) nên không lọt thông tin cá nhân vào chứng từ và email. */
export const REJECT_REASONS = {
  ACCOUNT_NAME: "Tên chủ tài khoản không khớp họ tên của bạn",
  ACCOUNT_INVALID: "Ngân hàng báo số tài khoản không đúng hoặc không nhận được tiền",
  IDENTITY: "Chưa đối chiếu được danh tính của bạn",
  REVIEW: "Khoản hoa hồng cần kiểm tra lại",
  OTHER: "Lý do khác, sharejob.vn sẽ liên hệ bạn",
} as const;
export type RejectReason = keyof typeof REJECT_REASONS;
export const REJECT_REASON_IDS = Object.keys(REJECT_REASONS) as [RejectReason, ...RejectReason[]];

export const rejectReasonLabel = (id: string | null | undefined) =>
  id && id in REJECT_REASONS ? REJECT_REASONS[id as RejectReason] : "";

const cuid = z.string().regex(/^[a-z0-9]{10,40}$/i, "Mã không hợp lệ.");
/** Mã 2FA: hình thức do `assertReauth` kiểm tra (để lời báo sai mã, hết lượt giống các thao tác nhạy cảm khác) */
const totp = z.string().trim().max(10);

export const requestWithdrawalSchema = z.object({
  /** Số người dùng đã thấy trên màn hình: máy chủ từ chối nếu số khả dụng đã đổi */
  expectedVnd: z.number().int().positive().max(100_000_000_000),
});

export const payWithdrawalSchema = z.object({
  withdrawalId: cuid,
  code: totp,
  /** Mã giao dịch ngân hàng: chỉ chữ, số và vài dấu, không phải ô ghi chú */
  bankRef: z
    .string()
    .trim()
    .max(40, "Mã giao dịch tối đa 40 ký tự.")
    .regex(/^[A-Za-z0-9._\-/ ]*$/, "Mã giao dịch chỉ gồm chữ, số và dấu . - _ /")
    .default(""),
});

export const rejectWithdrawalSchema = z.object({
  withdrawalId: cuid,
  reason: z.enum(REJECT_REASON_IDS, "Chọn lý do."),
});

export const revealPayeeSchema = z.object({ withdrawalId: cuid, code: totp });

/** Nội dung chuyển khoản gợi ý: không có tên người, chỉ mã yêu cầu rút gọn. */
export const transferMemo = (withdrawalId: string) => `SHAREJOB HOA HONG ${withdrawalId.slice(-8).toUpperCase()}`;

/** Ô CSV: bọc ngoặc kép, và chặn công thức khi mở bằng bảng tính. */
export function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export type PayoutBatchRow = {
  withdrawalId: string;
  holder: string;
  number: string;
  bank: string;
  netVnd: number;
};

export function payoutBatchCsv(rows: PayoutBatchRow[]): string {
  const header = ["Mã yêu cầu", "Tên chủ tài khoản", "Số tài khoản", "Ngân hàng", "Số tiền chuyển (đ)", "Nội dung"];
  const lines = rows.map((r) =>
    // Số tài khoản là chữ: giữ được số 0 đầu khi mở bằng bảng tính
    [r.withdrawalId, r.holder, `\t${r.number}`, r.bank, r.netVnd, transferMemo(r.withdrawalId)]
      .map((cell, i) => (i === 2 ? `"${String(cell)}"` : csvCell(cell)))
      .join(","),
  );
  return `\uFEFF${[header.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}

/**
 * Cấu hình khiến không ai rút được tiền: rút tiền đang bật và đòi đã xác minh danh tính, mà bước nhập danh tính (một
 * công tắc riêng, chỉ Chủ sở hữu đổi được) lại đang tắt.
 */
export const payoutBlockedByIdentity = (
  payout: { enabled: boolean; requireIdentity: boolean },
  identity: { collaboratorEnabled: boolean },
): boolean => payout.enabled && payout.requireIdentity && !identity.collaboratorEnabled;

export const PAYOUT_IDENTITY_WARNING =
  "Bước xác minh danh tính của cộng tác viên đang tắt nên sẽ không ai rút được tiền. Chủ sở hữu bật ở Cài đặt, mục Xác minh danh tính.";
