/**
 * Vòng đời hiển thị của tin tuyển dụng ở phía người đăng: khi nào gia hạn được (không cần duyệt lại vì nội dung không
 * đổi) và khi nào gửi email nhắc sắp hết hạn. Thuần (không DB) để test được; cài đặt ở Admin › Cài đặt › Tin tuyển dụng.
 */
import { addDays } from "@/lib/format";

const DAY_MS = 86_400_000;

export type LifecycleSettings = {
  /** Số ngày hiển thị mỗi lần duyệt, cũng là số ngày cộng thêm mỗi lần gia hạn */
  postingDays: number;
  /** Nút gia hạn chỉ hiện khi tin còn không quá số ngày này tới hạn */
  extendWindowDays: number;
  /** Tin hết hạn không quá số ngày này vẫn gia hạn được; 0 = không gia hạn tin đã hết hạn */
  extendGraceDays: number;
};

export type ExtendInput = { status: string; deadline: Date | null; employerVerified: boolean };

export type ExtendCheck =
  | { ok: true; newDeadline: Date; expired: boolean }
  | {
      ok: false;
      reason: string;
      /** true = chưa tới lúc (còn quá nhiều ngày), nên không hiện nút */ tooEarly: boolean;
    };

/** Số ngày còn lại tới hạn (làm tròn lên, ≥ 1); 0 khi đã hết hạn. */
export function daysLeft(deadline: Date, now: Date): number {
  const left = deadline.getTime() - now.getTime();
  return left > 0 ? Math.ceil(left / DAY_MS) : 0;
}

/** Số ngày đã qua kể từ lúc hết hạn (0 = hết hạn trong hôm nay); null khi tin còn hạn. */
export function daysSinceExpiry(deadline: Date, now: Date): number | null {
  const over = now.getTime() - deadline.getTime();
  return over >= 0 ? Math.floor(over / DAY_MS) : null;
}

/**
 * Tin có gia hạn được không, và hạn mới là khi nào.
 * - Chỉ tin đang hiển thị (đã duyệt) của doanh nghiệp đã xác minh. Tin chờ duyệt, bị từ chối hay đã đóng thì sửa / nhân bản.
 * - Còn hạn: cộng thêm `postingDays` vào hạn hiện tại, nhưng chỉ khi còn không quá `extendWindowDays` ngày (không gia hạn
 *   chồng trước nhiều lần). Hết hạn: tính từ hôm nay, trong vòng `extendGraceDays` ngày kể từ lúc hết hạn.
 */
export function extendPostingCheck(p: ExtendInput, now: Date, cfg: LifecycleSettings): ExtendCheck {
  if (p.status !== "PUBLISHED" || !p.deadline)
    return {
      ok: false,
      tooEarly: false,
      reason: "Chỉ tin đang hiển thị hoặc vừa hết hạn mới gia hạn được. Tin khác bạn sửa hoặc nhân bản để gửi duyệt.",
    };
  if (!p.employerVerified)
    return { ok: false, tooEarly: false, reason: "Doanh nghiệp chưa được xác minh nên chưa gia hạn được tin này." };
  const expiredFor = daysSinceExpiry(p.deadline, now);
  if (expiredFor === null) {
    const left = daysLeft(p.deadline, now);
    if (left > cfg.extendWindowDays)
      return {
        ok: false,
        tooEarly: true,
        reason: `Tin còn ${left} ngày. Bạn gia hạn được khi còn không quá ${cfg.extendWindowDays} ngày.`,
      };
    return { ok: true, expired: false, newDeadline: addDays(p.deadline, cfg.postingDays) };
  }
  if (cfg.extendGraceDays === 0 || expiredFor > cfg.extendGraceDays)
    return {
      ok: false,
      tooEarly: false,
      reason:
        cfg.extendGraceDays === 0
          ? "Tin đã hết hạn nên không gia hạn được. Bạn nhân bản tin để gửi duyệt lại."
          : `Tin đã hết hạn quá ${cfg.extendGraceDays} ngày nên không gia hạn được. Bạn nhân bản tin để gửi duyệt lại.`,
    };
  return { ok: true, expired: true, newDeadline: addDays(now, cfg.postingDays) };
}

/** Khoảng hạn cần nhắc: tin còn tới `days` ngày nữa hết hạn. `days` ≤ 0 = không nhắc (null). */
export function expiryNoticeRange(now: Date, days: number): { from: Date; to: Date } | null {
  if (!Number.isFinite(days) || days <= 0) return null;
  return { from: now, to: addDays(now, Math.floor(days)) };
}

/* ---- Lọc danh sách tin của người đăng theo trạng thái ---- */

export const POSTING_FILTERS = ["live", "pending", "rejected", "closed", "expired"] as const;
export type PostingFilter = (typeof POSTING_FILTERS)[number];

export const POSTING_FILTER_LABELS: Record<PostingFilter, string> = {
  live: "Đang hiển thị",
  pending: "Chờ duyệt",
  rejected: "Bị từ chối",
  closed: "Đã đóng",
  expired: "Hết hạn",
};

/** Nhóm lọc của một tin: "Hết hạn" là tin đã duyệt nhưng quá hạn hiển thị (trạng thái trong DB vẫn là PUBLISHED). */
export function postingFilterOf(p: { status: string; deadline: Date | null }, now: Date): PostingFilter {
  if (p.status === "PUBLISHED") return p.deadline !== null && p.deadline < now ? "expired" : "live";
  if (p.status === "PENDING") return "pending";
  if (p.status === "REJECTED") return "rejected";
  return "closed";
}

/** Giá trị trên URL (`?trang-thai=`) → nhóm lọc; không hợp lệ thì null (xem tất cả). */
export function parsePostingFilter(value: string | undefined | null): PostingFilter | null {
  return (POSTING_FILTERS as readonly string[]).includes(value ?? "") ? (value as PostingFilter) : null;
}
