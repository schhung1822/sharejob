/** Định dạng chuẩn vi-VN, múi giờ Asia/Ho_Chi_Minh. Dùng các helper này thay vì toLocaleString rải rác. */

export const TZ = "Asia/Ho_Chi_Minh";
const LOCALE = "vi-VN";

const numberFmt = new Intl.NumberFormat(LOCALE);
const currencyFmt = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});
const percentFmt = new Intl.NumberFormat(LOCALE, {
  style: "percent",
  maximumFractionDigits: 1,
});
const dateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const timeSecFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

type DateInput = Date | string | number | null | undefined;

function toDate(d: DateInput): Date | null {
  if (d === null || d === undefined || d === "") return null;
  const date = d instanceof Date ? d : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatNumber(n: number | null | undefined, digits?: number): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "-";
  if (digits !== undefined) {
    return new Intl.NumberFormat(LOCALE, {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    }).format(n);
  }
  return numberFmt.format(n);
}

export function formatCurrency(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "-";
  return currencyFmt.format(n);
}

/** Mức lương theo triệu đồng/tháng: "15 - 25 triệu", "Từ 20 triệu", "Đến 12 triệu"; không có số → "Thoả thuận". */
export function formatSalaryRange(min: number | null | undefined, max: number | null | undefined): string {
  const lo = typeof min === "number" && !Number.isNaN(min) ? formatNumber(min, 1) : null;
  const hi = typeof max === "number" && !Number.isNaN(max) ? formatNumber(max, 1) : null;
  if (lo && hi) return lo === hi ? `${lo} triệu` : `${lo} - ${hi} triệu`;
  if (lo) return `Từ ${lo} triệu`;
  if (hi) return `Đến ${hi} triệu`;
  return "Thoả thuận";
}

export function formatPercent(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return "-";
  return percentFmt.format(ratio);
}

export function formatDate(d: DateInput): string {
  const date = toDate(d);
  return date ? dateFmt.format(date) : "-";
}

export function formatTime(d: DateInput, withSeconds = false): string {
  const date = toDate(d);
  return date ? (withSeconds ? timeSecFmt : timeFmt).format(date) : "-";
}

export function formatDateTime(d: DateInput): string {
  const date = toDate(d);
  return date ? `${timeFmt.format(date)} · ${dateFmt.format(date)}` : "-";
}

export function formatRelative(d: DateInput, now: Date = new Date()): string {
  const date = toDate(d);
  if (!date) return "-";
  const diff = Math.round((now.getTime() - date.getTime()) / 1000);
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? "trước" : "nữa";
  if (abs < 45) return diff >= 0 ? "vừa xong" : "sắp tới";
  if (abs < 3600) return `${Math.round(abs / 60)} phút ${suffix}`;
  if (abs < 86400) return `${Math.round(abs / 3600)} giờ ${suffix}`;
  if (abs < 86400 * 7) return `${Math.round(abs / 86400)} ngày ${suffix}`;
  return formatDate(date);
}

/**
 * Ngày đăng tin ở dạng ngắn cho thẻ việc làm: "Vừa đăng", "35 phút trước", "12 giờ trước", "6 ngày trước",
 * "2 tháng trước", "1 năm trước". Làm tròn xuống (đăng 90 phút trước là "1 giờ trước", không phải "2 giờ").
 * Trang chi tiết dùng `formatDate` (dd/mm/yyyy). Ngày ở tương lai (đồng hồ lệch) coi như vừa đăng.
 */
export function formatPostedAgo(d: DateInput, now: Date = new Date()): string {
  const date = toDate(d);
  if (!date) return "-";
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "Vừa đăng";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  if (days < 365) return `${Math.floor(days / 30)} tháng trước`;
  return `${Math.floor(days / 365)} năm trước`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "-";
  if (ms < 1000) return `${formatNumber(ms)} ms`;
  return `${formatNumber(ms / 1000, 1)} s`;
}

/** Ngày giờ hiện tại theo giờ Việt Nam: { hour, minute, weekday(0=CN) } */
export function vnClock(d: Date = new Date()): {
  hour: number;
  minute: number;
  weekday: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
    weekday: map[get("weekday")] ?? 0,
  };
}

/** Cộng N ngày làm việc (bỏ T7, CN) theo giờ VN. */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let added = 0;
  while (added < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = vnClock(d).weekday;
    if (wd !== 0 && wd !== 6) added++;
  }
  return d;
}

export function addDays(from: Date, days: number): Date {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

const dateInputFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Ngày dạng yyyy-MM-dd theo giờ Việt Nam - dùng cho <input type="date"> và so sánh ngày. */
export function toDateInputValue(d: DateInput): string {
  const date = toDate(d);
  return date ? dateInputFmt.format(date) : "";
}

/* ---- Mốc ngày theo giờ Việt Nam (UTC+7, không có giờ mùa hè) ---- */

const VN_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 00:00 giờ VN của ngày chứa `d` (dạng Date UTC). */
export function startOfVnDay(d: Date = new Date()): Date {
  return new Date(Math.floor((d.getTime() + VN_OFFSET_MS) / DAY_MS) * DAY_MS - VN_OFFSET_MS);
}

/** Chuỗi yyyy-MM-dd hợp lệ (có thật trên lịch)? */
export function isDayKey(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = DAY_KEY_RE.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** "yyyy-MM-dd" (giờ VN) → 00:00:00.000 giờ VN. Chuỗi sai định dạng → null. */
export function vnDayStart(day: string): Date | null {
  return isDayKey(day) ? new Date(`${day}T00:00:00+07:00`) : null;
}

/** "yyyy-MM-dd" (giờ VN) → 23:59:59.999 giờ VN (mốc `lte` cho bộ lọc "đến ngày"). Chuỗi sai → null. */
export function vnDayEnd(day: string): Date | null {
  return isDayKey(day) ? new Date(`${day}T23:59:59.999+07:00`) : null;
}
