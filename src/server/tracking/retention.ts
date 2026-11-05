import "server-only";
import { db } from "@/lib/db";

/** Thời hạn lưu sự kiện phân tích: 14 tháng (công bố trong Chính sách bảo mật). */
export const ANALYTICS_RETENTION_MONTHS = 14;

/** Gọi từ bảo trì hằng ngày (src/server/maintenance.ts). */
export async function purgeOldAnalytics(now = new Date()): Promise<number> {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - ANALYTICS_RETENTION_MONTHS);
  const r = await db.analyticsEvent.deleteMany({ where: { ts: { lt: cutoff } } });
  return r.count;
}

/** Khi xoá tài khoản: bỏ liên kết userId khỏi sự kiện (giữ số liệu tổng hợp ẩn danh). */
export async function detachUserFromAnalytics(userId: string) {
  await db.analyticsEvent.updateMany({ where: { userId }, data: { userId: null } });
}
