/**
 * Danh sách sự kiện chuẩn - dùng chung cho first-party, GTM (dataLayer), Meta Pixel/CAPI, TikTok Pixel/Events API.
 * Nhánh khác gọi trackServerEvent(name, ...) với tên trong danh sách này.
 */
export const TRACK_EVENTS = {
  page_view: { label: "Xem trang", meta: "PageView", tiktok: "Pageview", conversion: false },
  user_engagement: { label: "Tương tác", meta: null, tiktok: null, conversion: false },
  jd_submitted: { label: "Gửi JD", meta: "SubmitJD", tiktok: "SubmitJD", conversion: true },
  sign_up: { label: "Đăng ký", meta: "CompleteRegistration", tiktok: "CompleteRegistration", conversion: true },
  profile_completed: { label: "Hoàn thiện hồ sơ", meta: "Lead", tiktok: "SubmitForm", conversion: true },
  cv_created: { label: "Tạo CV", meta: "CreateCV", tiktok: "CreateCV", conversion: true },
  cv_downloaded: { label: "Tải CV", meta: "DownloadCV", tiktok: "Download", conversion: true },
  application_submitted: {
    label: "Nộp hồ sơ ứng tuyển",
    meta: "SubmitApplication",
    tiktok: "SubmitApplication",
    conversion: true,
  },
  job_posting_submitted: {
    label: "Gửi tin tuyển dụng",
    meta: "SubmitJobPosting",
    tiktok: "SubmitJobPosting",
    conversion: true,
  },
} as const satisfies Record<string, { label: string; meta: string | null; tiktok: string | null; conversion: boolean }>;

export type TrackEventName = keyof typeof TRACK_EVENTS;

export const TRACK_EVENT_NAMES = Object.keys(TRACK_EVENTS) as TrackEventName[];

export function isTrackEvent(name: string): name is TrackEventName {
  return Object.prototype.hasOwnProperty.call(TRACK_EVENTS, name);
}

/** Sự kiện chuyển đổi: được gửi cả phía máy chủ (Conversions API, Events API). */
export const CONVERSION_EVENTS = TRACK_EVENT_NAMES.filter((n) => TRACK_EVENTS[n].conversion);

/**
 * Sự kiện của trang việc làm (thêm 23/12/2026). Các văn bản trước đó chỉ nói về sự kiện của việc tạo CV, nên
 * các sự kiện này CHỈ được gửi cho bên thứ ba (Google, Meta, TikTok - cả pixel lẫn phía máy chủ) khi đủ cả ba:
 * Chính sách cookie đã công bố từ `JOB_EVENTS_MIN_COOKIE_VERSION`, Chính sách bảo mật đã công bố từ
 * `JOB_EVENTS_MIN_PRIVACY_VERSION`, và lựa chọn cookie của người xem được lưu SAU khi hộp cookie đã nêu các sự
 * kiện này (`CONSENT_SCOPE`). Sự kiện loại này không bao giờ kèm email / số điện thoại đã băm và không mang
 * đường dẫn của tin. Thống kê nội bộ (first-party) vẫn ghi.
 * Thêm sự kiện mới gửi ra ngoài: thêm vào đây, sửa hai văn bản, tăng `CONSENT_SCOPE` và câu trong hộp cookie.
 */
export const JOB_EVENTS_MIN_COOKIE_VERSION = "1.3.0";
export const JOB_EVENTS_MIN_PRIVACY_VERSION = "2.3.0";
const GATED_EVENTS: ReadonlySet<TrackEventName> = new Set(["application_submitted", "job_posting_submitted"]);

export function isGatedEvent(name: TrackEventName): boolean {
  return GATED_EVENTS.has(name);
}

export function eventLabel(name: string): string {
  return isTrackEvent(name) ? TRACK_EVENTS[name].label : name;
}

/** Các trang không ghi nhận phân tích (nội bộ). */
export function isExcludedPath(path: string): boolean {
  return (
    path.startsWith("/admin") ||
    path.startsWith("/api") ||
    path.startsWith("/_next") ||
    // Link huỷ đăng ký mang mã định danh người nhận trên URL: không công cụ đo lường nào được thấy trang này
    path.startsWith("/huy-dang-ky") ||
    // Link tắt email báo việc cũng mang mã của người nhận
    path.startsWith("/tat-bao-viec") ||
    // Mã lời mời riêng nằm trên URL (trang /moi/<mã>)
    /^\/moi(\/|$)/.test(path) ||
    // Mã xem báo cáo đối tác nằm trên URL
    path.startsWith("/bao-cao-doi-tac")
  );
}

export const CHANNELS = [
  "Direct",
  "Organic Search",
  "Paid Search",
  "Organic Social",
  "Paid Social",
  "Email",
  "Referral",
  "Zalo",
  "Other",
] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_LABELS: Record<Channel, string> = {
  Direct: "Trực tiếp",
  "Organic Search": "Tìm kiếm tự nhiên",
  "Paid Search": "Tìm kiếm trả phí",
  "Organic Social": "Mạng xã hội tự nhiên",
  "Paid Social": "Mạng xã hội trả phí",
  Email: "Email",
  Referral: "Giới thiệu (website khác)",
  Zalo: "Zalo",
  Other: "Khác",
};

export function channelLabel(c: string | null | undefined): string {
  if (!c) return "Không rõ";
  return (CHANNEL_LABELS as Record<string, string>)[c] ?? c;
}

/** Cookie dùng chung client/server. */
export const COOKIE_CONSENT = "cookie_consent";
export const COOKIE_VISITOR = "aicv_vid";
export const COOKIE_SESSION = "aicv_sid";
export const COOKIE_SOURCE = "aicv_src";

export type ConsentState = { analytics: boolean; marketing: boolean };

/**
 * Phạm vi của lựa chọn cookie: hộp cookie đã nói tới những loại sự kiện nào lúc người xem bấm chọn.
 * 1 = lựa chọn cũ (chỉ sự kiện của việc tạo CV). 2 = hộp cookie đã nêu sự kiện nộp hồ sơ và gửi tin tuyển dụng.
 * Lựa chọn phạm vi 1 vẫn dùng cho các sự kiện cũ; sự kiện có cổng (`isGatedEvent`) cần phạm vi 2.
 */
export const CONSENT_SCOPE = 2;

/** Phạm vi ghi trong cookie `cookie_consent` (token `s2`, `s3`...); không có thì là 1. */
export function parseConsentScope(raw: string | null | undefined): number {
  let decoded = "";
  try {
    decoded = decodeURIComponent(raw ?? "");
  } catch {
    return 1;
  }
  const token = decoded.split(/[|,]/).find((s) => /^s[1-9]$/.test(s.trim()));
  return token ? Number(token.trim().slice(1)) : 1;
}

/** cookie_consent = "necessary|analytics|marketing|s2" (chỉ chứa nhóm đã đồng ý; `s2` = phạm vi, xem trên). */
export function parseConsent(raw: string | null | undefined): ConsentState {
  let decoded = "";
  try {
    decoded = decodeURIComponent(raw ?? "");
  } catch {
    // Cookie hỏng (%E0%A4%A...): coi như chưa đồng ý thay vì ném lỗi 500 ở bộ thu công khai
    return { analytics: false, marketing: false };
  }
  const parts = new Set(decoded.split(/[|,]/).map((s) => s.trim()));
  return { analytics: parts.has("analytics"), marketing: parts.has("marketing") };
}

export function serializeConsent(c: ConsentState, scope = 1): string {
  return [
    "necessary",
    c.analytics ? "analytics" : null,
    c.marketing ? "marketing" : null,
    scope > 1 ? `s${scope}` : null,
  ]
    .filter(Boolean)
    .join("|");
}

/** Nguồn chạm đầu lưu trong cookie aicv_src. */
export type SourceTouch = {
  s?: string; // utm_source
  m?: string; // utm_medium
  c?: string; // utm_campaign
  t?: string; // utm_term
  n?: string; // utm_content
  k?: "gclid" | "fbclid" | "ttclid";
  r?: string; // referrer host
  l?: string; // landing path
  at?: string; // ISO
};
