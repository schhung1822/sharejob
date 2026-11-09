"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { clearJobInterest } from "@/server/candidates/interest";

/**
 * Server actions nhu cầu tìm việc (từ Kết nối AI) ở Admin › Ứng viên. Mỗi hàm export là endpoint công khai:
 * tự kiểm tra quyền, validate Zod, ghi audit.
 */

export type InterestFilterOptions = {
  roles: Array<{ value: string; label: string; hint?: string }>;
  provinces: Array<{ value: string; label: string }>;
};

/** Danh mục cho bộ lọc "vị trí / khu vực quan tâm" (trình dựng phân khúc tự tải khi trang chưa truyền sẵn). */
export async function loadInterestFilterOptions() {
  return runAction(async (): Promise<InterestFilterOptions> => {
    await assertAdmin("candidates.view");
    const [roles, provinces] = await Promise.all([
      db.jobRole.findMany({
        where: { status: "PUBLISHED" },
        orderBy: [{ name: "asc" }],
        select: { id: true, name: true, field: { select: { name: true } } },
        take: 2000,
      }),
      db.province.findMany({
        where: { isActive: true },
        orderBy: [{ order: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      }),
    ]);
    return {
      roles: roles.map((r) => ({ value: r.id, label: r.name, hint: r.field?.name })),
      provinces: provinces.map((p) => ({ value: p.id, label: p.name })),
    };
  });
}

/** Xoá nhu cầu tìm việc đã ghi nhận của 1 ứng viên (không đụng hồ sơ CV). Quyền candidates.edit. */
export async function clearCandidateInterests(input: { userId: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    const { userId } = z.object({ userId: z.string().min(1).max(40) }).parse(input);
    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
    if (!user || user.status === "DELETED") throw new ActionError("Không tìm thấy ứng viên.");
    const removed = await clearJobInterest(user.id);
    await audit({
      actorId: admin.id,
      action: "candidate.interest.clear",
      targetType: "user",
      targetId: user.id,
      meta: { removed },
    });
    revalidatePath(`/admin/ung-vien/${user.id}`);
    revalidatePath("/admin/ung-vien");
  }, "Đã xoá nhu cầu tìm việc đã ghi nhận.");
}
