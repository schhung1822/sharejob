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
} as const satisfies Record<string, { label: string; meta: string | null; tiktok: string | null; conversion: boolean }>;

export type TrackEventName = keyof typeof TRACK_EVENTS;

export const TRACK_EVENT_NAMES = Object.keys(TRACK_EVENTS) as TrackEventName[];

export function isTrackEvent(name: string): name is TrackEventName {
  return Object.prototype.hasOwnProperty.call(TRACK_EVENTS, name);
}

export function eventLabel(name: string): string {
  return isTrackEvent(name) ? TRACK_EVENTS[name].label : name;
}

/** Các trang không ghi nhận phân tích (nội bộ). */
export function isExcludedPath(path: string): boolean {
  return path.startsWith("/admin") || path.startsWith("/api") || path.startsWith("/_next");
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

/** cookie_consent = "necessary|analytics|marketing" (chỉ chứa nhóm đã đồng ý). */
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

export function serializeConsent(c: ConsentState): string {
  return ["necessary", c.analytics ? "analytics" : null, c.marketing ? "marketing" : null].filter(Boolean).join("|");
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
