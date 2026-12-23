import "server-only";
import { COLLABORATOR_DOCS_OUTDATED_MESSAGE, roleLockedMessage, type AccountRole } from "@/lib/account-role";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { recordConsent } from "@/server/legal";
import { loadCollaboratorDocs } from "./docs";

/**
 * Thêm vai trò cho tài khoản (gọi lại không sinh trùng) và ghi nhớ đó là khu đang dùng.
 * **Tự đăng ký một vai trò:** đã có vai trò khác thì từ chối, trừ khi vai trò đang xin đã được sharejob.vn mở thêm
 * (`User.grantedRoles`, xem `role-grant.ts`); không thì người dùng phải liên hệ hỗ trợ để được mở thêm hoặc gỡ vai trò cũ
 * (`resetRoles`). Kiểm tra lặp lại trong giao dịch, sau khi khoá hàng người dùng, để hai yêu cầu gửi cùng lúc không cùng
 * qua được; vai trò vừa thêm được bỏ khỏi danh sách đã mở.
 * Cộng tác viên phải xác nhận đủ 18 tuổi (`confirmAdult`) và Điều khoản / Chính sách bảo mật đã công bố phải từ bản có mục
 * 2.4 trở lên; xác nhận được lưu làm bằng chứng, gắn phiên bản Điều khoản. Hàm tự kiểm tra, không dựa vào nơi gọi.
 */
export async function addRole(userId: string, role: AccountRole, opts: { confirmAdult?: boolean } = {}): Promise<void> {
  const have = await db.userRole.findMany({ where: { userId }, select: { role: true } });
  const others = have.filter((r) => r.role !== role).map((r) => r.role);
  if (others.length) {
    const user = await db.user.findUnique({ where: { id: userId }, select: { grantedRoles: true } });
    if (!user?.grantedRoles.includes(role)) throw new ActionError(roleLockedMessage(others));
  }
  let doc: { version: string; contentHash: string } | null = null;
  if (role === "COLLABORATOR" && !have.some((r) => r.role === role)) {
    if (!opts.confirmAdult) throw new ActionError("Bạn cần xác nhận đủ 18 tuổi để đăng ký cộng tác viên.");
    doc = await loadCollaboratorDocs();
    if (!doc) throw new ActionError(COLLABORATOR_DOCS_OUTDATED_MESSAGE);
  }
  const res = await db.$transaction(async (tx) => {
    // Ghi vào hàng người dùng trước: giữ khoá hàng tới hết giao dịch nên yêu cầu song song phải chờ rồi mới đếm vai trò
    const locked = await tx.user.update({
      where: { id: userId },
      data: { activeRole: role },
      select: { grantedRoles: true },
    });
    const now = await tx.userRole.findMany({ where: { userId, role: { not: role } }, select: { role: true } });
    // Đọc lại danh sách đã mở trong giao dịch: quản trị viên vừa thu hồi thì không thêm được nữa
    const granted = locked.grantedRoles.includes(role);
    if (now.length && !granted) throw new ActionError(roleLockedMessage(now.map((r) => r.role)));
    const r = await tx.userRole.createMany({ data: [{ userId, role }], skipDuplicates: true });
    if (granted)
      await tx.user.update({
        where: { id: userId },
        data: { grantedRoles: locked.grantedRoles.filter((x) => x !== role) },
      });
    if (r.count && role === "COLLABORATOR") {
      // Vai trò bị gỡ đúng lúc đang xử lý (không có bản Điều khoản đã đọc ở trên): làm lại từ đầu thay vì ghi bằng chứng rỗng
      if (!doc) throw new ActionError("Có thay đổi trên tài khoản của bạn. Bạn thử chọn lại nhé.");
      await recordConsent(userId, "AGE_18", true, doc, tx);
    }
    return { added: r.count > 0, granted: granted && now.length > 0 };
  });
  if (res.added)
    await audit({
      actorId: userId,
      action: "user.role.add",
      targetType: "user",
      targetId: userId,
      // `extra`: vai trò thứ hai trở đi, thêm được nhờ sharejob.vn đã mở
      meta: res.granted ? { role, extra: true } : { role },
    });
}

export async function setActiveRole(userId: string, role: AccountRole): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { activeRole: role } });
}
