import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { bootstrapEmails } from "@/server/auth/login-link";

/** Lời mời quản trị hết hạn sau 7 ngày (email có thể đổi chủ - không để lời mời treo mãi). */
export const ADMIN_INVITE_TTL_MS = 7 * 24 * 60 * 60_000;

export function inviteExpired(createdAt: Date, now = Date.now()): boolean {
  return now - createdAt.getTime() > ADMIN_INVITE_TTL_MS;
}

/**
 * Email trong ADMIN_BOOTSTRAP_EMAILS chỉ được tự cấp quyền Chủ sở hữu khi:
 *   - tài khoản này chưa từng được bootstrap (lần đăng nhập đầu), hoặc
 *   - hệ thống không còn Chủ sở hữu nào (khôi phục quyền).
 * Nhờ vậy chủ sở hữu khác gỡ quyền một email bootstrap thì quyền KHÔNG tự quay lại ở lần đăng nhập sau.
 */
async function mayBootstrap(userId: string): Promise<boolean> {
  const owners = await db.adminMember.count({ where: { role: "OWNER" } });
  if (owners === 0) return true;
  const before = await db.auditLog.findFirst({
    where: { action: "admin.bootstrap", targetType: "user", targetId: userId },
    select: { id: true },
  });
  return !before;
}

/** KHÔNG đặt trong file "use server" - các hàm này không được lộ thành server action. */
export async function ensureAdminBootstrap(userId: string, email: string) {
  const normalized = email.toLowerCase();
  const existing = await db.adminMember.findUnique({ where: { userId } });
  if (existing) return;
  if (bootstrapEmails().includes(normalized) && (await mayBootstrap(userId))) {
    await db.adminMember.create({ data: { userId, role: "OWNER", invitedBy: "bootstrap" } });
    await audit({ actorId: userId, action: "admin.bootstrap", targetType: "user", targetId: userId });
    return;
  }
  const invite = await db.adminInvite.findUnique({ where: { email: normalized } });
  if (!invite) return;
  // Tiêu thụ lời mời nguyên tử: hai lần đăng nhập đồng thời chỉ một lần nhận quyền
  const taken = await db.adminInvite.deleteMany({ where: { id: invite.id } });
  if (taken.count !== 1 || inviteExpired(invite.createdAt)) return;
  await db.adminMember.create({ data: { userId, role: invite.role, invitedBy: invite.invitedBy } });
  await audit({
    actorId: userId,
    action: "admin.invite.accepted",
    targetType: "user",
    targetId: userId,
    meta: { role: invite.role },
  });
}

/** Cập nhật thời điểm đăng nhập + bootstrap admin cho tài khoản đã tồn tại. */
export async function touchLogin(userId: string, email: string) {
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  await ensureAdminBootstrap(userId, email);
}
