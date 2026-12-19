import "server-only";
import { addDays } from "@/lib/format";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { getSetting, setSetting } from "@/server/settings";

/**
 * Cho một tin đang chờ lên trang. Người gọi đã kiểm tra quyền và doanh nghiệp đã xác minh.
 * `updatedAt` = bản người duyệt đang nhìn; trả false khi tin đã đổi hoặc không còn chờ duyệt.
 */
export async function publishPosting(input: {
  id: string;
  adminId: string;
  updatedAt?: Date;
  point?: { lat: number; lng: number } | null;
}): Promise<boolean> {
  const { postingDays } = await getSetting("jobs");
  const now = new Date();
  const res = await db.jobPosting.updateMany({
    where: { id: input.id, status: "PENDING", ...(input.updatedAt ? { updatedAt: input.updatedAt } : {}) },
    data: {
      status: "PUBLISHED",
      publishedAt: now,
      deadline: addDays(now, postingDays),
      // Hạn mới: cho phép nhắc "sắp hết hạn" lại từ đầu
      expiryNoticeAt: null,
      reviewedById: input.adminId,
      reviewedAt: now,
      rejectReason: null,
      ...(input.point ? { lat: input.point.lat, lng: input.point.lng } : {}),
    },
  });
  if (!res.count) return false;
  await audit({ actorId: input.adminId, action: "jobposting.approve", targetType: "jobPosting", targetId: input.id });
  return true;
}

/** Đã có tin thật thì tắt hẳn tin minh hoạ, kẻo tin thật hết hạn là tin tự sinh (mang tên thương hiệu thật) hiện lại. */
export async function disableSampleJobs(adminId: string): Promise<void> {
  const jobs = await getSetting("jobs");
  if (!jobs.sampleWhenEmpty) return;
  await setSetting("jobs", { ...jobs, sampleWhenEmpty: false }, adminId);
  await audit({ actorId: adminId, action: "settings.update", targetType: "setting", targetId: "jobs" });
}
