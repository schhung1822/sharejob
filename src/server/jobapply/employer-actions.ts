"use server";

import { revalidatePath } from "next/cache";
import { ActionError, runAction } from "@/lib/action";
import { decryptOptional, encrypt, encryptOptional } from "@/lib/crypto";
import {
  EMPLOYER_UNVERIFIED_MESSAGE,
  RECONSENT_MESSAGE,
  VIEW_DISABLED_MESSAGE,
  applicationViewerRole,
  canChangeStatus,
  updateStatusInputSchema,
} from "@/lib/job-application";
import { OFFER_STATUSES, parseOfferInput, parseOfferStored, sameOffer, serializeOffer, type Offer } from "@/lib/hiring";
import { checkInterviewAt, checkInterviewPlace, parseInterviewLocal } from "@/lib/interview";
import { can } from "@/server/auth/rbac";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { needsReconsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { trackReferral } from "@/server/collaborator/referral";
import { getApplicationForEmployer, setApplicationStatus } from "./employer";
import { loadHiringGate, type HiringGate } from "./hiring";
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
  value: { status: string; interviewAt: string; interviewPlace: string; interviewRound: number | null },
  app: { interviewAt: Date | null },
  now: Date,
): { at: Date | null; place: string; round: number | null } {
  if (value.status !== "INTERVIEW") return { at: null, place: "", round: null };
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
  return { at, place: value.interviewPlace, round: value.interviewRound };
}

/**
 * Lý do từ chối: bắt buộc chọn từ danh mục khi chuyển hồ sơ sang "Chưa phù hợp" (khi văn bản pháp lý đã công bố đủ mới);
 * sang trạng thái khác thì xoá. Lý do đã lưu vẫn giữ được dù Admin đã bỏ nó khỏi danh mục.
 */
function resolveRejectReason(
  value: { status: string; rejectReason: string },
  app: { status: string; rejectReasonEnc?: string | null },
  gate: HiringGate,
): string | null {
  if (value.status !== "REJECTED") return null;
  const stored = decryptOptional(app.rejectReasonEnc);
  if (!gate.docsReady) return stored;
  const reason = value.rejectReason || stored;
  if (reason && reason !== stored && !gate.rejectReasons.includes(reason))
    throw new ActionError("Lý do này không còn trong danh mục. Bạn tải lại trang rồi chọn lại nhé.", {
      rejectReason: "Chọn lại lý do.",
    });
  if (!reason && app.status !== "REJECTED" && gate.rejectReasons.length)
    throw new ActionError("Bạn chọn lý do chưa phù hợp để ứng viên biết nhé.", {
      rejectReason: "Chọn một lý do.",
    });
  return reason;
}

/** Đề nghị làm việc: chỉ ở "Đã gửi đề nghị" và "Đã nhận việc"; cả hai ô đều không bắt buộc. */
function resolveOffer(
  value: { status: string; offerSalary: string; offerStartDate: string },
  stored: Offer | null,
  gate: HiringGate,
  now: Date,
): Offer | null {
  if (!OFFER_STATUSES.includes(value.status)) return null;
  if (!gate.docsReady) return stored;
  const { offer, errors } = parseOfferInput(value.offerSalary, value.offerStartDate, stored, now);
  if (Object.keys(errors).length)
    throw new ActionError("Đề nghị làm việc chưa hợp lệ. Bạn kiểm tra lại các ô được đánh dấu.", errors);
  return offer;
}

/** Nhận `{ id, status, note, interviewAt, interviewPlace, rejectReason, offerSalary, offerStartDate }`. Đổi trạng thái hoặc chỉ sửa ghi chú; báo ứng viên bằng email khi trạng thái đổi. */
export async function updateApplicationStatusAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const value = updateStatusInputSchema.parse(input);
    const app = await getApplicationForEmployer(value.id);
    // Hồ sơ của tin người khác: báo "không tìm thấy" như hồ sơ không tồn tại. Tin sharejob.vn nhận thay thì người xử lý
    // là quản trị viên được phân quyền, không phải chủ tin (tài khoản hệ thống)
    const managed = app?.posting.employer.managed ?? false;
    const handles = can(viewer.admin?.role, "applications.handle");
    if (!app || (managed ? !handles : app.posting.employer.ownerId !== viewer.id)) throw new ActionError(NOT_FOUND);
    if (app.posting.employer.verifiedAt === null) throw new ActionError(EMPLOYER_UNVERIFIED_MESSAGE);
    const cfg = await getSetting("jobs");
    if (!cfg.applicationViewEnabled) throw new ActionError(VIEW_DISABLED_MESSAGE);
    // Hồ sơ sharejob.vn chưa chuyển thì với nhà tuyển dụng là chưa tồn tại
    if (app.heldAt) throw new ActionError(NOT_FOUND);
    if (!canChangeStatus(app.status)) throw new ActionError("Ứng viên đã rút hồ sơ này nên bạn không cập nhật được.");
    const role = applicationViewerRole(
      viewer.id,
      { applicantId: app.applicantId, status: app.status, heldAt: app.heldAt },
      {
        posterId: app.posting.employer.ownerId,
        posterActive: app.posting.employer.owner.status === "ACTIVE",
        employerVerified: true,
        viewEnabled: true,
        applicantActive: app.applicant.status === "ACTIVE",
        platformManaged: managed,
        viewerHandles: handles,
      },
    );
    if (role !== "employer" && role !== "platform") throw new ActionError(NOT_FOUND);
    if (role === "employer" && (await needsReconsent(viewer.id)).length > 0) throw new ActionError(RECONSENT_MESSAGE);

    // Lịch phỏng vấn chỉ có ở trạng thái "Mời phỏng vấn"; đổi sang trạng thái khác thì xoá lịch
    const now = new Date();
    const schedule = resolveInterview(value, app, now);
    const gate = await loadHiringGate();
    const reason = resolveRejectReason(value, app, gate);
    const storedOffer = parseOfferStored(decryptOptional(app.offerEnc));
    const offer = resolveOffer(value, storedOffer, gate, now);
    const sameDecision = (decryptOptional(app.rejectReasonEnc) ?? null) === reason && sameOffer(storedOffer, offer);
    const sameNote = (decryptOptional(app.statusNoteEnc) ?? "") === value.note;
    const sameSchedule =
      (app.interviewAt?.getTime() ?? null) === (schedule.at?.getTime() ?? null) &&
      (decryptOptional(app.interviewPlaceEnc) ?? "") === schedule.place &&
      (app.interviewRound ?? null) === schedule.round;
    if (app.status === value.status && sameNote && sameSchedule && sameDecision)
      throw new ActionError("Hồ sơ chưa có gì thay đổi so với hiện tại.");
    const quota = await hitRateLimit(`apply-set:${viewer.id}`, "day", DAILY_STATUS_LIMIT);
    if (!quota.ok) throw new ActionError("Bạn cập nhật quá nhiều hồ sơ trong hôm nay. Bạn quay lại vào ngày mai nhé.");

    const offerJson = serializeOffer(offer);
    await setApplicationStatus(app.id, value.status, encryptOptional(value.note || null), {
      at: schedule.at,
      placeEnc: encryptOptional(schedule.place || null),
      ...(schedule.round ? { round: schedule.round } : {}),
      ...(reason ? { rejectReasonEnc: encrypt(reason) } : {}),
      ...(offerJson ? { offerEnc: encrypt(offerJson) } : {}),
    });
    // Dòng thời gian của cộng tác viên: bước mới, hoặc đổi giờ / vòng phỏng vấn (sửa ghi chú thì không tính)
    if (app.status !== value.status || (value.status === "INTERVIEW" && !sameSchedule))
      await trackReferral(app.id, { status: value.status, round: schedule.round, interviewAt: schedule.at });
    // Nhật ký chỉ có mã và trạng thái: không tên ứng viên, không nội dung ghi chú
    await audit({
      actorId: viewer.id,
      action: "jobapply.status",
      targetType: "jobApplication",
      targetId: app.id,
      // Không ghi địa điểm, giờ hẹn, lý do hay mức lương: chỉ cho biết có ghi nhận hay không
      meta: {
        postingId: app.posting.id,
        from: app.status,
        to: value.status,
        scheduled: schedule.at !== null,
        ...(reason ? { reason: true } : {}),
        ...(offer ? { offer: true } : {}),
      },
    });
    // Báo ứng viên khi đổi trạng thái, hoặc khi vừa đặt/đổi giờ hẹn phỏng vấn
    const scheduleChanged = value.status === "INTERVIEW" && schedule.at !== null && !sameSchedule;
    const offerChanged = offer !== null && !sameOffer(storedOffer, offer);
    if (app.status !== value.status || scheduleChanged || offerChanged)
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
    revalidatePath(`/admin/tin-tuyen-dung/${app.posting.id}/ho-so`);
    revalidatePath("/app/ung-tuyen");
    revalidatePath("/app/doanh-nghiep/ho-so");
    revalidatePath("/app/tin-tuyen-dung");
    revalidatePath("/app/cong-tac-vien", "layout");
  }, "Đã cập nhật hồ sơ.");
}
