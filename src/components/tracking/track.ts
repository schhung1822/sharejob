"use client";

import { TRACK_EVENTS, isExcludedPath, type TrackEventName } from "@/server/tracking/events";

/**
 * Bắn sự kiện đồng thời: GA4 hoặc dataLayer (GTM) + Meta Pixel + TikTok Pixel + bộ thu first-party /api/t.
 * Cùng một eventId cho mọi kênh để Meta/TikTok khử trùng lặp với CAPI/Events API phía server.
 * Pixel chỉ chạy khi đã tải (tức người dùng đã đồng ý Quảng cáo); GA4 chỉ khi đã tải (đã đồng ý Phân tích).
 * Sự kiện chỉ mang tên, mã sự kiện và tham số kỹ thuật - không đưa thông tin của người dùng vào `params`.
 */

type Fbq = (...args: unknown[]) => void;
type Ttq = {
  track: (name: string, params?: Record<string, unknown>, opts?: Record<string, unknown>) => void;
  page: () => void;
};
type W = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __ga4Id?: string;
  fbq?: Fbq;
  ttq?: Ttq;
};

const META_STANDARD = new Set(["PageView", "CompleteRegistration", "Lead", "SubmitApplication"]);

export function newEventId(): string {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export type TrackParams = {
  value?: number;
  currency?: string;
  content_name?: string;
  [k: string]: string | number | boolean | undefined;
};

/** Chỉ bắn pixel/GTM (dùng khi server đã ghi first-party + CAPI với cùng eventId). */
export function firePixels(name: TrackEventName, eventId: string, params: TrackParams = {}) {
  if (typeof window === "undefined") return;
  const w = window as W;
  const def = TRACK_EVENTS[name];
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
  // GA4 gắn trực tiếp nhận lệnh gtag (tên sự kiện giữ nguyên); không có GA4 thì đẩy vào dataLayer cho GTM.
  // Hai cách không dùng cùng lúc để một sự kiện không vào Google hai lần.
  if (w.__ga4Id && typeof w.gtag === "function") {
    if (name !== "page_view") w.gtag("event", name, { ...clean, event_id: eventId, send_to: w.__ga4Id });
  } else if (Array.isArray(w.dataLayer)) w.dataLayer.push({ event: name, event_id: eventId, ...clean });
  if (def.meta && typeof w.fbq === "function") {
    w.fbq(META_STANDARD.has(def.meta) ? "track" : "trackCustom", def.meta, clean, { eventID: eventId });
  }
  if (def.tiktok && w.ttq && typeof w.ttq.track === "function" && name !== "page_view") {
    w.ttq.track(def.tiktok, clean, { event_id: eventId });
  }
}

/**
 * Bắn pixel / GA4 sau khi trình duyệt đã chuyển sang `path`. Pixel tự gửi địa chỉ trang hiện tại, nên sự kiện
 * xảy ra ở trang mang đường dẫn của một tin (trang nộp hồ sơ, trang đăng tin) được bắn ở trang danh sách chung
 * để bên nhận không biết đó là tin nào. Quá 8 giây chưa tới trang đó thì bỏ, không bắn ở trang khác.
 */
export function firePixelsAt(path: string, name: TrackEventName, eventId: string, params: TrackParams = {}) {
  if (typeof window === "undefined") return;
  let tries = 0;
  const timer = window.setInterval(() => {
    tries += 1;
    if (location.pathname === path) {
      window.clearInterval(timer);
      firePixels(name, eventId, params);
    } else if (tries >= 80) window.clearInterval(timer);
  }, 100);
}

/** Gửi sự kiện tới bộ thu first-party. */
export function sendFirstParty(payload: Record<string, unknown>, beacon = false) {
  try {
    const body = JSON.stringify(payload);
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon("/api/t", new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch("/api/t", {
      method: "POST",
      body,
      keepalive: true,
      headers: { "content-type": "application/json" },
    }).catch(() => undefined);
  } catch {
    /* bỏ qua */
  }
}

/** Ghi một sự kiện ở mọi kênh. Trả về eventId. */
export function track(
  name: TrackEventName,
  params: TrackParams = {},
  opts: { eventId?: string; serverRecorded?: boolean } = {},
) {
  const eventId = opts.eventId ?? newEventId();
  if (typeof window === "undefined") return eventId;
  firePixels(name, eventId, params);
  if (!opts.serverRecorded && !isExcludedPath(location.pathname)) {
    const props: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(params)) if (v !== undefined && k !== "value") props[k] = v;
    sendFirstParty({
      name,
      eventId,
      path: location.pathname,
      title: document.title,
      value: typeof params.value === "number" ? params.value : undefined,
      props: Object.keys(props).length ? props : undefined,
    });
  }
  return eventId;
}
