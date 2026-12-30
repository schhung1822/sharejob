import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { PARTNER_REPORT_MIN_PRIVACY_VERSION, partnerHref, partnerUtmSource, type PartnerStats } from "@/lib/partners";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";

/**
 * Số liệu TỔNG HỢP của một đối tác. Chỉ đếm, không đọc tên, liên hệ, CV hay nội dung hồ sơ.
 *
 * - `consentedOnly`: chỉ tính người đã tự đồng ý được tính cho đối tác này. Mọi số đưa ra ngoài phải dùng cờ này.
 * - Không có cờ: tính mọi người đến từ trang / link của đối tác (nguồn đăng ký), chỉ dùng nội bộ ở khu quản trị.
 */
export async function partnerStats(
  slug: string,
  opts: { since?: Date | null; before?: Date; consentedOnly?: boolean } = {},
): Promise<PartnerStats> {
  const path = partnerHref(slug);
  const range = {
    ...(opts.since ? { gte: opts.since } : {}),
    ...(opts.before ? { lt: opts.before } : {}),
  };
  const ranged = Boolean(opts.since || opts.before);
  const cohort: Prisma.UserWhereInput = {
    status: { not: "DELETED" },
    roles: { some: { role: "CANDIDATE" } },
    acquisition: opts.consentedOnly
      ? { is: { partnerConsentSlug: slug } }
      : { is: { OR: [{ landingPath: path }, { utmSource: partnerUtmSource(slug) }] } },
    ...(ranged ? { createdAt: range } : {}),
  };
  const withUser = (extra: Prisma.UserWhereInput) => db.user.count({ where: { AND: [cohort, extra] } });
  const [views, accounts, withCv, applied, interviewed, hired] = await Promise.all([
    db.analyticsEvent.count({ where: { name: "page_view", path, ...(ranged ? { ts: range } : {}) } }),
    db.user.count({ where: cohort }),
    withUser({ cvs: { some: { status: "READY" } } }),
    withUser({ applications: { some: { status: { not: "WITHDRAWN" } } } }),
    withUser({ applications: { some: { status: { in: ["INTERVIEW", "OFFERED", "HIRED"] } } } }),
    withUser({ applications: { some: { status: "HIRED" } } }),
  ]);
  return { views, accounts, withCv, applied, interviewed, hired };
}

export const sinceDays = (days: number | null, now = new Date()) =>
  days === null ? null : new Date(now.getTime() - days * 86_400_000);

/** Link báo cáo cho đối tác chỉ mở khi quản trị viên bật VÀ Chính sách bảo mật đang công bố đã nêu việc này. */
export async function loadPartnerReportGate() {
  const [cfg, privacy] = await Promise.all([getSetting("partners"), getPublishedDoc("PRIVACY")]);
  const docsReady = Boolean(privacy && isDocVersionAtLeast(privacy.version, PARTNER_REPORT_MIN_PRIVACY_VERSION));
  return {
    enabled: cfg.reportEnabled,
    docsReady,
    open: cfg.reportEnabled && docsReady,
    minGroup: cfg.minGroupSize,
    privacyVersion: privacy?.version ?? null,
  };
}
