import "server-only";
import { db } from "@/lib/db";
import { expiryNoticeRange } from "@/lib/posting-lifecycle";
import { notifyPoster } from "./notify";

/**
 * Email nhắc người đăng khi tin sắp hết hạn (`jobs.expiryNoticeDays` ngày trước hạn). Chạy trong `dailyMaintenance()`.
 * Mỗi hạn chỉ nhắc một lần: đánh dấu `expiryNoticeAt` nguyên tử TRƯỚC khi gửi nên hai lần chạy chồng nhau không gửi đôi;
 * gia hạn hoặc duyệt lại đặt dấu về null để hạn mới được nhắc tiếp. Chỉ nhắc tin đang hiển thị của doanh nghiệp đã xác minh
 * (đúng người gia hạn được) và tài khoản còn hoạt động. Trả về số email đã xếp gửi.
 */
export async function sendExpiryNotices(now: Date, days: number): Promise<number> {
  const range = expiryNoticeRange(now, days);
  if (!range) return 0;
  const due = {
    status: "PUBLISHED" as const,
    deadline: { gt: range.from, lte: range.to },
    expiryNoticeAt: null,
    employer: { managed: false, verifiedAt: { not: null }, owner: { status: "ACTIVE" as const } },
  };
  const rows = await db.jobPosting.findMany({ where: due, select: { id: true }, take: 500 });
  let sent = 0;
  for (const { id } of rows) {
    const claimed = await db.jobPosting.updateMany({ where: { ...due, id }, data: { expiryNoticeAt: now } });
    if (!claimed.count) continue;
    await notifyPoster(id, { kind: "expiring" });
    sent++;
  }
  return sent;
}
