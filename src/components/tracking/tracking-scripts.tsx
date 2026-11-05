"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { PublicTrackingConfig } from "@/server/tracking/config";
import { isExcludedPath } from "@/server/tracking/events";
import { CONSENT_EVENT, currentConsent } from "./consent";

/**
 * Tải GTM / Meta Pixel / TikTok Pixel THEO ĐỒNG Ý:
 * - GTM: khi đồng ý Phân tích hoặc Quảng cáo; Google Consent Mode v2 mặc định "denied", cập nhật theo lựa chọn.
 * - Meta, TikTok Pixel: chỉ khi đồng ý Quảng cáo.
 * Rút đồng ý sau khi đã tải → tải lại trang để gỡ script.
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
  const loaded = React.useRef({ gtm: false, meta: false, tiktok: false });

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
    gtag("consent", "update", {
      analytics_storage: consent.analytics ? "granted" : "denied",
      ad_storage: consent.marketing ? "granted" : "denied",
      ad_user_data: consent.marketing ? "granted" : "denied",
      ad_personalization: consent.marketing ? "granted" : "denied",
    });
    const L = loaded.current;
    const revoked = (L.gtm && !consent.analytics && !consent.marketing) || ((L.meta || L.tiktok) && !consent.marketing);
    if (revoked) {
      window.location.reload();
      return;
    }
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
  }, [consent, config.gtmId, config.metaPixelId, config.tiktokPixelId]);

  // PageView cho pixel theo từng lần đổi trang (App Router)
  React.useEffect(() => {
    if (!consent?.marketing || isExcludedPath(pathname)) return;
    const w = window as W;
    if (typeof w.fbq === "function") w.fbq("track", "PageView");
    if (w.ttq && typeof w.ttq.page === "function") w.ttq.page();
  }, [pathname, consent?.marketing]);

  React.useEffect(() => {
    if (!consent || (!consent.analytics && !consent.marketing) || isExcludedPath(pathname)) return;
    const w = window as W;
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ event: "virtual_page_view", page_path: pathname, page_title: document.title });
  }, [pathname, consent]);

  return null;
}
