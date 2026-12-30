import "server-only";
import type { Prisma } from "@prisma/client";
import { subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";

/** Từ đâu mà rời kho: chính chủ trên web, quản trị viên (gỡ vai trò), hay hệ thống (hết hạn, xoá tài khoản). */
export type PoolWithdrawChannel = "web" | "admin" | "system";

/** IP và thiết bị chỉ ghi khi chính người dùng thao tác. */
export type PoolWithdrawMeta = { ip: string | null; userAgent: string | null };

type Tx = Prisma.TransactionClient;

export async function lockPoolUser(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
}

/** Bản rút đồng ý, nối với bản đồng ý gần nhất bằng mã băm của câu đã tích. */
export function poolWithdrawal(
  userId: string,
  consentHash: string | null,
  channel: PoolWithdrawChannel,
  meta?: PoolWithdrawMeta,
): Prisma.ConsentRecordUncheckedCreateInput {
  return {
    userId,
    subjectRef: subjectRef(userId),
    type: "TALENT_POOL",
    granted: false,
    refId: "talent-pool",
    contentHash: consentHash,
    channel,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
  };
}

/**
 * Đưa một người ra khỏi kho ứng viên: xoá dòng tham gia (nhật ký mở xem xoá theo) và ghi bản rút đồng ý. Là rút đồng ý nên
 * không phụ thuộc cổng tính năng. Không tự kiểm tra quyền: nơi gọi phải xác định đúng người. Trả về true khi có dòng để xoá.
 */
export async function dropTalentPool(
  tx: Tx,
  userId: string,
  channel: PoolWithdrawChannel,
  meta?: PoolWithdrawMeta,
): Promise<boolean> {
  const had = await tx.talentPoolEntry.findUnique({ where: { userId }, select: { consentHash: true } });
  if (!had) return false;
  await tx.talentPoolEntry.delete({ where: { userId } });
  await tx.consentRecord.create({ data: poolWithdrawal(userId, had.consentHash, channel, meta) });
  return true;
}

/**
 * Bảo trì hằng ngày: lần đồng ý đã quá hạn (số tháng người dùng đọc trong câu đồng ý) thì hồ sơ ra khỏi kho, kèm bản rút
 * đồng ý kênh "system" để bằng chứng không dừng ở "đã đồng ý". Đổi cài đặt số tháng về sau không kéo dài hạn đã hứa.
 */
export async function purgeExpiredTalentPool(now: Date): Promise<number> {
  return db.$transaction(async (tx) => {
    // Xoá và lấy lại đúng các dòng đã xoá trong một câu lệnh: người vừa gia hạn không bị ghi nhầm bản rút đồng ý
    const gone = await tx.$queryRaw<Array<{ userId: string; consentHash: string }>>`
      DELETE FROM "TalentPoolEntry"
      WHERE "id" IN (SELECT "id" FROM "TalentPoolEntry" WHERE "expiresAt" <= ${now} LIMIT 5000)
        AND "expiresAt" <= ${now}
      RETURNING "userId", "consentHash"`;
    if (gone.length === 0) return 0;
    await tx.consentRecord.createMany({ data: gone.map((e) => poolWithdrawal(e.userId, e.consentHash, "system")) });
    return gone.length;
  });
}
