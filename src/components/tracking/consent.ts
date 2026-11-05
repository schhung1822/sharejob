"use client";

import { COOKIE_CONSENT, serializeConsent, type ConsentState } from "@/server/tracking/events";

/** Lựa chọn cookie của người dùng: localStorage (chi tiết) + cookie `cookie_consent` (server đọc). */

const KEY = "cookie-consent-v2";
export const CONSENT_EVENT = "cookie-consent-changed";

export type CookieChoice = ConsentState & { necessary: true; at: string };

export function readCookieChoice(): CookieChoice | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<CookieChoice>;
    return {
      necessary: true,
      analytics: Boolean(v.analytics),
      marketing: Boolean(v.marketing),
      at: String(v.at ?? ""),
    };
  } catch {
    return null;
  }
}

export function currentConsent(): ConsentState {
  const c = readCookieChoice();
  return { analytics: Boolean(c?.analytics), marketing: Boolean(c?.marketing) };
}

export function saveCookieChoice(next: ConsentState) {
  const v: CookieChoice = {
    necessary: true,
    analytics: next.analytics,
    marketing: next.marketing,
    at: new Date().toISOString(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
    localStorage.removeItem("cookie-consent-v1");
  } catch {
    /* bỏ qua */
  }
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${COOKIE_CONSENT}=${encodeURIComponent(serializeConsent(next))}; path=/; max-age=${60 * 60 * 24 * 180}; samesite=lax${secure}`;
  if (!next.marketing) {
    for (const name of ["_fbp", "_fbc", "_ttp"]) expireCookie(name);
  }
  if (!next.analytics) {
    for (const c of document.cookie.split(";")) {
      const name = c.split("=")[0]?.trim();
      if (name && (name === "_ga" || name.startsWith("_ga_") || name === "_gid")) expireCookie(name);
    }
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: v }));
}

function expireCookie(name: string) {
  const host = location.hostname;
  const parts = host.split(".");
  const domains = ["", host, parts.length > 1 ? `.${parts.slice(-2).join(".")}` : ""];
  for (const d of domains) {
    document.cookie = `${name}=; path=/; max-age=0${d ? `; domain=${d}` : ""}`;
  }
}
