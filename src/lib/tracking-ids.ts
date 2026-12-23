/**
 * Mã kết nối của các nền tảng đo lường (GA4, Google Tag Manager, Meta Pixel, TikTok Pixel).
 * Module thuần: dùng chung cho form Admin (trình duyệt) và máy chủ.
 *
 * Quản trị viên được dán cả đoạn mã nhúng lấy từ nền tảng; hệ thống CHỈ rút mã định danh ra và tự gắn
 * script chuẩn, không bao giờ chạy đoạn mã được dán (đoạn mã tuỳ ý là đường đưa mã độc vào mọi trang).
 */

export const GA4_ID_RE = /^G-[A-Z0-9]{6,14}$/;
export const GTM_ID_RE = /^GTM-[A-Z0-9]{4,12}$/;
export const META_PIXEL_RE = /^\d{8,20}$/;
export const TIKTOK_PIXEL_RE = /^[A-Z0-9]{10,30}$/;

export type TrackingIdKind = "ga4" | "gtm" | "meta" | "tiktok";

export const TRACKING_ID_RE: Record<TrackingIdKind, RegExp> = {
  ga4: GA4_ID_RE,
  gtm: GTM_ID_RE,
  meta: META_PIXEL_RE,
  tiktok: TIKTOK_PIXEL_RE,
};

export const TRACKING_ID_HINT: Record<TrackingIdKind, string> = {
  ga4: "Mã đo lường GA4 dạng G-XXXXXXXXXX",
  gtm: "GTM ID dạng GTM-XXXXXXX",
  meta: "Meta Pixel ID gồm 8-20 chữ số",
  tiktok: "TikTok Pixel ID gồm 10-30 ký tự chữ in hoa và số",
};

/** Đoạn mã nhúng dài nhất còn đọc (đoạn mã của các nền tảng dưới 3.000 ký tự). */
const MAX_INPUT = 6000;
/** Dài hơn mức này thì coi là đoạn mã chứ không phải mã gõ tay. */
const TYPED_MAX = 40;

const SNIPPET: Record<TrackingIdKind, RegExp[]> = {
  ga4: [/(?:^|[^A-Z0-9])(G-[A-Z0-9]{6,14})(?![A-Z0-9])/i],
  gtm: [/(?:^|[^A-Z0-9])(GTM-[A-Z0-9]{4,12})(?![A-Z0-9])/i],
  meta: [/fbq\(\s*['"]init['"]\s*,\s*['"]?(\d{8,20})(?!\d)/i, /facebook\.com\/tr\?id=(\d{8,20})(?!\d)/i],
  tiktok: [/ttq\.load\(\s*['"]([A-Z0-9]{10,30})['"]/i, /sdkid=([A-Z0-9]{10,30})(?![A-Z0-9])/i],
};

/**
 * Rút mã định danh từ thứ quản trị viên gõ hoặc dán: mã trần, hoặc cả đoạn mã nhúng của nền tảng.
 * Không tìm thấy mã trong một đoạn dài thì trả chuỗi rỗng (không ghép bừa các chữ số trong đoạn mã).
 * Kết quả chưa chắc hợp lệ khi người dùng đang gõ dở: kiểm tra bằng `isTrackingId`.
 */
export function pickTrackingId(kind: TrackingIdKind, raw: string): string {
  const text = String(raw ?? "").slice(0, MAX_INPUT);
  for (const re of SNIPPET[kind]) {
    const m = re.exec(text);
    if (m?.[1]) return m[1].toUpperCase();
  }
  const bare = text.replace(/\s+/g, "");
  if (bare.length > TYPED_MAX) return "";
  return kind === "meta" ? bare.replace(/\D/g, "") : bare.toUpperCase();
}

export function isTrackingId(kind: TrackingIdKind, value: string): boolean {
  return TRACKING_ID_RE[kind].test(value);
}

/** Che bớt mã khi chỉ cần cho biết "đã có mã": giữ 4 ký tự cuối. */
export function maskTrackingId(value: string): string {
  return value.length > 6 ? `${value.slice(0, 2)}••••${value.slice(-4)}` : value;
}

export type TrackingIdSource = {
  ga4Enabled: boolean;
  ga4Id: string;
  gtmEnabled: boolean;
  gtmId: string;
  metaEnabled: boolean;
  metaPixelId: string;
  tiktokEnabled: boolean;
  tiktokPixelId: string;
};

export type ActiveTrackingIds = {
  ga4Id: string | null;
  gtmId: string | null;
  metaPixelId: string | null;
  tiktokPixelId: string | null;
};

/**
 * Mã nào thật sự được gắn lên trang: phải bật VÀ đúng định dạng.
 * GA4 gắn trực tiếp và GTM không chạy cùng lúc (GTM thường đã chứa thẻ GA4, chạy cả hai là đếm đôi):
 * form Admin từ chối bật cả hai, nếu dữ liệu cũ vẫn có cả hai thì GTM được giữ.
 */
export function activeTrackingIds(c: TrackingIdSource): ActiveTrackingIds {
  const gtmId = c.gtmEnabled && GTM_ID_RE.test(c.gtmId) ? c.gtmId : null;
  return {
    gtmId,
    ga4Id: !gtmId && c.ga4Enabled && GA4_ID_RE.test(c.ga4Id) ? c.ga4Id : null,
    metaPixelId: c.metaEnabled && META_PIXEL_RE.test(c.metaPixelId) ? c.metaPixelId : null,
    tiktokPixelId: c.tiktokEnabled && TIKTOK_PIXEL_RE.test(c.tiktokPixelId) ? c.tiktokPixelId : null,
  };
}
