/**
 * Việc đã lưu của ứng viên: phần thuần (không DB) để test được. Dữ liệu và thao tác nằm ở src/server/savedjob.
 */
import { daysLeft } from "@/lib/posting-lifecycle";

/**
 * Chỉ tin thật trong cơ sở dữ liệu (mã dạng cuid) lưu được. Tin minh hoạ ("1001") và tin nhập sẵn khi chưa có cơ sở dữ
 * liệu ("ic123") không có dòng nào để gắn, nên nút Lưu không hiện ở các tin đó.
 */
export const SAVABLE_JOB_ID = /^c[a-z0-9]{20,30}$/;
export const isSavableJobId = (id: string): boolean => SAVABLE_JOB_ID.test(id);

export type SavedJobState =
  /** Còn nhiều thời gian */
  | { kind: "open"; daysLeft: number }
  /** Còn không quá `soonDays` ngày */
  | { kind: "soon"; daysLeft: number }
  /** Đã hết hạn nhận hồ sơ */
  | { kind: "expired" }
  /** Tin đã đóng hoặc bị gỡ (không còn xem được) */
  | { kind: "unavailable" };

/** Tình trạng một tin đã lưu: tin còn hiển thị thì tính theo hạn, ngược lại là không còn xem được. */
export function savedJobState(p: { status: string; deadline: Date | null }, now: Date, soonDays = 7): SavedJobState {
  if (p.status !== "PUBLISHED") return { kind: "unavailable" };
  if (!p.deadline) return { kind: "open", daysLeft: Number.POSITIVE_INFINITY };
  if (p.deadline <= now) return { kind: "expired" };
  const left = daysLeft(p.deadline, now);
  return left <= soonDays ? { kind: "soon", daysLeft: left } : { kind: "open", daysLeft: left };
}

export const SAVED_LIMIT_MESSAGE = (max: number) => `Bạn đã lưu tối đa ${max} việc. Bỏ lưu bớt rồi lưu thêm nhé.`;

/** Câu báo sau khi lưu / bỏ lưu: dùng chung cho nút trên thẻ và trang Việc đã lưu. */
export const SAVED_TOAST = { saved: "Đã lưu việc.", unsaved: "Đã bỏ lưu việc." } as const;
