import "server-only";
import { COLLABORATOR_DOCS_OUTDATED_MESSAGE, roleLockedMessage, type AccountRole } from "@/lib/account-role";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { recordConsent } from "@/server/legal";
import { loadCollaboratorDocs } from "./docs";

/**
 * Thêm vai trò cho tài khoản (gọi lại không sinh trùng) và ghi nhớ đó là khu đang dùng.
 * **Mỗi tài khoản một vai trò:** đã có vai trò khác thì từ chối, người dùng phải liên hệ quản trị viên để được gỡ vai trò
 * cũ (`resetRoles`) rồi mới chọn lại. Kiểm tra lặp lại trong giao dịch, sau khi khoá hàng người dùng, để hai yêu cầu gửi
 * cùng lúc không cùng qua được.
 * Cộng tác viên phải xác nhận đủ 18 tuổi (`confirmAdult`) và Điều khoản / Chính sách bảo mật đã công bố phải từ bản có mục
 * 2.4 trở lên; xác nhận được lưu làm bằng chứng, gắn phiên bản Điều khoản. Hàm tự kiểm tra, không dựa vào nơi gọi.
 */
export async function addRole(userId: string, role: AccountRole, opts: { confirmAdult?: boolean } = {}): Promise<void> {
  const have = await db.userRole.findMany({ where: { userId }, select: { role: true } });
  const others = have.filter((r) => r.role !== role).map((r) => r.role);
  if (others.length) throw new ActionError(roleLockedMessage(others));
  let doc: { version: string; contentHash: string } | null = null;
  if (role === "COLLABORATOR" && !have.length) {
    if (!opts.confirmAdult) throw new ActionError("Bạn cần xác nhận đủ 18 tuổi để đăng ký cộng tác viên.");
    doc = await loadCollaboratorDocs();
    if (!doc) throw new ActionError(COLLABORATOR_DOCS_OUTDATED_MESSAGE);
  }
  const added = await db.$transaction(async (tx) => {
    // Ghi vào hàng người dùng trước: giữ khoá hàng tới hết giao dịch nên yêu cầu song song phải chờ rồi mới đếm vai trò
    await tx.user.update({ where: { id: userId }, data: { activeRole: role } });
    const now = await tx.userRole.findMany({ where: { userId, role: { not: role } }, select: { role: true } });
    if (now.length) throw new ActionError(roleLockedMessage(now.map((r) => r.role)));
    const r = await tx.userRole.createMany({ data: [{ userId, role }], skipDuplicates: true });
    if (r.count && role === "COLLABORATOR") {
      // Vai trò bị gỡ đúng lúc đang xử lý (không có bản Điều khoản đã đọc ở trên): làm lại từ đầu thay vì ghi bằng chứng rỗng
      if (!doc) throw new ActionError("Có thay đổi trên tài khoản của bạn. Bạn thử chọn lại nhé.");
      await recordConsent(userId, "AGE_18", true, doc, tx);
    }
    return r.count > 0;
  });
  if (added)
    await audit({ actorId: userId, action: "user.role.add", targetType: "user", targetId: userId, meta: { role } });
}

export async function setActiveRole(userId: string, role: AccountRole): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { activeRole: role } });
}
