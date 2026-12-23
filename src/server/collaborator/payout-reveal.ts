import "server-only";
import { ActionError } from "@/lib/action";
import { decrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { readPayee, type PayeeAccount } from "@/lib/payout";
import { requestMeta } from "@/server/audit";

/**
 * Xem tài khoản nhận tiền dạng rõ (người có quyền chi hoa hồng, đã qua mã 2FA ở nơi gọi). Nhật ký được ghi TRƯỚC khi
 * giải mã và KHÔNG nuốt lỗi: ghi không được thì không trả tài khoản, để không có lần xem nào không để lại dấu vết.
 * Nhật ký chỉ có người xem, hành động và mã bản ghi - không có ngân hàng, số tài khoản hay tên chủ tài khoản.
 */
export async function revealPayees(input: {
  actorId: string;
  action: "collaborator.payee.view" | "withdrawal.export";
  /** Mỗi dòng: mã người dùng (ghi nhật ký, được ẩn danh khi tài khoản bị xoá) và bản mã hoá */
  rows: { userId: string; accountEnc: string }[];
}): Promise<Map<string, PayeeAccount>> {
  const { ip } = await requestMeta();
  try {
    await db.auditLog.createMany({
      data: input.rows.map((r) => ({
        actorId: input.actorId,
        action: input.action,
        targetType: "user",
        targetId: r.userId,
        ip,
      })),
    });
  } catch {
    throw new ActionError("Chưa ghi được nhật ký xem nên chưa hiển thị tài khoản. Bạn thử lại sau ít phút nhé.");
  }
  const out = new Map<string, PayeeAccount>();
  for (const r of input.rows) {
    try {
      const account = readPayee(decrypt(r.accountEnc));
      if (account) out.set(r.userId, account);
    } catch {
      // Bản ghi hỏng: bỏ qua, nơi gọi báo "chưa có tài khoản nhận tiền"
    }
  }
  return out;
}
