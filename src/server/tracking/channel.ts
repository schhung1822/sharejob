import type { Channel } from "./events";

/**
 * Phân loại kênh theo quy tắc gần với "Default channel group" của GA4, bổ sung Zalo, Cốc Cốc, TikTok.
 */

const SEARCH = [
  "google",
  "bing",
  "yahoo",
  "coccoc",
  "cốc cốc",
  "duckduckgo",
  "yandex",
  "baidu",
  "ecosia",
  "naver",
  "search.brave",
  "qwant",
  "startpage",
];
const SOCIAL = [
  "facebook",
  "fb",
  "m.facebook",
  "l.facebook",
  "lm.facebook",
  "instagram",
  "ig",
  "tiktok",
  "youtube",
  "linkedin",
  "lnkd",
  "twitter",
  "x.com",
  "t.co",
  "threads",
  "pinterest",
  "reddit",
  "messenger",
  "telegram",
  "t.me",
  "discord",
  "quora",
  "vk",
];

const PAID_MEDIUM = /^(.*cp.*|ppc|retargeting|paid.*|ads?|display|banner|cpm|cpv|cpa)$/i;
const EMAIL_MEDIUM = /^(email|e-mail|e_mail|e mail|newsletter|mail)$/i;
const SOCIAL_MEDIUM = /^(social|social-network|social-media|sm|social network|social media|social_post)$/i;

function matchesAny(value: string, list: string[]): boolean {
  const v = value.toLowerCase();
  return list.some((k) => v === k || v.includes(`${k}.`) || v.startsWith(k) || v.endsWith(`.${k}`) || v.includes(k));
}

export function isSearchSource(v: string | null | undefined) {
  return Boolean(v) && matchesAny(v as string, SEARCH);
}
export function isSocialSource(v: string | null | undefined) {
  return Boolean(v) && matchesAny(v as string, SOCIAL);
}

export function classifyChannel(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referrerHost?: string | null;
  clickIdType?: string | null;
  siteHost?: string | null;
}): Channel {
  const source = (input.utmSource ?? "").trim().toLowerCase();
  const medium = (input.utmMedium ?? "").trim().toLowerCase();
  const campaign = (input.utmCampaign ?? "").trim().toLowerCase();
  let ref = (input.referrerHost ?? "")
    .trim()
    .toLowerCase()
    .replace(/^www\./, "");
  const site = (input.siteHost ?? "")
    .trim()
    .toLowerCase()
    .replace(/^www\./, "");
  if (ref && site && (ref === site || ref.endsWith(`.${site}`))) ref = "";
  const click = input.clickIdType ?? null;

  if (!source && !medium && !ref && !click) return "Direct";
  if (source === "(direct)" && (!medium || medium === "(none)" || medium === "(not set)")) return "Direct";

  // Zalo (nền tảng phổ biến tại Việt Nam) - tách kênh riêng
  if (source.includes("zalo") || ref.includes("zalo")) return "Zalo";

  if (EMAIL_MEDIUM.test(medium) || source === "email" || source === "newsletter") return "Email";

  const sourceOrRef = source || ref;
  const paid = PAID_MEDIUM.test(medium) || campaign.includes("cross-network") || Boolean(click);

  if (paid) {
    if (click === "gclid") return "Paid Search";
    if (click === "fbclid" || click === "ttclid") return "Paid Social";
    if (isSearchSource(sourceOrRef)) return "Paid Search";
    if (isSocialSource(sourceOrRef) || SOCIAL_MEDIUM.test(medium)) return "Paid Social";
    return "Other";
  }

  if (medium === "organic" || isSearchSource(sourceOrRef)) return "Organic Search";
  if (SOCIAL_MEDIUM.test(medium) || isSocialSource(sourceOrRef)) return "Organic Social";
  if (medium === "referral" || (ref && !source)) return "Referral";
  if (source && !medium) return "Referral";
  return "Other";
}

export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/**
 * Chỉ gửi origin + đường dẫn cho Meta/TikTok: query/hash có thể chứa token (huỷ đăng ký, đăng nhập, khoá MCP)
 * hoặc dữ liệu cá nhân.
 */
export function stripUrlForAds(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.origin}${u.pathname}`;
  } catch {
    return null;
  }
}
