import "server-only";
import type { Prisma } from "@prisma/client";
import { addDays } from "@/lib/format";

/**
 * Thời hạn lưu tin tuyển dụng (`jobs.retentionDays`). Phần thuần (không DB) để test được;
 * bước xoá thật nằm trong `dailyMaintenance()` (src/server/maintenance.ts).
 */

/** Mốc cắt: tin dừng hoạt động trước mốc này thì bị xoá. `days` ≤ 0 (hoặc không hợp lệ) = tắt, trả null. */
export function jobRetentionCutoff(now: Date, days: number): Date | null {
  if (!Number.isFinite(days) || days <= 0) return null;
  return addDays(now, -Math.floor(days));
}

/**
 * Tin bị xoá khi quá mốc `cutoff`:
 * - Đã đóng / bị từ chối: lần cập nhật cuối (= lúc đóng hoặc từ chối) trước mốc.
 * - Đang hiển thị nhưng đã hết hạn: hạn hiển thị trước mốc.
 * Tin chờ duyệt (PENDING) không nằm trong điều kiện nào nên không bao giờ bị xoá tự động.
 */
export function postingRetentionWhere(cutoff: Date): Prisma.JobPostingWhereInput {
  return {
    OR: [
      { status: { in: ["CLOSED", "REJECTED"] }, updatedAt: { lt: cutoff } },
      { status: "PUBLISHED", deadline: { lt: cutoff } },
    ],
  };
}

/**
 * Công ty không còn tin nào. Chỉ lấy công ty tạo trước hôm qua: lúc lưu tin mới, công ty được tạo trước rồi tin mới
 * tạo sau, nên công ty vừa tạo có thể tạm thời chưa có tin - xoá lúc đó sẽ làm hỏng việc lưu tin.
 */
export function emptyEmployerWhere(now: Date): Prisma.EmployerWhereInput {
  return { createdAt: { lt: addDays(now, -1) }, postings: { none: {} } };
}
