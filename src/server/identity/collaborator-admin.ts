"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { decrypt, subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { revealIdNumber } from "./reveal";

/**
 * Quản trị danh tính cộng tác viên: chỉ Chủ sở hữu (quyền `identity.view`). Xem số cần mã 2FA và nhật ký được ghi trước
 * khi trả số; đánh dấu đã đối chiếu và xoá cũng ghi nhật ký. Nhật ký không chứa họ tên, số hay mã băm.
 */

const idSchema = z.string().min(1).max(40);
const withCode = z.object({
  userId: idSchema,
  code: z.string().regex(/^\d{6}$/, "Nhập mã 6 số từ ứng dụng xác thực."),
});

function refresh(userId: string) {
  revalidatePath(`/admin/nguoi-dung/${userId}`);
  revalidatePath("/app/cong-tac-vien/danh-tinh");
}

/** Xem họ tên và số CCCD để đối chiếu. */
export async function revealCollaboratorIdAction(input: { userId: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("identity.view");
    const v = withCode.parse(input);
    await assertReauth(admin.id, v.code);
    const row = await db.collaboratorIdentity.findUnique({
      where: { userId: v.userId },
      select: { fullNameEnc: true, idNumberEnc: true, user: { select: { status: true } } },
    });
    if (!row || row.user.status !== "ACTIVE") throw new ActionError("Người này chưa nhập (hoặc đã xoá) danh tính.");
    const number = await revealIdNumber({
      actorId: admin.id,
      action: "collaborator.id.view",
      targetType: "user",
      targetId: v.userId,
      enc: row.idNumberEnc,
    });
    return { number, fullName: decrypt(row.fullNameEnc) };
  });
}

/** Đánh dấu đã đối chiếu số và họ tên với giấy tờ (không lưu thêm gì ngoài thời điểm và người đối chiếu). */
export async function markCollaboratorIdentityCheckedAction(input: { userId: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("identity.view");
    const userId = idSchema.parse(input.userId);
    const res = await db.collaboratorIdentity.updateMany({
      where: { userId, status: "SUBMITTED", user: { status: "ACTIVE" } },
      data: { status: "VERIFIED", checkedAt: new Date(), checkedById: admin.id },
    });
    if (!res.count) throw new ActionError("Không có danh tính nào chờ đối chiếu.");
    await audit({ actorId: admin.id, action: "collaborator.id.check", targetType: "user", targetId: userId });
    refresh(userId);
  }, "Đã đánh dấu đã đối chiếu.");
}

/** Xoá danh tính (vd người dùng yêu cầu, hoặc dữ liệu sai). Ghi bản rút đồng ý. */
export async function deleteCollaboratorIdentityByAdminAction(input: { userId: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("identity.view");
    const v = withCode.parse(input);
    await assertReauth(admin.id, v.code);
    await db.$transaction(async (tx) => {
      const res = await tx.collaboratorIdentity.deleteMany({ where: { userId: v.userId } });
      if (!res.count) throw new ActionError("Người này chưa có danh tính nào được lưu.");
      await tx.consentRecord.create({
        data: {
          userId: v.userId,
          subjectRef: subjectRef(v.userId),
          type: "COLLABORATOR_ID",
          granted: false,
          refId: "collaborator",
          channel: "admin",
        },
      });
    });
    await audit({ actorId: admin.id, action: "collaborator.id.delete", targetType: "user", targetId: v.userId });
    refresh(v.userId);
  }, "Đã xoá danh tính của cộng tác viên.");
}
