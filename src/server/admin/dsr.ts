"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { addDays, formatDate } from "@/lib/format";
import { sendTransactional } from "@/server/messaging/transactional";
import { DSR_DAYS, DSR_LABELS } from "@/server/privacy/dsr";
import { EraseBlocked, scheduleErase } from "@/server/privacy/erase";

async function load(id: string) {
  const r = await db.dataSubjectRequest.findUnique({ where: { id } });
  if (!r) throw new ActionError("Không tìm thấy yêu cầu.");
  if (r.status === "COMPLETED" || r.status === "REJECTED") throw new ActionError("Yêu cầu đã đóng.");
  return r;
}

function refresh() {
  revalidatePath("/admin/yeu-cau-du-lieu");
}

export async function acknowledgeDsr(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("dsr.manage");
    const r = await load(z.string().min(1).parse(input.id));
    await db.dataSubjectRequest.update({
      where: { id: r.id },
      data: { status: "IN_PROGRESS", acknowledgedAt: r.acknowledgedAt ?? new Date(), handlerId: admin.id },
    });
    await audit({ actorId: admin.id, action: "dsr.acknowledge", targetType: "dsr", targetId: r.id });
    refresh();
  }, "Đã xác nhận đã nhận yêu cầu.");
}

export async function extendDsr(input: { id: string; days: number; reason: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("dsr.manage");
    const d = z
      .object({
        id: z.string().min(1),
        days: z.coerce.number().int().min(1),
        reason: z.string().trim().min(10, "Nêu lý do gia hạn (ít nhất 10 ký tự)").max(500),
      })
      .parse(input);
    const r = await load(d.id);
    if (r.extendedDueAt) throw new ActionError("Yêu cầu chỉ được gia hạn một lần.");
    const max = DSR_DAYS[r.type];
    if (d.days > max) throw new ActionError(`Loại yêu cầu này chỉ được gia hạn tối đa ${max} ngày.`);
    const extendedDueAt = addDays(r.dueAt, d.days);
    await db.dataSubjectRequest.update({
      where: { id: r.id },
      data: {
        status: "EXTENDED",
        extendedDueAt,
        acknowledgedAt: r.acknowledgedAt ?? new Date(),
        handlerId: admin.id,
        resolutionNote: `Gia hạn: ${d.reason}`,
      },
    });
    if (r.userId) {
      await sendTransactional(r.userId, "dsr_received", {
        requestType: DSR_LABELS[r.type],
        dueDate: formatDate(extendedDueAt),
        requestId: r.id.slice(-8).toUpperCase(),
        note: `Yêu cầu được gia hạn: ${d.reason}`,
      });
    }
    await audit({ actorId: admin.id, action: "dsr.extend", targetType: "dsr", targetId: r.id, meta: { days: d.days } });
    refresh();
  }, "Đã gia hạn và thông báo cho người dùng.");
}

export async function closeDsr(input: { id: string; outcome: "COMPLETED" | "REJECTED"; note: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("dsr.manage");
    const d = z
      .object({
        id: z.string().min(1),
        outcome: z.enum(["COMPLETED", "REJECTED"]),
        note: z.string().trim().min(5, "Ghi chú kết quả xử lý").max(1000),
      })
      .parse(input);
    const r = await load(d.id);
    await db.dataSubjectRequest.update({
      where: { id: r.id },
      data: {
        status: d.outcome,
        completedAt: new Date(),
        acknowledgedAt: r.acknowledgedAt ?? new Date(),
        handlerId: admin.id,
        resolutionNote: d.note,
      },
    });
    if (r.userId) {
      await sendTransactional(r.userId, "dsr_completed", {
        requestType: DSR_LABELS[r.type],
        result: d.outcome === "COMPLETED" ? "đã được thực hiện" : "không thể thực hiện",
        note: d.note,
        requestId: r.id.slice(-8).toUpperCase(),
      });
    }
    await audit({
      actorId: admin.id,
      action: d.outcome === "COMPLETED" ? "dsr.complete" : "dsr.reject",
      targetType: "dsr",
      targetId: r.id,
    });
    refresh();
  }, "Đã đóng yêu cầu và thông báo cho người dùng.");
}

export async function executeEraseDsr(input: { id: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.delete");
    await assertReauth(admin.id, input.code);
    const r = await load(z.string().min(1).parse(input.id));
    if (r.type !== "ERASE") throw new ActionError("Chỉ áp dụng cho yêu cầu xoá dữ liệu.");
    if (!r.userId) throw new ActionError("Tài khoản đã được xoá trước đó.");
    await db.dataSubjectRequest.update({
      where: { id: r.id },
      data: { status: "IN_PROGRESS", acknowledgedAt: r.acknowledgedAt ?? new Date(), handlerId: admin.id },
    });
    try {
      await scheduleErase(r.userId, { requestId: r.id, actorId: admin.id, reason: "dsr" });
    } catch (e) {
      if (e instanceof EraseBlocked) throw new ActionError(e.message);
      throw e;
    }
    await audit({ actorId: admin.id, action: "dsr.erase", targetType: "dsr", targetId: r.id });
    refresh();
  }, "Đã bắt đầu xoá dữ liệu. Yêu cầu tự hoàn tất khi xoá xong.");
}
