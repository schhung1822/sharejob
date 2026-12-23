import "server-only";
import { ROLE_INFO, grantableRoles, type AccountRole, type RoleResetMethod } from "@/lib/account-role";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";

/**
 * Quản trị viên **mở thêm một vai trò** cho tài khoản đã có vai trò (người dùng tự đăng ký chỉ được một vai trò, muốn thêm
 * thì liên hệ sharejob.vn). Ở đây chỉ ghi "được phép thêm" vào `User.grantedRoles`; chính người dùng xác nhận ở
 * `/chon-vai-tro` thì vai trò mới được thêm (`addRole`). Nhờ vậy quản trị viên không chọn thay, và điều kiện của vai trò
 * mới (cộng tác viên tự xác nhận đủ 18 tuổi, văn bản đã công bố, xác minh số điện thoại, khảo sát) vẫn do người dùng làm.
 * Vai trò cũ và dữ liệu của nó giữ nguyên - khác với `resetRoles` (gỡ vai trò cũ để chọn lại).
 */
export async function grantRole(input: {
  userId: string;
  actorId: string;
  role: AccountRole;
  method: RoleResetMethod;
}): Promise<void> {
  const { userId, actorId, role, method } = input;
  await db.$transaction(async (tx) => {
    // Khoá hàng người dùng: yêu cầu chọn / gỡ vai trò chạy song song phải chờ
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { status: true, grantedRoles: true, roles: { select: { role: true } } },
    });
    if (!user || user.status !== "ACTIVE") throw new ActionError("Tài khoản này đang bị khoá hoặc đã xoá.");
    const roles = user.roles.map((r) => r.role);
    if (!roles.length)
      throw new ActionError("Tài khoản này chưa chọn vai trò nào. Người dùng tự chọn vai trò đầu tiên khi đăng nhập.");
    if (roles.includes(role))
      throw new ActionError(`Tài khoản này đã có vai trò ${ROLE_INFO[role].label.toLowerCase()}.`);
    if (!grantableRoles(roles, user.grantedRoles).includes(role))
      throw new ActionError("Vai trò này đã được mở, đang chờ người dùng xác nhận.");
    await tx.user.update({ where: { id: userId }, data: { grantedRoles: [...user.grantedRoles, role] } });
  });
  // Nhật ký chỉ ghi vai trò được mở và cách xác nhận, không có lời nhắn hay thông tin liên hệ
  await audit({ actorId, action: "user.role.grant", targetType: "user", targetId: userId, meta: { role, method } });
}

/** Thu hồi một vai trò đã mở mà người dùng chưa xác nhận. Vai trò đã thêm rồi thì không đụng tới (dùng `resetRoles`). */
export async function revokeRoleGrant(input: { userId: string; actorId: string; role: AccountRole }): Promise<void> {
  const { userId, actorId, role } = input;
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { grantedRoles: true } });
    if (!user?.grantedRoles.includes(role))
      throw new ActionError("Vai trò này không còn chờ xác nhận. Bạn tải lại trang nhé.");
    await tx.user.update({
      where: { id: userId },
      data: { grantedRoles: user.grantedRoles.filter((r) => r !== role) },
    });
  });
  await audit({ actorId, action: "user.role.grant.revoke", targetType: "user", targetId: userId, meta: { role } });
}
