/**
 * Link đối tác cấp tổ chức: đường dẫn, cách nhận biết người đến từ đối tác và cách ẩn số nhỏ trong báo cáo. Phần thuần,
 * dùng chung cho server và client. Danh sách đối tác ở PARTNERS (src/lib/handbook.ts), nội dung trang ở partner-pages.ts.
 */
import { z } from "zod";

export const partnerSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

// ---------- Đường dẫn và nguồn ----------

export const PARTNER_REPORT_PATH = "/bao-cao-doi-tac";

export function partnerHref(slug: string): string {
  return `/doi-tac/${slug}`;
}

export function partnerReportHref(key: string): string {
  return `${PARTNER_REPORT_PATH}/${key}`;
}

/** Giá trị utm_source dành riêng cho đối tác (tiền tố tránh trùng với chiến dịch quảng cáo). */
export function partnerUtmSource(slug: string): string {
  return `dt-${slug}`;
}

/** Thêm mã nguồn đối tác vào một đường dẫn trên sharejob.vn, vd trang việc làm. */
export function withPartnerSource(path: string, slug: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}utm_source=${partnerUtmSource(slug)}&utm_medium=partner`;
}

// ---------- Đồng ý được tính ----------

/**
 * Câu đồng ý hiện ở bước đăng ký và ở trang Quyền dữ liệu. Chỉ người tự tích mới được tính vào số liệu gửi đối tác.
 * Đổi chữ là phải sửa test mã băm và Chính sách bảo mật.
 */
export const partnerConsentText = (name: string) =>
  `Tôi đồng ý cho sharejob.vn tính tôi vào số liệu tổng hợp gửi cho ${name}: số người đã tạo tài khoản, tạo CV, nộp hồ sơ, phỏng vấn và nhận việc. ${name} không nhận tên, thông tin liên hệ, CV hay nơi tôi ứng tuyển. Tôi đổi lựa chọn này bất cứ lúc nào ở trang Quyền dữ liệu của tôi.`;

/** Đối tác mà một người đến từ đó, suy ra từ nguồn chạm đầu: trang đầu tiên là trang đối tác, hoặc link có mã đối tác. */
export function partnerSlugFromSource(source: {
  landingPath?: string | null;
  utmSource?: string | null;
}): string | null {
  const candidate = source.utmSource?.startsWith("dt-")
    ? source.utmSource.slice(3)
    : source.landingPath?.startsWith("/doi-tac/")
      ? source.landingPath.slice("/doi-tac/".length)
      : null;
  return candidate && partnerSlugSchema.safeParse(candidate).success ? candidate : null;
}

// ---------- Báo cáo ----------

/** Điều khoản chính sách: bản đầu tiên nêu việc gửi số liệu tổng hợp cho đối tác. */
export const PARTNER_REPORT_MIN_PRIVACY_VERSION = "2.10.0";

/** Khoảng thời gian chỉ có ở khu quản trị: đối tác chỉ thấy số cộng dồn, để không trừ hai khoảng ra được một người. */
export const REPORT_PERIODS = [
  { id: "90", label: "90 ngày qua", days: 90 },
  { id: "365", label: "12 tháng qua", days: 365 },
  { id: "all", label: "Từ đầu", days: null },
] as const;
export type ReportPeriodId = (typeof REPORT_PERIODS)[number]["id"];

export function reportPeriod(id: string | null | undefined) {
  return REPORT_PERIODS.find((p) => p.id === id) ?? REPORT_PERIODS[1];
}

/** 0 giờ ngày đầu tháng hiện tại theo giờ Việt Nam: báo cáo cho đối tác chỉ tính đến hết tháng trước. */
export function monthStartVn(now = new Date()): Date {
  const offset = 7 * 3_600_000;
  const vn = new Date(now.getTime() + offset);
  return new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1) - offset);
}

export type PartnerStats = {
  /** Lượt xem trang đối tác (không phải số người) */
  views: number;
  accounts: number;
  withCv: number;
  applied: number;
  interviewed: number;
  hired: number;
};

export const PERSON_METRICS = [
  { key: "accounts", label: "Ứng viên đăng ký", hint: "Tạo tài khoản sau khi vào sharejob.vn từ link của đối tác" },
  { key: "withCv", label: "Đã tạo CV", hint: "Có ít nhất một CV trên sharejob.vn" },
  { key: "applied", label: "Đã nộp hồ sơ", hint: "Có ít nhất một hồ sơ ứng tuyển chưa rút" },
  { key: "interviewed", label: "Tới bước phỏng vấn", hint: "Có hồ sơ đang ở bước phỏng vấn, đề nghị hoặc nhận việc" },
  { key: "hired", label: "Đã nhận việc", hint: "Nhà tuyển dụng ghi nhận đã nhận việc qua sharejob.vn" },
] as const;
export type PersonMetric = (typeof PERSON_METRICS)[number]["key"];

/** Số đối tác được thấy: null = dưới ngưỡng (kể cả 0), số = đã làm tròn xuống theo bội số của ngưỡng. */
export type MaskedStats = { views: number } & Record<PersonMetric, number | null>;

/**
 * Làm mờ số để không suy ra được người cụ thể: dưới ngưỡng thì không nói (kể cả số 0, để việc đổi từ 0 sang 1 không lộ
 * ra), từ ngưỡng trở lên chỉ nói "từ N" theo bội số của ngưỡng ("6 đăng ký, 5 đã nhận việc" sẽ chỉ ra người còn lại).
 */
export function maskStats(s: PartnerStats, minGroup: number): MaskedStats {
  const band = (n: number) => (n < minGroup ? null : Math.floor(n / minGroup) * minGroup);
  return {
    views: s.views,
    accounts: band(s.accounts),
    withCv: band(s.withCv),
    applied: band(s.applied),
    interviewed: band(s.interviewed),
    hired: band(s.hired),
  };
}
