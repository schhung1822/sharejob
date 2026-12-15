import "server-only";
import { COLLABORATOR_DOCS_OUTDATED_MESSAGE, type AccountRole } from "@/lib/account-role";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { recordConsent } from "@/server/legal";
import { loadCollaboratorDocs } from "./docs";

/**
 * Thêm vai trò cho tài khoản (gọi lại không sinh trùng) và ghi nhớ đó là khu đang dùng.
 * Cộng tác viên phải xác nhận đủ 18 tuổi (`confirmAdult`) và Điều khoản / Chính sách bảo mật đã công bố phải từ bản có mục
 * 2.4 trở lên; xác nhận được lưu làm bằng chứng, gắn phiên bản Điều khoản. Hàm tự kiểm tra, không dựa vào nơi gọi.
 */
export async function addRole(userId: string, role: AccountRole, opts: { confirmAdult?: boolean } = {}): Promise<void> {
  let doc: { version: string; contentHash: string } | null = null;
  if (role === "COLLABORATOR") {
    const has = await db.userRole.findUnique({ where: { userId_role: { userId, role } }, select: { role: true } });
    if (!has) {
      if (!opts.confirmAdult) throw new ActionError("Bạn cần xác nhận đủ 18 tuổi để đăng ký cộng tác viên.");
      doc = await loadCollaboratorDocs();
      if (!doc) throw new ActionError(COLLABORATOR_DOCS_OUTDATED_MESSAGE);
    }
  }
  const added = await db.$transaction(async (tx) => {
    const r = await tx.userRole.createMany({ data: [{ userId, role }], skipDuplicates: true });
    if (r.count && role === "COLLABORATOR") await recordConsent(userId, "AGE_18", true, doc, tx);
    await tx.user.update({ where: { id: userId }, data: { activeRole: role } });
    return r.count > 0;
  });
  if (added)
    await audit({ actorId: userId, action: "user.role.add", targetType: "user", targetId: userId, meta: { role } });
}

export async function setActiveRole(userId: string, role: AccountRole): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { activeRole: role } });
}
