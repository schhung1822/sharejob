import "server-only";
import type { Prisma } from "@prisma/client";
import { decryptOptional, subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";
import { readPayee, type PayeeAccount } from "@/lib/payout";

/**
 * Phần lõi của ví và rút tiền, dùng chung cho action của cộng tác viên, action quản trị, xoá tài khoản và gỡ vai trò.
 * Không phải file "use server": các hàm ở đây KHÔNG tự kiểm tra quyền, nơi gọi phải kiểm tra trước.
 *
 * Tài khoản nhận tiền chỉ được giải mã ở ba nơi: bản che cho chính chủ (`readOwnPayee`), hộp xem có 2FA và nhật ký của
 * người chi (`payout-reveal.ts`), và bản xuất dữ liệu của chính người dùng. `tests/unit/payout-isolation.test.ts` canh.
 */

type Tx = Prisma.TransactionClient;

/** Tài khoản nhận tiền của chính người này (đã giải mã). Dữ liệu hỏng thì coi như chưa có. */
export async function readOwnPayee(
  userId: string,
  client: Pick<typeof db, "collaboratorPayee"> = db,
): Promise<(PayeeAccount & { savedAt: Date }) | null> {
  const row = await client.collaboratorPayee.findUnique({ where: { userId } });
  if (!row) return null;
  try {
    const account = readPayee(decryptOptional(row.accountEnc));
    return account ? { ...account, savedAt: row.savedAt } : null;
  } catch {
    return null;
  }
}

/** Khoá hàng người dùng: hai yêu cầu song song của cùng một người phải lần lượt. */
export async function lockUser(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
}

/**
 * Huỷ mọi yêu cầu rút đang chờ của một người và thả các mốc ra để rút lại được. Trả về số yêu cầu đã huỷ.
 * `status` = "CANCELLED" (người dùng hoặc hệ thống huỷ).
 */
export async function cancelPendingWithdrawals(tx: Tx, userId: string, now = new Date()): Promise<number> {
  const pending = await tx.withdrawal.findMany({
    where: { collaboratorId: userId, status: "PENDING" },
    select: { id: true },
  });
  if (!pending.length) return 0;
  const ids = pending.map((w) => w.id);
  await tx.placementMilestone.updateMany({
    where: { withdrawalId: { in: ids }, paidAt: null },
    data: { withdrawalId: null },
  });
  await tx.withdrawal.updateMany({
    where: { id: { in: ids }, status: "PENDING" },
    data: { status: "CANCELLED", decidedAt: now },
  });
  return ids.length;
}

/**
 * Xoá tài khoản nhận tiền = rút đồng ý: huỷ yêu cầu đang chờ (không còn nơi nhận), xoá bản ghi và ghi bản rút đồng ý.
 * `channel`: "web" khi chính chủ xoá, "admin" khi gỡ vai trò, "system" khi xoá tài khoản.
 */
export async function removePayee(tx: Tx, userId: string, channel: "web" | "admin" | "system"): Promise<boolean> {
  const removed = await tx.collaboratorPayee.deleteMany({ where: { userId } });
  if (!removed.count) return false;
  await cancelPendingWithdrawals(tx, userId);
  await tx.consentRecord.create({
    data: {
      userId,
      subjectRef: subjectRef(userId),
      type: "COLLABORATOR_PAYEE",
      granted: false,
      refId: "payee",
      channel,
    },
  });
  return true;
}

/** Số khoản hoa hồng chưa chi (chưa huỷ) của một người: còn thì chưa rời chương trình hay gỡ vai trò được. */
export function countOwedMilestones(userId: string, client: Pick<typeof db, "placementMilestone"> = db) {
  return client.placementMilestone.count({
    where: { placement: { collaboratorId: userId }, paidAt: null, cancelledAt: null, payoutVnd: { gt: 0 } },
  });
}
