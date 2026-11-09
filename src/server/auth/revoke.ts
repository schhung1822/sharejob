import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { invalidateKeyCache } from "@/server/mcp/keys";

/**
 * Thu hồi mọi phiên đăng nhập hiện có của người dùng (JWT không thu hồi được trực tiếp):
 * tăng User.sessionVersion → getAuthState() coi các phiên cũ là chưa đăng nhập ở request kế tiếp.
 * Gọi sau: đổi/đặt mật khẩu, tắt 2FA, đổi/gỡ quyền quản trị, khoá tài khoản.
 */
export async function revokeSessions(userId: string, tx: Prisma.TransactionClient = db): Promise<void> {
  await tx.user.updateMany({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
}

/** Thu hồi phiên + làm mới cache khoá MCP (trạng thái người dùng đổi). */
export async function revokeAccess(userId: string): Promise<void> {
  await revokeSessions(userId);
  await invalidateKeyCache({ userId }).catch(() => undefined);
}
