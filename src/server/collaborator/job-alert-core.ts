import "server-only";
import type { Prisma } from "@prisma/client";
import { subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";
import { requestMeta } from "@/server/audit";

/** Từ đâu mà rút: chính chủ trên web, link tắt trong email, quản trị viên, hay hệ thống (xoá tài khoản, hết hạn). */
export type AlertWithdrawChannel = "web" | "email" | "admin" | "system";

/** IP và thiết bị chỉ ghi khi chính người dùng thao tác (web, link trong email), không ghi của quản trị viên. */
export type WithdrawMeta = { ip: string | null; userAgent: string | null };

/**
 * Bản rút đồng ý nhận email báo việc: nối với bản đồng ý gần nhất bằng mã băm của câu đã tích (`consentHash`), để sau này
 * chứng minh được rút đồng ý nào.
 */
function withdrawal(
  userId: string,
  consentHash: string | null,
  channel: AlertWithdrawChannel,
  meta?: WithdrawMeta,
): Prisma.ConsentRecordUncheckedCreateInput {
  return {
    userId,
    subjectRef: subjectRef(userId),
    type: "COLLABORATOR_JOB_ALERT",
    granted: false,
    refId: "job-alert",
    contentHash: consentHash,
    channel,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
  };
}

/**
 * Tắt email báo việc (giữ tiêu chí) và ghi bản rút đồng ý. Là rút đồng ý nên không phụ thuộc cổng tính năng. Không tự
 * kiểm tra quyền: nơi gọi phải xác định đúng người (phiên đăng nhập hoặc link tắt có chữ ký). Trả về true khi vừa tắt.
 */
export async function stopAlertEmail(
  tx: Prisma.TransactionClient,
  userId: string,
  channel: AlertWithdrawChannel,
  meta?: WithdrawMeta,
): Promise<boolean> {
  const had = await tx.collaboratorJobAlert.findUnique({
    where: { collaboratorId: userId },
    select: { email: true, consentHash: true },
  });
  if (!had?.email) return false;
  const off = await tx.collaboratorJobAlert.updateMany({
    where: { collaboratorId: userId, email: true },
    data: { email: false },
  });
  if (!off.count) return false;
  await tx.consentRecord.create({ data: withdrawal(userId, had.consentHash, channel, meta) });
  return true;
}

/**
 * Xoá tiêu chí theo dõi việc của một cộng tác viên. Đang bật email thì ghi thêm bản rút đồng ý. Dùng khi chính chủ xoá
 * ("web"), khi quản trị viên từ chối đăng ký hoặc gỡ vai trò ("admin"). Không tự kiểm tra quyền: nơi gọi phải kiểm tra.
 * Phải gọi TRƯỚC khi xoá hồ sơ chương trình (bảng này xoá theo hồ sơ đó). Trả về true khi có tiêu chí để xoá.
 */
export async function dropJobAlert(
  tx: Prisma.TransactionClient,
  userId: string,
  channel: AlertWithdrawChannel,
  meta?: WithdrawMeta,
): Promise<boolean> {
  const had = await tx.collaboratorJobAlert.findUnique({
    where: { collaboratorId: userId },
    select: { email: true, consentHash: true },
  });
  if (!had) return false;
  await tx.collaboratorJobAlert.delete({ where: { collaboratorId: userId } });
  if (had.email) await tx.consentRecord.create({ data: withdrawal(userId, had.consentHash, channel, meta) });
  return true;
}

/**
 * Tắt email báo việc theo link có chữ ký trong email (trang xác nhận hoặc nút tắt một chạm của hộp thư). Nơi gọi đã kiểm
 * tra chữ ký; tài khoản không còn, hoặc email đã tắt từ trước, thì không làm gì.
 */
export async function stopAlertEmailByLink(userId: string): Promise<boolean> {
  const meta = await requestMeta();
  return db.$transaction((tx) => stopAlertEmail(tx, userId, "email", meta));
}
