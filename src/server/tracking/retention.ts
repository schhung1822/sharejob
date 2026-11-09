import "server-only";
import { subMonths } from "date-fns";
import { db } from "@/lib/db";

/** Thời hạn lưu sự kiện phân tích: 14 tháng (công bố trong Chính sách bảo mật). */
export const ANALYTICS_RETENTION_MONTHS = 14;

/** Số dòng xoá mỗi lượt - tránh một câu DELETE khổng lồ khoá bảng lâu. */
const PURGE_BATCH = 5000;

/** Mốc xoá: subMonths kẹp về cuối tháng (31/03 - 1 tháng = 28/02), không tràn như setUTCMonth. */
export function analyticsCutoff(now = new Date()): Date {
  return subMonths(now, ANALYTICS_RETENTION_MONTHS);
}

/** Gọi từ bảo trì hằng ngày (src/server/maintenance.ts). Xoá theo lô theo id tăng dần. */
export async function purgeOldAnalytics(now = new Date()): Promise<number> {
  const cutoff = analyticsCutoff(now);
  let total = 0;
  for (;;) {
    const rows = await db.analyticsEvent.findMany({
      where: { ts: { lt: cutoff } },
      select: { id: true },
      orderBy: { id: "asc" },
      take: PURGE_BATCH,
    });
    if (!rows.length) break;
    const r = await db.analyticsEvent.deleteMany({ where: { id: { in: rows.map((x) => x.id) } } });
    total += r.count;
    if (rows.length < PURGE_BATCH) break;
  }
  return total;
}

/** Khi xoá tài khoản: bỏ liên kết userId khỏi sự kiện (giữ số liệu tổng hợp ẩn danh). */
export async function detachUserFromAnalytics(userId: string) {
  await db.analyticsEvent.updateMany({ where: { userId }, data: { userId: null } });
}
