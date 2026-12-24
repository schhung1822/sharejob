import "server-only";
import { db } from "@/lib/db";
import { notifyEmployerOfApplication } from "@/server/jobapply/notify";

/**
 * Chuyển hồ sơ đang giữ cho nhà tuyển dụng. Từ lúc này hồ sơ như mọi hồ sơ khác: thời gian chờ phản hồi tính từ
 * `deliveredAt`. Trả false khi hồ sơ không còn bị giữ (đã chuyển, đã rút).
 */
export async function releaseApplication(applicationId: string, now = new Date()): Promise<boolean> {
  const res = await db.jobApplication.updateMany({
    where: { id: applicationId, heldAt: { not: null }, status: { not: "WITHDRAWN" } },
    data: { heldAt: null, deliveredAt: now, statusAt: now, rejectReasonEnc: null },
  });
  if (!res.count) return false;
  const row = await db.jobApplication.findUnique({ where: { id: applicationId }, select: { postingId: true } });
  if (row) await notifyEmployerOfApplication(row.postingId, now);
  return true;
}

/**
 * Hồ sơ đang giữ mà không còn người giới thiệu (cộng tác viên rời chương trình, xoá tài khoản; ứng viên ngừng chia sẻ):
 * không còn gì để duyệt nên chuyển đi như hồ sơ tự nộp. Hồ sơ đã bị trả lời "chưa chuyển" (có lý do) thì chờ ứng viên tự
 * quyết định. Hồ sơ đã duyệt mà lần chuyển bị đứt giữa chừng cũng được chuyển nốt ở đây.
 */
export async function releaseOrphanedApplications(now = new Date()): Promise<number> {
  const rows = await db.jobApplication.findMany({
    where: {
      heldAt: { not: null },
      status: { not: "WITHDRAWN" },
      rejectReasonEnc: null,
      OR: [
        { referral: { is: null } },
        { referral: { is: { revokedAt: { not: null } } } },
        { referral: { is: { review: "APPROVED" } } },
      ],
    },
    select: { id: true },
    take: 500,
  });
  let released = 0;
  for (const r of rows) if (await releaseApplication(r.id, now)) released++;
  return released;
}
