import "server-only";
import type { DsrStatus, DsrType } from "@prisma/client";
import { db } from "@/lib/db";
import { subjectRef } from "@/lib/crypto";
import { addBusinessDays, addDays, formatDate } from "@/lib/format";
import { sendTransactional } from "@/server/messaging/transactional";

/**
 * Yêu cầu của chủ thể dữ liệu theo NĐ 356/2025:
 * - Phản hồi (xác nhận đã nhận): 2 ngày làm việc.
 * - Thực hiện: xem/sửa/cung cấp 10 ngày · rút đồng ý/hạn chế/phản đối 15 ngày · xoá 20 ngày.
 * - Gia hạn 1 lần, tối đa bằng thời hạn gốc của từng loại.
 */
export const DSR_DAYS: Record<DsrType, number> = {
  ACCESS: 10,
  EXPORT: 10,
  RECTIFY: 10,
  WITHDRAW: 15,
  RESTRICT: 15,
  OBJECT: 15,
  ERASE: 20,
};

export const DSR_LABELS: Record<DsrType, string> = {
  ACCESS: "Xem dữ liệu",
  EXPORT: "Cung cấp bản sao",
  RECTIFY: "Chỉnh sửa dữ liệu",
  WITHDRAW: "Rút lại đồng ý",
  RESTRICT: "Hạn chế xử lý",
  OBJECT: "Phản đối xử lý",
  ERASE: "Xoá dữ liệu",
};

export const DSR_STATUS_LABELS: Record<DsrStatus, string> = {
  RECEIVED: "Mới nhận",
  ACKNOWLEDGED: "Đã phản hồi",
  IN_PROGRESS: "Đang xử lý",
  EXTENDED: "Đã gia hạn",
  COMPLETED: "Hoàn tất",
  REJECTED: "Từ chối",
};

export const OPEN_DSR: DsrStatus[] = ["RECEIVED", "ACKNOWLEDGED", "IN_PROGRESS", "EXTENDED"];

export function dsrDeadlines(type: DsrType, from = new Date()) {
  return { acknowledgeDue: addBusinessDays(from, 2), dueAt: addDays(from, DSR_DAYS[type]) };
}

export function effectiveDue(r: { dueAt: Date; extendedDueAt: Date | null }) {
  return r.extendedDueAt ?? r.dueAt;
}

export async function createDsr(
  userId: string,
  type: DsrType,
  details?: string | null,
  opts: { status?: DsrStatus; notify?: boolean; completed?: boolean } = {},
) {
  const now = new Date();
  const d = dsrDeadlines(type, now);
  const req = await db.dataSubjectRequest.create({
    data: {
      userId,
      subjectRef: subjectRef(userId),
      type,
      details: details?.slice(0, 2000) ?? null,
      status: opts.completed ? "COMPLETED" : (opts.status ?? "RECEIVED"),
      acknowledgeDue: d.acknowledgeDue,
      dueAt: d.dueAt,
      acknowledgedAt: opts.completed || opts.status === "ACKNOWLEDGED" || opts.status === "IN_PROGRESS" ? now : null,
      completedAt: opts.completed ? now : null,
      resolutionNote: opts.completed ? "Người dùng tự thực hiện trong ứng dụng" : null,
    },
  });
  if (opts.notify !== false && !opts.completed) {
    await sendTransactional(userId, "dsr_received", {
      requestType: DSR_LABELS[type],
      dueDate: formatDate(d.dueAt),
      requestId: req.id.slice(-8).toUpperCase(),
    });
  }
  return req;
}
