"use server";

import { revalidatePath } from "next/cache";
import { ActionError, runAction } from "@/lib/action";
import { decryptOptional, encryptOptional } from "@/lib/crypto";
import {
  EMPLOYER_UNVERIFIED_MESSAGE,
  RECONSENT_MESSAGE,
  VIEW_DISABLED_MESSAGE,
  applicationViewerRole,
  canChangeStatus,
  updateStatusInputSchema,
} from "@/lib/job-application";
import { checkInterviewAt, checkInterviewPlace, parseInterviewLocal } from "@/lib/interview";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { needsReconsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { getApplicationForEmployer, setApplicationStatus } from "./employer";
import { notifyApplicantOfStatus } from "./notify";

/**
 * Doanh nghiệp (chủ tài khoản đăng tin) đổi trạng thái hồ sơ ứng tuyển và gửi ghi chú cho ứng viên.
 * Mọi hàm export ở đây là endpoint công khai: đều bắt đầu bằng assertUser, kiểm tra đúng chủ tin + doanh nghiệp đã xác
 * minh + công tắc xem hồ sơ qua `applicationViewerRole`, và validate dữ liệu (ghi chú: không số giấy tờ, không đường dẫn,
 * không thu tiền hay phân biệt đối xử).
 */

const NOT_FOUND = "Không tìm thấy hồ sơ này.";
const DAILY_STATUS_LIMIT = 1000;

/**
 * Lịch phỏng vấn sau khi kiểm tra: chỉ khi trạng thái là "Mời phỏng vấn". Giờ hẹn phải ở tương lai (trừ khi giữ nguyên giờ đã
 * đặt, để doanh nghiệp vẫn sửa được ghi chú sau giờ hẹn); địa điểm kiểm tra như ghi chú gửi ứng viên.
 */
function resolveInterview(
  value: { status: string; interviewAt: string; interviewPlace: string },
  app: { interviewAt: Date | null },
  now: Date,
): { at: Date | null; place: string } {
  if (value.status !== "INTERVIEW") return { at: null, place: "" };
  const errors: Record<string, string> = {};
  let at: Date | null = null;
  if (value.interviewAt) {
    at = parseInterviewLocal(value.interviewAt);
    if (!at) errors.interviewAt = "Giờ hẹn không hợp lệ. Bạn chọn lại ngày và giờ nhé.";
    else if (app.interviewAt?.getTime() !== at.getTime()) {
      const problem = checkInterviewAt(at, now);
      if (problem) errors.interviewAt = problem;
    }
  }
  const placeProblem = value.interviewPlace ? checkInterviewPlace(value.interviewPlace) : null;
  if (placeProblem) errors.interviewPlace = placeProblem;
  if (Object.keys(errors).length)
    throw new ActionError("Lịch phỏng vấn chưa hợp lệ. Bạn kiểm tra lại các ô được đánh dấu.", errors);
  // Địa điểm không có giờ hẹn thì vẫn lưu được (doanh nghiệp chưa chốt giờ)
  return { at, place: value.interviewPlace };
}

/** Nhận `{ id, status, note, interviewAt, interviewPlace }`. Đổi trạng thái hoặc chỉ sửa ghi chú; báo ứng viên bằng email khi trạng thái đổi. */
export async function updateApplicationStatusAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const value = updateStatusInputSchema.parse(input);
    const app = await getApplicationForEmployer(value.id);
    // Hồ sơ của tin người khác: báo "không tìm thấy" như hồ sơ không tồn tại
    if (!app || app.posting.employer.ownerId !== viewer.id) throw new ActionError(NOT_FOUND);
    if (app.posting.employer.verifiedAt === null) throw new ActionError(EMPLOYER_UNVERIFIED_MESSAGE);
    const cfg = await getSetting("jobs");
    if (!cfg.applicationViewEnabled) throw new ActionError(VIEW_DISABLED_MESSAGE);
    if (!canChangeStatus(app.status)) throw new ActionError("Ứng viên đã rút hồ sơ này nên bạn không cập nhật được.");
    const role = applicationViewerRole(
      viewer.id,
      { applicantId: app.applicantId, status: app.status },
      {
        posterId: app.posting.employer.ownerId,
        posterActive: app.posting.employer.owner.status === "ACTIVE",
        employerVerified: true,
        viewEnabled: true,
        applicantActive: app.applicant.status === "ACTIVE",
      },
    );
    if (role !== "employer") throw new ActionError(NOT_FOUND);
    if ((await needsReconsent(viewer.id)).length > 0) throw new ActionError(RECONSENT_MESSAGE);

    // Lịch phỏng vấn chỉ có ở trạng thái "Mời phỏng vấn"; đổi sang trạng thái khác thì xoá lịch
    const now = new Date();
    const schedule = resolveInterview(value, app, now);
    const sameNote = (decryptOptional(app.statusNoteEnc) ?? "") === value.note;
    const sameSchedule =
      (app.interviewAt?.getTime() ?? null) === (schedule.at?.getTime() ?? null) &&
      (decryptOptional(app.interviewPlaceEnc) ?? "") === schedule.place;
    if (app.status === value.status && sameNote && sameSchedule)
      throw new ActionError("Trạng thái, ghi chú và lịch phỏng vấn chưa thay đổi so với hiện tại.");
    const quota = await hitRateLimit(`apply-set:${viewer.id}`, "day", DAILY_STATUS_LIMIT);
    if (!quota.ok) throw new ActionError("Bạn cập nhật quá nhiều hồ sơ trong hôm nay. Bạn quay lại vào ngày mai nhé.");

    await setApplicationStatus(app.id, value.status, encryptOptional(value.note || null), {
      at: schedule.at,
      placeEnc: encryptOptional(schedule.place || null),
    });
    // Nhật ký chỉ có mã và trạng thái: không tên ứng viên, không nội dung ghi chú
    await audit({
      actorId: viewer.id,
      action: "jobapply.status",
      targetType: "jobApplication",
      targetId: app.id,
      // Không ghi địa điểm hay giờ hẹn: chỉ cho biết có đặt lịch hay không
      meta: { postingId: app.posting.id, from: app.status, to: value.status, scheduled: schedule.at !== null },
    });
    // Báo ứng viên khi đổi trạng thái, hoặc khi vừa đặt/đổi giờ hẹn phỏng vấn
    const scheduleChanged = value.status === "INTERVIEW" && schedule.at !== null && !sameSchedule;
    if (app.status !== value.status || scheduleChanged)
      await notifyApplicantOfStatus(
        {
          id: app.id,
          applicantId: app.applicantId,
          postingTitle: app.postingTitle || app.posting.title,
          companyName: app.companyName || app.posting.employer.name,
          ...(value.status === "INTERVIEW" ? { interviewAt: schedule.at } : {}),
        },
        value.status,
      );
    revalidatePath(`/app/tin-tuyen-dung/${app.posting.id}/ho-so`);
    revalidatePath("/app/ung-tuyen");
    revalidatePath("/app/doanh-nghiep/ho-so");
    revalidatePath("/app/tin-tuyen-dung");
  }, "Đã cập nhật hồ sơ.");
}
