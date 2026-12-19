import { isFilled } from "@/lib/setting-filled";

/**
 * Liên hệ hỗ trợ và mạng xã hội (phần thuần). Đường dẫn sửa ở Admin › Cài đặt › Website; chưa điền thì giao diện vẫn
 * hiện icon / nút nhưng không bấm được. Chỉ là liên kết thường, không nhúng mã của mạng xã hội.
 */

export const SOCIALS = [
  { id: "facebook", key: "facebookUrl", label: "Facebook" },
  { id: "youtube", key: "youtubeUrl", label: "YouTube" },
  { id: "tiktok", key: "tiktokUrl", label: "TikTok" },
  { id: "threads", key: "threadsUrl", label: "Threads" },
  { id: "zalo", key: "zaloUrl", label: "Zalo" },
  { id: "linkedin", key: "linkedinUrl", label: "LinkedIn" },
] as const;
export type SocialKey = (typeof SOCIALS)[number]["key"];

/** Chỉ nhận địa chỉ https: giá trị khác (kể cả `javascript:`) coi như chưa điền. */
export function httpsUrl(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  return /^https:\/\/[^\s]+$/i.test(v) ? v : "";
}

export function socialLinks(site: Partial<Record<SocialKey, string>>) {
  return SOCIALS.map((s) => ({ id: s.id, label: s.label, href: httpsUrl(site[s.key]) }));
}
export type SocialLink = ReturnType<typeof socialLinks>[number];

export type SupportContacts = { zaloHref: string; hotline: string; hotlineHref: string };

/** Zalo hỗ trợ để trống thì dùng link Zalo mạng xã hội; hotline để trống thì dùng số của pháp nhân nếu đã điền thật. */
export function supportContacts(
  site: { supportZaloUrl?: string; zaloUrl?: string; hotline?: string },
  company: { phone?: string },
): SupportContacts {
  const hotline = [site.hotline, company.phone].map((v) => (v ?? "").trim()).find((v) => isFilled(v)) ?? "";
  const digits = hotline.replace(/[^\d+]/g, "");
  return {
    zaloHref: httpsUrl(site.supportZaloUrl) || httpsUrl(site.zaloUrl),
    hotline: digits ? hotline : "",
    hotlineHref: digits ? `tel:${digits}` : "",
  };
}
