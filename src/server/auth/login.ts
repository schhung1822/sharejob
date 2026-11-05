import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";

/** KHÔNG đặt trong file "use server" - các hàm này không được lộ thành server action. */
export async function ensureAdminBootstrap(userId: string, email: string) {
  const bootstrap = (process.env.ADMIN_BOOTSTRAP_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const invite = await db.adminInvite.findUnique({ where: { email: email.toLowerCase() } });
  const existing = await db.adminMember.findUnique({ where: { userId } });
  if (existing) return;
  if (bootstrap.includes(email.toLowerCase())) {
    await db.adminMember.create({ data: { userId, role: "OWNER", invitedBy: "bootstrap" } });
    await audit({ actorId: userId, action: "admin.bootstrap", targetType: "user", targetId: userId });
  } else if (invite) {
    await db.adminMember.create({ data: { userId, role: invite.role, invitedBy: invite.invitedBy } });
    await db.adminInvite.delete({ where: { id: invite.id } });
    await audit({
      actorId: userId,
      action: "admin.invite.accepted",
      targetType: "user",
      targetId: userId,
      meta: { role: invite.role },
    });
  }
}

/** Cập nhật thời điểm đăng nhập + bootstrap admin cho tài khoản đã tồn tại. */
export async function touchLogin(userId: string, email: string) {
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  await ensureAdminBootstrap(userId, email);
}
