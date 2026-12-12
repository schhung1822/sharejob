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
import { employerIdentityHash } from "./identity";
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

const employerTarget = z.object({
  employerId: z.string().min(1).max(40),
  taxCode: z.string().min(1).max(20),
  legalName: z.string().min(1).max(160),
});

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
    // Tin chỉ nhận hồ sơ qua sharejob.vn (không email, không đường dẫn) mà doanh nghiệp chưa xác minh thì không ai nộp được
    // hồ sơ: phải xác minh doanh nghiệp trước khi duyệt
    const before = await db.jobPosting.findUnique({
      where: { id },
      select: {
        acceptApplications: true,
        applyEmailEnc: true,
        applyUrl: true,
        employer: { select: { verifiedAt: true } },
      },
    });
    if (before?.acceptApplications && !before.applyEmailEnc && !before.applyUrl && !before.employer.verifiedAt)
      throw new ActionError(
        "Tin này chỉ nhận hồ sơ qua sharejob.vn nên cần xác minh doanh nghiệp trước khi duyệt. Bạn đối chiếu mã số thuế rồi bấm Xác minh doanh nghiệp.",
      );
    const { postingDays } = await getSetting("jobs");
    const now = new Date();
    const res = await db.jobPosting.updateMany({
      where: { id, status: "PENDING", updatedAt: new Date(version) },
      data: {
        status: "PUBLISHED",
        publishedAt: now,
        deadline: addDays(now, postingDays),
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

/**
 * Xác minh doanh nghiệp: quản trị viên đã đối chiếu mã số thuế và tên pháp lý với đăng ký kinh doanh. Chỉ doanh nghiệp đã
 * xác minh mới nhận và xem được hồ sơ ứng viên. `taxCode` và `legalName` là đúng giá trị người duyệt đã nhìn thấy: người đăng
 * vừa đổi thì thao tác không áp dụng (tránh xác minh nhầm thông tin chưa đối chiếu).
 */
export async function verifyEmployerAction(input: { employerId: string; taxCode: string; legalName: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const { employerId, taxCode, legalName } = employerTarget.parse(input);
    const res = await db.employer.updateMany({
      where: { id: employerId, taxCode, legalName },
      data: { verifiedAt: new Date(), verifiedById: admin.id },
    });
    if (!res.count) throw new ActionError(STALE);
    // Ghi lại ĐÃ XÁC MINH GÌ bằng mã băm của đúng cặp MST + tên pháp lý người duyệt đã đối chiếu: đủ để chứng minh sau này
    // (băm lại giá trị đang lưu rồi so), mà nhật ký kiểm toán - được giữ sau khi xoá tài khoản - không mang mã số thuế
    // hay tên (hộ kinh doanh và cá nhân có MST cũng là dữ liệu cá nhân).
    await audit({
      actorId: admin.id,
      action: "employer.verify",
      targetType: "employer",
      targetId: employerId,
      meta: { identityHash: employerIdentityHash(taxCode, legalName) },
    });
    refresh();
  }, "Đã xác minh doanh nghiệp. Tin nhận hồ sơ qua sharejob.vn từ bây giờ.");
}

/** Huỷ xác minh (công tắc khẩn cấp theo từng doanh nghiệp): doanh nghiệp không còn mở được hồ sơ, tin không nhận hồ sơ mới. */
export async function unverifyEmployerAction(input: { employerId: string; reason: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    const { employerId, reason } = z
      .object({ employerId: z.string().min(1).max(40), reason: reasonSchema })
      .parse(input);
    const res = await db.employer.updateMany({
      where: { id: employerId, verifiedAt: { not: null } },
      data: { verifiedAt: null, verifiedById: null },
    });
    if (!res.count) throw new ActionError(STALE);
    // Lý do chỉ ghi vào nhật ký kiểm toán (người duyệt đọc lại), không gửi cho ai
    await audit({
      actorId: admin.id,
      action: "employer.unverify",
      targetType: "employer",
      targetId: employerId,
      meta: { reason },
    });
    refresh();
  }, "Đã huỷ xác minh. Doanh nghiệp không còn xem được hồ sơ ứng viên.");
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
