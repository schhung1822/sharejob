"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { PublicTrackingConfig } from "@/server/tracking/config";
import { isExcludedPath } from "@/server/tracking/events";
import { CONSENT_EVENT, currentConsent } from "./consent";

/**
 * Tải GA4 / GTM / Meta Pixel / TikTok Pixel THEO ĐỒNG Ý:
 * - GA4 gắn trực tiếp (gtag.js): chỉ khi đồng ý Phân tích; không tải ở khu quản trị.
 * - GTM: khi đồng ý Phân tích hoặc Quảng cáo; Google Consent Mode v2 mặc định "denied", cập nhật theo lựa chọn.
 *   GA4 trực tiếp và GTM không chạy cùng lúc (`activeTrackingIds`).
 * - Meta, TikTok Pixel: chỉ khi đồng ý Quảng cáo.
 * Rút đồng ý sau khi đã tải → tải lại trang để gỡ script.
 * Không công cụ nào được tải khi đang ở trang bị loại trừ (`isExcludedPath`: khu quản trị, trang huỷ đăng ký
 * có mã người nhận trên URL...).
 */

type W = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  fbq?: ((...args: unknown[]) => void) & {
    callMethod?: unknown;
    queue?: unknown[];
    loaded?: boolean;
    version?: string;
    push?: unknown;
  };
  _fbq?: unknown;
  ttq?: Record<string, unknown> & { page?: () => void; load?: (id: string) => void };
  TiktokAnalyticsObject?: string;
  /** Mã GA4 đang chạy trên trang: `firePixels` dựa vào đây để gửi sự kiện cho GA4. */
  __ga4Id?: string;
};

function ensureGtag() {
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  if (!w.gtag) {
    w.gtag = function gtag() {
      // GTM yêu cầu đối tượng `arguments` gốc
      // eslint-disable-next-line prefer-rest-params
      (w.dataLayer as unknown[]).push(arguments);
    };
    w.gtag("consent", "default", {
      ad_storage: "denied",
      analytics_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      wait_for_update: 500,
    });
  }
  return w.gtag;
}

function injectScript(id: string, src: string) {
  if (document.getElementById(id)) return;
  const s = document.createElement("script");
  s.id = id;
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function loadGtm(gtmId: string) {
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  if (document.getElementById("gtm-script")) return;
  w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  injectScript("gtm-script", `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`);
}

/**
 * GA4 gắn trực tiếp. Lượt xem trang do GA4 tự ghi: lượt đầu khi `config`, các lượt sau theo thay đổi lịch sử
 * duyệt web (mục "Đo lường nâng cao" của luồng dữ liệu, mặc định bật) - không tự bắn `page_view` để khỏi đếm đôi.
 */
function loadGa4(measurementId: string) {
  const w = window as W;
  if (document.getElementById("ga4-script")) return;
  const gtag = ensureGtag();
  gtag("js", new Date());
  // Văn bản chỉ xếp Google vào nhóm Phân tích: tắt tín hiệu quảng cáo của Google, kể cả khi GA4 được nối Google Ads
  gtag("config", measurementId, { allow_google_signals: false, allow_ad_personalization_signals: false });
  w.__ga4Id = measurementId;
  injectScript("ga4-script", `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`);
}

function loadMeta(pixelId: string) {
  const w = window as W;
  if (w.fbq) return;
  const fbq = function (...args: unknown[]) {
    const f = fbq as unknown as { callMethod?: (...a: unknown[]) => void; queue: unknown[] };
    if (f.callMethod) f.callMethod(...args);
    else f.queue.push(args);
  } as W["fbq"] & { queue: unknown[] };
  fbq!.queue = [];
  fbq!.loaded = true;
  fbq!.version = "2.0";
  fbq!.push = fbq;
  w.fbq = fbq;
  if (!w._fbq) w._fbq = fbq;
  injectScript("meta-pixel", "https://connect.facebook.net/en_US/fbevents.js");
  // Tắt tự cấu hình: mặc định pixel tự gửi lượt bấm nút và metadata của trang (gồm dữ liệu JobPosting của tin),
  // trong khi chính sách nói chỉ gửi địa chỉ trang và các sự kiện đã liệt kê
  w.fbq!("set", "autoConfig", false, pixelId);
  w.fbq!("init", pixelId);
}

function loadTiktok(pixelId: string) {
  const w = window as W;
  if (w.ttq) return;
  w.TiktokAnalyticsObject = "ttq";
  const ttq: Record<string, unknown> & {
    _i?: Record<string, unknown>;
    _t?: Record<string, number>;
    _o?: Record<string, unknown>;
  } = [] as unknown as Record<string, unknown>;
  const methods = [
    "page",
    "track",
    "identify",
    "instances",
    "debug",
    "on",
    "off",
    "once",
    "ready",
    "alias",
    "group",
    "enableCookie",
    "disableCookie",
    "holdConsent",
    "revokeConsent",
    "grantConsent",
  ];
  const setAndDefer = (obj: Record<string, unknown>, m: string) => {
    obj[m] = (...args: unknown[]) => {
      (obj as unknown as unknown[]).push([m, ...args]);
    };
  };
  for (const m of methods) setAndDefer(ttq, m);
  ttq._i = { [pixelId]: [] };
  ttq._t = { [pixelId]: Date.now() };
  ttq._o = { [pixelId]: {} };
  w.ttq = ttq;
  injectScript(
    "tiktok-pixel",
    `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(pixelId)}&lib=ttq`,
  );
}

export function TrackingScripts({ config }: { config: PublicTrackingConfig }) {
  const pathname = usePathname();
  const [consent, setConsent] = React.useState<{ analytics: boolean; marketing: boolean } | null>(null);
  const loaded = React.useRef({ ga4: false, gtm: false, meta: false, tiktok: false });
  const excluded = isExcludedPath(pathname);

  React.useEffect(() => {
    ensureGtag();
    setConsent(currentConsent());
    const onChange = () => setConsent(currentConsent());
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, []);

  React.useEffect(() => {
    if (!consent) return;
    const gtag = ensureGtag();
    // GA4 gắn trực tiếp: Google chỉ thuộc nhóm Phân tích nên ba tín hiệu quảng cáo luôn bị từ chối.
    // GTM: giữ như trước (thẻ trong GTM tự theo Consent Mode).
    const ads = consent.marketing && !config.ga4Id ? "granted" : "denied";
    gtag("consent", "update", {
      analytics_storage: consent.analytics ? "granted" : "denied",
      ad_storage: ads,
      ad_user_data: ads,
      ad_personalization: ads,
    });
    const L = loaded.current;
    const revoked =
      (L.ga4 && !consent.analytics) ||
      (L.gtm && !consent.analytics && !consent.marketing) ||
      ((L.meta || L.tiktok) && !consent.marketing);
    if (revoked) {
      window.location.reload();
      return;
    }
    if (excluded) return;
    if (config.gtmId && (consent.analytics || consent.marketing) && !L.gtm) {
      loadGtm(config.gtmId);
      L.gtm = true;
    }
    if (config.metaPixelId && consent.marketing && !L.meta) {
      loadMeta(config.metaPixelId);
      L.meta = true;
    }
    if (config.tiktokPixelId && consent.marketing && !L.tiktok) {
      loadTiktok(config.tiktokPixelId);
      L.tiktok = true;
    }
  }, [consent, excluded, config.ga4Id, config.gtmId, config.metaPixelId, config.tiktokPixelId]);

  // GA4: chỉ khi đồng ý Phân tích. Khu quản trị không được đo: chưa tải thì không tải, đã tải thì bật cờ
  // `ga-disable-<mã>` của Google để không gửi gì. Đặt sau effect cập nhật consent để lệnh consent vào hàng trước.
  React.useEffect(() => {
    const id = config.ga4Id;
    if (!id || !consent?.analytics) return;
    (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = excluded;
    if (!excluded && !loaded.current.ga4) {
      loadGa4(id);
      loaded.current.ga4 = true;
    }
  }, [excluded, consent?.analytics, config.ga4Id]);

  // PageView cho pixel theo từng lần đổi trang (App Router)
  React.useEffect(() => {
    if (!consent?.marketing || isExcludedPath(pathname)) return;
    const w = window as W;
    if (typeof w.fbq === "function") w.fbq("track", "PageView");
    if (w.ttq && typeof w.ttq.page === "function") w.ttq.page();
  }, [pathname, consent?.marketing]);

  React.useEffect(() => {
    // Chỉ GTM đọc sự kiện này
    if (!config.gtmId || !consent || (!consent.analytics && !consent.marketing) || isExcludedPath(pathname)) return;
    const w = window as W;
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ event: "virtual_page_view", page_path: pathname, page_title: document.title });
  }, [pathname, consent, config.gtmId]);

  return null;
}
