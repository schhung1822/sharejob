"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { clearJobInterest } from "@/server/candidates/interest";

/**
 * Server actions nhu cầu tìm việc (từ Kết nối AI) ở Admin › Người dùng. Mỗi hàm export là endpoint công khai:
 * tự kiểm tra quyền, validate Zod, ghi audit.
 */

/**
 * Xoá nhu cầu tìm việc đã ghi nhận của 1 ứng viên (không đụng hồ sơ CV). Quyền candidates.edit + mcp.view
 * (dữ liệu hành vi). `optOut` = đồng thời ngừng ghi nhận (khi xử lý yêu cầu phản đối xử lý của ứng viên).
 */
export async function clearCandidateInterests(input: { userId: string; optOut?: boolean }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    if (!can(admin.admin.role, "mcp.view")) throw new ActionError("Bạn không có quyền thực hiện thao tác này.");
    const { userId, optOut } = z
      .object({ userId: z.string().min(1).max(40), optOut: z.boolean().default(false) })
      .parse(input);
    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
    if (!user || user.status === "DELETED") throw new ActionError("Không tìm thấy ứng viên.");
    const removed = await clearJobInterest(user.id, { optOut });
    await audit({
      actorId: admin.id,
      action: "candidate.interest.clear",
      targetType: "user",
      targetId: user.id,
      meta: { removed, optOut },
    });
    revalidatePath(`/admin/nguoi-dung/${user.id}`);
    revalidatePath("/admin/nguoi-dung");
  }, "Đã xoá nhu cầu tìm việc đã ghi nhận.");
}
