import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { hasDatabase } from "@/lib/runtime";
import { ORDER_MIN_PRIVACY_VERSION, orderConsentText } from "@/lib/service-order";
import { isFilled } from "@/lib/setting-filled";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";

export type OrderGate =
  | { open: false }
  | {
      open: true;
      privacyVersion: string;
      consentText: string;
      retentionDays: number;
      minHeads: { worker: number; technician: number };
    };

/** Form đặt đơn chỉ mở khi đang bật và Chính sách bảo mật đang công bố đã nói về dữ liệu của đơn. */
export async function loadOrderGate(): Promise<OrderGate> {
  if (!hasDatabase()) return { open: false };
  const cfg = await getSetting("recruiting");
  if (!cfg.orderEnabled) return { open: false };
  const privacy = await getPublishedDoc("PRIVACY");
  if (!privacy || !isDocVersionAtLeast(privacy.version, ORDER_MIN_PRIVACY_VERSION)) return { open: false };
  const [company, site, partner] = await Promise.all([getSetting("company"), getSetting("site"), getSetting("partner")]);
  // Người gửi phải biết ai nhận dữ liệu: chưa điền pháp nhân thật thì không mở (trừ máy phát triển)
  if (!isFilled(company.name) && process.env.NODE_ENV === "production") return { open: false };
  return {
    open: true,
    privacyVersion: privacy.version,
    consentText: orderConsentText({
      controller: isFilled(company.name) ? company.name : site.name,
      retentionDays: cfg.orderRetentionDays,
    }),
    retentionDays: cfg.orderRetentionDays,
    minHeads: { worker: partner.workerMinHeads, technician: partner.technicianMinHeads },
  };
}
