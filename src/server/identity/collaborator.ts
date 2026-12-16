import "server-only";
import { decrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { maskIdNumber } from "@/lib/identity-id";

/**
 * Danh tính cộng tác viên (họ tên trên CCCD + số CCCD), đợt 5. Chỉ chính chủ xem lại được bản che của mình; số đầy đủ chỉ
 * chủ sở hữu hệ thống xem được (xem `collaborator-admin.ts`, cần 2FA và có nhật ký). Không có đường nào đưa dữ liệu này tới
 * AI, MCP, nhà tuyển dụng, chiến dịch (`tests/unit/identity-isolation.test.ts` canh).
 */

export type OwnCollaboratorIdentity = {
  /** Họ tên người dùng đã nhập (của chính họ) */
  fullName: string;
  /** Số CCCD che, chỉ còn 3 số cuối */
  maskedId: string;
  status: "SUBMITTED" | "VERIFIED";
  submittedAt: Date;
  checkedAt: Date | null;
};

export async function getOwnCollaboratorIdentity(userId: string): Promise<OwnCollaboratorIdentity | null> {
  const row = await db.collaboratorIdentity.findUnique({ where: { userId } });
  if (!row) return null;
  try {
    return {
      fullName: decrypt(row.fullNameEnc),
      maskedId: maskIdNumber(decrypt(row.idNumberEnc)),
      status: row.status,
      submittedAt: row.submittedAt,
      checkedAt: row.checkedAt,
    };
  } catch {
    // Dữ liệu hỏng thì coi như chưa có thay vì làm hỏng cả trang; người dùng nhập lại được
    return null;
  }
}
