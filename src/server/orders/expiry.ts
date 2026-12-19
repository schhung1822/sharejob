import "server-only";
import { db } from "@/lib/db";

/** Đơn đặt quá hạn ghi lúc gửi (đúng số ngày trong câu đồng ý người gửi đã đọc): xoá hẳn. */
export async function purgeOldServiceOrders(now: Date): Promise<number> {
  const res = await db.serviceOrder.deleteMany({ where: { expiresAt: { lt: now } } });
  return res.count;
}
