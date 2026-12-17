/**
 * Lịch phỏng vấn gắn với hồ sơ ứng tuyển: phần thuần (không DB) dùng chung cho server và giao diện.
 * Doanh nghiệp (người đăng tin) nhập thời gian và địa điểm khi chuyển hồ sơ sang "Mời phỏng vấn"; ứng viên thấy trong
 * Việc đã ứng tuyển và nhận email nhắc trước giờ hẹn. Giờ nhập và hiển thị theo giờ Việt Nam (Asia/Ho_Chi_Minh, +07:00).
 */
import { formatDateTime } from "@/lib/format";
import { checkStatusNote } from "@/lib/job-application";

export const INTERVIEW_PLACE_MAX = 200;
/** Chỉ hẹn trong tương lai gần: xa hơn thường là nhập nhầm năm. */
export const INTERVIEW_MAX_DAYS_AHEAD = 90;
/** Email nhắc gửi cho các cuộc hẹn trong khoảng này tính từ lúc chạy (bảo trì chạy mỗi ngày một lần). */
export const INTERVIEW_REMIND_WITHIN_HOURS = 36;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const VN_OFFSET_MS = 7 * HOUR_MS;
const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Giá trị của ô `datetime-local` (YYYY-MM-DDTHH:mm, hiểu là giờ Việt Nam) thành thời điểm; sai định dạng hoặc ngày không có thật thì null. */
export function parseInterviewLocal(value: string): Date | null {
  const m = LOCAL.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const utc = Date.UTC(y, mo - 1, d, h, mi);
  const date = new Date(utc - VN_OFFSET_MS);
  // Ngày không có thật (30/02, 25:00) bị Date.UTC "cuộn" sang ngày khác: đối chiếu lại để từ chối
  const back = new Date(date.getTime() + VN_OFFSET_MS);
  if (
    back.getUTCFullYear() !== y ||
    back.getUTCMonth() !== mo - 1 ||
    back.getUTCDate() !== d ||
    back.getUTCHours() !== h ||
    back.getUTCMinutes() !== mi
  )
    return null;
  return date;
}

/** Thời điểm thành giá trị cho ô `datetime-local` (giờ Việt Nam). */
export function toInterviewLocal(date: Date): string {
  return new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 16);
}

/** Giờ hẹn hợp lệ: ở tương lai và không quá `INTERVIEW_MAX_DAYS_AHEAD` ngày. Trả câu báo lỗi, hoặc null khi hợp lệ. */
export function checkInterviewAt(at: Date, now: Date): string | null {
  if (at.getTime() <= now.getTime()) return "Giờ hẹn phỏng vấn phải ở tương lai.";
  if (at.getTime() > now.getTime() + INTERVIEW_MAX_DAYS_AHEAD * DAY_MS)
    return `Giờ hẹn chỉ đặt được trong ${INTERVIEW_MAX_DAYS_AHEAD} ngày tới. Bạn kiểm tra lại ngày nhé.`;
  return null;
}

/** Địa điểm phỏng vấn: giống ghi chú gửi ứng viên (không số giấy tờ, không đường dẫn, không thu tiền hay phân biệt). */
export function checkInterviewPlace(text: string): string | null {
  if (text.length > INTERVIEW_PLACE_MAX) return `Địa điểm tối đa ${INTERVIEW_PLACE_MAX} ký tự.`;
  return checkStatusNote(text);
}

/** Khoảng giờ hẹn cần nhắc ở lần chạy này: (bây giờ, bây giờ + 36 giờ]. */
export function interviewReminderRange(now: Date): { from: Date; to: Date } {
  return { from: now, to: new Date(now.getTime() + INTERVIEW_REMIND_WITHIN_HOURS * HOUR_MS) };
}

/** Dữ liệu lịch phỏng vấn cho giao diện (đã định dạng giờ Việt Nam ở máy chủ): ô nhập, nhãn hiển thị và địa điểm. */
export function interviewView(
  at: Date | null,
  place: string | null,
): { interviewAt: string; interviewAtLabel: string | null; interviewPlace: string } {
  return {
    interviewAt: at ? toInterviewLocal(at) : "",
    interviewAtLabel: at ? formatDateTime(at) : null,
    interviewPlace: place ?? "",
  };
}
