"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { addDays } from "@/lib/format";
import { parseCoordinates } from "@/lib/job-posting";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getSetting, setSetting } from "@/server/settings";
import { notifyPoster } from "./notify";

/** Duyệt tin tuyển dụng (quyền jobs.moderate). */

/**
 * `version` = thời điểm cập nhật của tin mà người duyệt đang nhìn: nếu chủ tin vừa sửa thì thao tác không áp dụng,
 * tránh duyệt nhầm nội dung chưa đọc.
 */
const target = z.object({ id: z.string().min(1).max(40), version: z.iso.datetime() });
const reasonSchema = z
  .string()
  .trim()
  .min(5, "Ghi lý do để người đăng biết cần sửa gì.")
  .max(300, "Tối đa 300 ký tự.")
  .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE);

const STALE = "Tin này vừa được thay đổi. Bạn tải lại trang để xem bản mới nhất.";

function refresh() {
  revalidatePath("/admin/tin-tuyen-dung");
  revalidatePath("/viec-lam");
}

export async function approveJobPostingAction(input: { id: string; version: string; coordinates?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const { id, version, coordinates } = target.extend({ coordinates: z.string().max(60).default("") }).parse(input);
    const point = parseCoordinates(coordinates);
    if (point === undefined)
      throw new ActionError("Toạ độ chưa đúng.", {
        coordinates: "Nhập vĩ độ, kinh độ trong Việt Nam, ví dụ 21.0285, 105.8542.",
      });
    const { postingDays, requireVerifiedEmployer } = await getSetting("jobs");
    const before = await db.jobPosting.findUnique({
      where: { id },
      select: { acceptApplications: true, employer: { select: { verifiedAt: true } } },
    });
    // Tin chỉ hiển thị sau khi doanh nghiệp được xác minh (Admin › Cài đặt › Tin tuyển dụng; mặc định bật)
    if (requireVerifiedEmployer && before && !before.employer.verifiedAt)
      throw new ActionError(
        "Doanh nghiệp này chưa được xác minh nên chưa duyệt được tin. Bạn xử lý hồ sơ ở Admin › Xác minh doanh nghiệp rồi duyệt lại.",
      );
    // sharejob.vn là cách ứng tuyển duy nhất: tin gửi từ trước 16/12/2026 (chưa bật nhận hồ sơ) không có đường nào để nộp hồ sơ
    if (before && !before.acceptApplications)
      throw new ActionError(
        "Tin này chưa nhận hồ sơ qua sharejob.vn (gửi trước khi sharejob.vn thành cách ứng tuyển duy nhất). Bạn từ chối kèm lý do để doanh nghiệp cập nhật rồi gửi lại.",
      );
    // Chưa xác minh doanh nghiệp thì không ai nộp được hồ sơ: phải xác minh trước khi duyệt (kể cả khi công tắc trên đang tắt)
    if (before && !before.employer.verifiedAt)
      throw new ActionError(
        "Tin nhận hồ sơ qua sharejob.vn nên cần xác minh doanh nghiệp trước khi duyệt. Bạn xử lý hồ sơ ở Admin › Xác minh doanh nghiệp.",
      );
    const now = new Date();
    const res = await db.jobPosting.updateMany({
      where: { id, status: "PENDING", updatedAt: new Date(version) },
      data: {
        status: "PUBLISHED",
        publishedAt: now,
        deadline: addDays(now, postingDays),
        // Hạn mới: cho phép nhắc "sắp hết hạn" lại từ đầu
        expiryNoticeAt: null,
        reviewedById: admin.id,
        reviewedAt: now,
        rejectReason: null,
        ...(point ? { lat: point.lat, lng: point.lng } : {}),
      },
    });
    if (!res.count) throw new ActionError(STALE);
    await audit({ actorId: admin.id, action: "jobposting.approve", targetType: "jobPosting", targetId: id });
    // Báo người đăng (email giao dịch). Lỗi gửi không làm hỏng việc duyệt.
    await notifyPoster(id, { kind: "approved" });
    // Đã có tin thật thì tắt hẳn tin minh hoạ, kẻo tin thật hết hạn là tin tự sinh (mang tên thương hiệu thật) hiện lại
    const jobs = await getSetting("jobs");
    if (jobs.sampleWhenEmpty) {
      await setSetting("jobs", { ...jobs, sampleWhenEmpty: false }, admin.id);
      await audit({ actorId: admin.id, action: "settings.update", targetType: "setting", targetId: "jobs" });
    }
    refresh();
  }, "Đã duyệt. Tin đang hiển thị trên trang việc làm.");
}

/** Từ chối tin đang chờ, hoặc gỡ tin đang hiển thị. Người đăng thấy lý do và sửa rồi gửi lại được. */
export async function rejectJobPostingAction(input: { id: string; version: string; reason: string }) {
  let takenDown = false;
  const result = await runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const { id, version, reason } = target.extend({ reason: reasonSchema }).parse(input);
    const before = await db.jobPosting.findUnique({ where: { id }, select: { status: true } });
    const res = await db.jobPosting.updateMany({
      where: { id, status: { in: ["PENDING", "PUBLISHED"] }, updatedAt: new Date(version) },
      data: { status: "REJECTED", rejectReason: reason, reviewedById: admin.id, reviewedAt: new Date() },
    });
    if (!res.count) throw new ActionError(STALE);
    await audit({ actorId: admin.id, action: "jobposting.reject", targetType: "jobPosting", targetId: id });
    takenDown = before?.status === "PUBLISHED";
    // Báo người đăng kèm lý do để họ sửa. Lỗi gửi không làm hỏng việc từ chối / gỡ tin.
    await notifyPoster(id, { kind: "rejected", reason, takenDown });
    refresh();
  });
  if (result.ok) result.message = takenDown ? "Đã gỡ tin." : "Đã từ chối tin.";
  return result;
}
