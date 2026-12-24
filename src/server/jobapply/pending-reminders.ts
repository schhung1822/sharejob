import "server-only";
import { db } from "@/lib/db";
import { hiringDocsReady } from "@/lib/hiring";
import { getSetting } from "@/server/settings";
import { loadApplicationDocs } from "./docs";
import { notifyEmployerOfPending } from "./notify";

const HOUR_MS = 3_600_000;
/** Hồ sơ cũ hơn chừng này không nhắc nữa (tránh gửi dồn khi vừa bật tính năng). */
const MAX_AGE_HOURS = 24 * 14;

/**
 * Nhắc người đăng khi hồ sơ đã nộp quá `jobs.employerReminderHours` giờ mà chưa được trả lời (vẫn "Đã nộp" hoặc "Đã xem").
 * Chạy trong `dailyMaintenance()`. Mỗi hồ sơ chỉ tính một lần: đánh dấu `pendingReminderAt` nguyên tử TRƯỚC khi gửi.
 * Gộp một email cho mỗi tin, chỉ có số hồ sơ, không tên. Chỉ tin của doanh nghiệp đã xác minh (xem được hồ sơ), khi công
 * tắc xem hồ sơ và email cho doanh nghiệp đang bật, và Điều khoản + Chính sách bảo mật đã công bố bản có nói về email này.
 * Trả về số email đã xếp gửi.
 */
export async function sendPendingReminders(now: Date): Promise<number> {
  const cfg = await getSetting("jobs");
  const hours = cfg.employerReminderHours;
  if (!hours || !cfg.applicationNotifyEmployer || !cfg.applicationViewEnabled) return 0;
  const docs = await loadApplicationDocs();
  if (!docs.ok || !hiringDocsReady(docs)) return 0;
  const age = {
    lte: new Date(now.getTime() - hours * HOUR_MS),
    gt: new Date(now.getTime() - Math.max(MAX_AGE_HOURS, hours * 2) * HOUR_MS),
  };
  const due = {
    status: { in: ["SUBMITTED" as const, "VIEWED" as const] },
    heldAt: null,
    // Hồ sơ tuyển hộ qua bước duyệt: tính từ lúc sharejob.vn chuyển, không tính thời gian chờ duyệt
    OR: [{ deliveredAt: null, createdAt: age }, { deliveredAt: age }],
    pendingReminderAt: null,
    applicant: { status: "ACTIVE" as const },
    // Tin sharejob.vn nhận thay do quản trị viên theo dõi ở khu quản trị, không có người đăng để nhắc
    posting: { employer: { managed: false, verifiedAt: { not: null }, owner: { status: "ACTIVE" as const } } },
  };
  const rows = await db.jobApplication.findMany({ where: due, select: { id: true, postingId: true }, take: 1000 });
  const byPosting = new Map<string, string[]>();
  for (const r of rows) byPosting.set(r.postingId, [...(byPosting.get(r.postingId) ?? []), r.id]);
  let sent = 0;
  for (const [postingId, ids] of byPosting) {
    const claimed = await db.jobApplication.updateMany({
      where: { ...due, id: { in: ids } },
      data: { pendingReminderAt: now },
    });
    if (!claimed.count) continue;
    await notifyEmployerOfPending(postingId, claimed.count);
    sent++;
  }
  return sent;
}
