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
 * - Chờ duyệt (PENDING) mà lần cập nhật cuối (= lúc gửi hoặc sửa tin) trước mốc: tin bị bỏ quên không giữ mãi. Lý do chính:
 *   tin đang hiển thị mà người đăng sửa sẽ về "Chờ duyệt"; nếu không dọn thì hồ sơ ứng tuyển của tin đó (xoá theo tin qua
 *   khoá ngoại) sẽ bị giữ vô hạn, trái với thời hạn lưu đã nêu cho ứng viên.
 * Hồ sơ ứng tuyển và bản PDF xoá theo tin (ON DELETE CASCADE) nên không cần bước xoá riêng.
 */
export function postingRetentionWhere(cutoff: Date): Prisma.JobPostingWhereInput {
  return {
    OR: [
      { status: { in: ["CLOSED", "REJECTED", "PENDING"] }, updatedAt: { lt: cutoff } },
      { status: "PUBLISHED", deadline: { lt: cutoff } },
    ],
  };
}

/**
 * Công ty không còn tin nào. Chỉ lấy công ty tạo trước hôm qua: lúc lưu tin mới, công ty được tạo trước rồi tin mới
 * tạo sau, nên công ty vừa tạo có thể tạm thời chưa có tin - xoá lúc đó sẽ làm hỏng việc lưu tin.
 * Công ty có hồ sơ xác minh do người đăng chủ động lưu (`profileSavedAt`) chỉ bị xoá khi lần LƯU cuối của người đăng
 * đã quá mốc `cutoff` (cùng thời hạn lưu tin): hồ sơ xác minh không giữ mãi khi doanh nghiệp không còn dùng. Không dựa
 * vào `updatedAt` vì quản trị viên xử lý hồ sơ cũng làm nó đổi, kéo dài thời hạn lưu ngoài ý người đăng.
 */
export function emptyEmployerWhere(now: Date, cutoff: Date): Prisma.EmployerWhereInput {
  return {
    createdAt: { lt: addDays(now, -1) },
    postings: { none: {} },
    OR: [{ profileSavedAt: null }, { profileSavedAt: { lt: cutoff } }],
    // Còn trang giới thiệu thì giữ công ty; trang không hiển thị quá hạn đã bị xoá trước đó (purgeHiddenCompanyPages)
    profile: null,
  };
}
