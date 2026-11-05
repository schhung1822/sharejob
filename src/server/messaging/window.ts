/**
 * Khung giờ gửi tin marketing (giờ Việt Nam, UTC+7 cố định) và mốc thời gian dùng cho giới hạn tần suất.
 * Hàm thuần - không phụ thuộc DB, có unit test.
 */

const VN_OFFSET_MIN = 7 * 60;
const DAY_MS = 86_400_000;

export function parseHm(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`Giờ không hợp lệ: ${s}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59) throw new Error(`Giờ không hợp lệ: ${s}`);
  return (h * 60 + min) % 1440;
}

/** Số phút đã qua trong ngày theo giờ VN. */
export function vnMinuteOfDay(d: Date): number {
  const utcMin = d.getUTCHours() * 60 + d.getUTCMinutes();
  return (utcMin + VN_OFFSET_MIN) % 1440;
}

export function isWithinWindow(now: Date, start: string, end: string): boolean {
  const s = parseHm(start);
  const e = parseHm(end);
  const m = vnMinuteOfDay(now);
  if (s === e) return true; // cả ngày
  return s < e ? m >= s && m < e : m >= s || m < e;
}

/**
 * Thời điểm sớm nhất được gửi (>= now). Trả về `now` nếu đang trong khung giờ.
 */
export function nextSendTime(now: Date, start: string, end: string): Date {
  if (isWithinWindow(now, start, end)) return now;
  const s = parseHm(start);
  const m = vnMinuteOfDay(now);
  const waitMin = (s - m + 1440) % 1440;
  const t = new Date(now.getTime() + waitMin * 60_000);
  t.setUTCSeconds(0, 0);
  return t;
}

/** 00:00 hôm nay theo giờ VN (dạng Date UTC). */
export function startOfVnDay(now: Date): Date {
  const shifted = now.getTime() + VN_OFFSET_MIN * 60_000;
  return new Date(Math.floor(shifted / DAY_MS) * DAY_MS - VN_OFFSET_MIN * 60_000);
}

/** Mốc 7 ngày gần nhất (tính cả hôm nay). */
export function startOfVnWeekWindow(now: Date): Date {
  return new Date(startOfVnDay(now).getTime() - 6 * DAY_MS);
}

/** Độ trễ (ms) cho tin thứ `index` để giữ tốc độ `ratePerMinute`. */
export function throttleDelay(index: number, ratePerMinute: number): number {
  const rate = Math.max(1, ratePerMinute);
  return Math.floor((index * 60_000) / rate);
}
