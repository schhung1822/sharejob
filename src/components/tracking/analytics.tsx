"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { COOKIE_SOURCE, isExcludedPath, type SourceTouch } from "@/server/tracking/events";
import { CONSENT_EVENT, currentConsent } from "./consent";
import { newEventId, sendFirstParty } from "./track";

/**
 * Thu thập first-party: page_view theo từng lần đổi route (App Router), thời gian tương tác
 * (chỉ tính khi tab hiển thị, gửi bằng sendBeacon khi rời trang/ẩn tab), và nguồn chạm đầu (UTM).
 */

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;

function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function externalReferrer(): string | null {
  const r = document.referrer;
  if (!r) return null;
  try {
    const u = new URL(r);
    return u.host === location.host ? null : r;
  } catch {
    return null;
  }
}

function landingParams() {
  const sp = new URLSearchParams(location.search);
  const utm = {
    source: sp.get("utm_source") ?? undefined,
    medium: sp.get("utm_medium") ?? undefined,
    campaign: sp.get("utm_campaign") ?? undefined,
    term: sp.get("utm_term") ?? undefined,
    content: sp.get("utm_content") ?? undefined,
  };
  const clickIdType =
    sp.get("gclid") || sp.get("gbraid") || sp.get("wbraid")
      ? ("gclid" as const)
      : sp.get("fbclid")
        ? ("fbclid" as const)
        : sp.get("ttclid")
          ? ("ttclid" as const)
          : undefined;
  const hasUtm = UTM_KEYS.some((k) => sp.get(k));
  return { utm: hasUtm ? utm : undefined, clickIdType };
}

/** Lưu nguồn chạm đầu vào cookie `aicv_src` (phiên; 30 ngày nếu đã đồng ý Phân tích). Không ghi đè. */
function captureFirstTouch(analytics: boolean) {
  // Trang bị loại trừ có thể mang mã riêng trên địa chỉ (lời mời, huỷ đăng ký): không ghi vào nguồn truy cập
  if (readCookie(COOKIE_SOURCE) || isExcludedPath(location.pathname)) return;
  const { utm, clickIdType } = landingParams();
  const ref = externalReferrer();
  let refHost: string | undefined;
  try {
    refHost = ref ? new URL(ref).hostname.replace(/^www\./, "") : undefined;
  } catch {
    refHost = undefined;
  }
  const touch: SourceTouch = {
    s: utm?.source?.slice(0, 100),
    m: utm?.medium?.slice(0, 100),
    c: utm?.campaign?.slice(0, 150),
    t: utm?.term?.slice(0, 150),
    n: utm?.content?.slice(0, 150),
    k: clickIdType,
    r: refHost,
    l: location.pathname.slice(0, 200),
    at: new Date().toISOString(),
  };
  const value = encodeURIComponent(JSON.stringify(touch));
  const secure = location.protocol === "https:" ? "; secure" : "";
  const maxAge = analytics ? `; max-age=${60 * 60 * 24 * 30}` : "";
  document.cookie = `${COOKIE_SOURCE}=${value}; path=/; samesite=lax${maxAge}${secure}`;
}

export function Analytics({ enabled }: { enabled: boolean }) {
  const pathname = usePathname();
  const first = React.useRef(true);
  const prevUrl = React.useRef<string | null>(null);
  const visibleSince = React.useRef<number | null>(null);
  const accumulated = React.useRef(0);
  const currentPath = React.useRef<string | null>(null);

  const flushEngagement = React.useCallback(
    (beacon: boolean) => {
      if (visibleSince.current !== null) {
        accumulated.current += Date.now() - visibleSince.current;
        visibleSince.current = document.visibilityState === "visible" ? Date.now() : null;
      }
      const ms = Math.round(accumulated.current);
      const path = currentPath.current;
      accumulated.current = 0;
      if (!enabled || !path || isExcludedPath(path) || ms < 1000) return;
      sendFirstParty({ name: "user_engagement", path, engagementMs: Math.min(ms, 3_600_000) }, beacon);
    },
    [enabled],
  );

  React.useEffect(() => {
    try {
      captureFirstTouch(currentConsent().analytics);
    } catch {
      /* bỏ qua */
    }
    const onConsent = () => {
      // Đồng ý Phân tích sau khi đã vào trang → giữ nguồn chạm đầu 30 ngày
      const v = readCookie(COOKIE_SOURCE);
      if (v && currentConsent().analytics) {
        const secure = location.protocol === "https:" ? "; secure" : "";
        document.cookie = `${COOKIE_SOURCE}=${encodeURIComponent(v)}; path=/; samesite=lax; max-age=${60 * 60 * 24 * 30}${secure}`;
      }
    };
    window.addEventListener(CONSENT_EVENT, onConsent);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushEngagement(true);
      else visibleSince.current = Date.now();
    };
    const onPageHide = () => flushEngagement(true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener(CONSENT_EVENT, onConsent);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [flushEngagement]);

  React.useEffect(() => {
    // Trang trước: gửi thời gian tương tác
    if (currentPath.current && currentPath.current !== pathname) flushEngagement(false);
    currentPath.current = pathname;
    visibleSince.current = document.visibilityState === "visible" ? Date.now() : null;
    accumulated.current = 0;

    if (!enabled || isExcludedPath(pathname)) {
      prevUrl.current = location.href;
      first.current = false;
      return;
    }
    const landing = first.current ? landingParams() : { utm: undefined, clickIdType: undefined };
    sendFirstParty({
      name: "page_view",
      eventId: newEventId(),
      path: pathname,
      title: document.title.slice(0, 200),
      referrer: first.current ? (externalReferrer() ?? undefined) : (prevUrl.current ?? undefined),
      utm: landing.utm,
      clickIdType: landing.clickIdType,
    });
    prevUrl.current = location.href;
    first.current = false;
  }, [pathname, enabled, flushEngagement]);

  return null;
}
