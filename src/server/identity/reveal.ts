import "server-only";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { requestMeta } from "@/server/audit";

/**
 * Xem số CCCD dạng rõ (chỉ chủ sở hữu, đã qua mã 2FA ở nơi gọi). Nhật ký xem được ghi TRƯỚC khi trả số và KHÔNG nuốt
 * lỗi (khác `audit()` thường dùng): ghi không được thì không hiển thị số, để không có lần xem nào không để lại dấu vết.
 * Nhật ký chỉ có người xem, loại và mã bản ghi - không có số, họ tên hay mã băm.
 */
export async function revealIdNumber(input: {
  actorId: string;
  action: "employer.id.view" | "collaborator.id.view";
  /** "user" để khi tài khoản bị xoá, `eraseUserJob` đổi mã người dùng trong nhật ký thành mã ẩn danh */
  targetType: "employer" | "user";
  targetId: string;
  enc: string;
}): Promise<string> {
  const { ip } = await requestMeta();
  try {
    await db.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        ip,
      },
    });
  } catch {
    throw new ActionError("Chưa ghi được nhật ký xem nên chưa hiển thị số. Bạn thử lại sau ít phút nhé.");
  }
  return decrypt(input.enc);
}
