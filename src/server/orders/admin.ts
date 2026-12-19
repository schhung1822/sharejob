"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { ORDER_STATUSES } from "@/lib/service-order";
import { audit, requestMeta } from "@/server/audit";
import { assertAdmin } from "@/server/auth/session";

const id = z.string().min(1).max(40);

export async function setServiceOrderStatusAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const value = z.object({ id, status: z.enum(ORDER_STATUSES) }).parse(input);
    const res = await db.serviceOrder.updateMany({
      where: { id: value.id },
      data: { status: value.status, handledAt: new Date(), handledById: admin.id },
    });
    if (!res.count) throw new ActionError("Không tìm thấy đơn này.");
    await audit({
      actorId: admin.id,
      action: "serviceOrder.status",
      targetType: "serviceOrder",
      targetId: value.id,
      meta: { status: value.status },
    });
    revalidatePath("/admin/dat-don");
    return null;
  }, "Đã cập nhật đơn.");
}

/** Người liên hệ yêu cầu xoá, hoặc đơn rác: xoá hẳn đơn, giữ bản ghi rút đồng ý làm bằng chứng. */
export async function deleteServiceOrderAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const orderId = id.parse(input);
    const meta = await requestMeta();
    await db.$transaction(async (tx) => {
      const res = await tx.serviceOrder.deleteMany({ where: { id: orderId } });
      if (!res.count) throw new ActionError("Không tìm thấy đơn này.");
      await tx.consentRecord.create({
        data: {
          userId: null,
          subjectRef: `order:${orderId}`,
          type: "SERVICE_ORDER",
          granted: false,
          refId: orderId,
          channel: "admin",
          userAgent: meta.userAgent,
        },
      });
    });
    await audit({ actorId: admin.id, action: "serviceOrder.delete", targetType: "serviceOrder", targetId: orderId });
    revalidatePath("/admin/dat-don");
    return null;
  }, "Đã xoá đơn.");
}
