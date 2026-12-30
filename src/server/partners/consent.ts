import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { PARTNERS } from "@/lib/handbook";
import { partnerConsentText, partnerSlugFromSource } from "@/lib/partners";
import { hasDatabase } from "@/lib/runtime";
import { hashContent } from "@/server/legal";
import { parseSourceCookie } from "@/server/tracking/acquisition";
import { COOKIE_SOURCE } from "@/server/tracking/events";
import { loadPartnerReportGate } from "./report";

/**
 * Ô đồng ý "được tính vào số liệu gửi đối tác". Chỉ hỏi người đến từ trang / link của một đối tác, và chỉ
 * khi Chính sách bảo mật đang công bố đã nêu việc này. Đối tác nào là do máy chủ suy ra từ nguồn đăng ký, không nhận
 * từ trình duyệt.
 */
export type PartnerConsentOffer = { slug: string; name: string; text: string; hash: string; privacyVersion: string };

const findPartner = (slug: string) => PARTNERS.find((p) => p.slug === slug);

async function offerFor(slug: string | null): Promise<PartnerConsentOffer | null> {
  const partner = slug ? findPartner(slug) : undefined;
  if (!partner || !hasDatabase()) return null;
  const gate = await loadPartnerReportGate();
  if (!gate.docsReady || !gate.privacyVersion) return null;
  const text = partnerConsentText(partner.name);
  return { slug: partner.slug, name: partner.name, text, hash: hashContent(text), privacyVersion: gate.privacyVersion };
}

/** Lúc đăng ký: nguồn chạm đầu còn nằm trong cookie, tài khoản chưa tạo. */
export async function loadSignupPartnerOffer() {
  const touch = parseSourceCookie((await cookies()).get(COOKIE_SOURCE)?.value);
  return offerFor(partnerSlugFromSource({ landingPath: touch?.l, utmSource: touch?.s }));
}

/** Sau khi có tài khoản: theo nguồn đăng ký đã ghi. `agreed` = đang được tính. */
export async function loadUserPartnerConsent(userId: string) {
  const source = await db.acquisition.findUnique({
    where: { userId },
    select: { landingPath: true, utmSource: true, partnerConsentSlug: true },
  });
  if (!source) return null;
  const offer = await offerFor(partnerSlugFromSource(source));
  if (source.partnerConsentSlug) {
    // Đã đồng ý thì luôn hiện để rút được, kể cả khi đối tác không còn trong danh sách hay chính sách đổi
    const name = findPartner(source.partnerConsentSlug)?.name ?? source.partnerConsentSlug;
    return { name, agreed: true, offer };
  }
  return offer ? { name: offer.name, agreed: false, offer } : null;
}
