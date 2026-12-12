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

/** Nhận `{ id, status, note }`. Đổi trạng thái hoặc chỉ sửa ghi chú; báo ứng viên bằng email khi trạng thái đổi. */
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

    const sameNote = (decryptOptional(app.statusNoteEnc) ?? "") === value.note;
    if (app.status === value.status && sameNote)
      throw new ActionError("Trạng thái và ghi chú chưa thay đổi so với hiện tại.");
    const quota = await hitRateLimit(`apply-set:${viewer.id}`, "day", DAILY_STATUS_LIMIT);
    if (!quota.ok) throw new ActionError("Bạn cập nhật quá nhiều hồ sơ trong hôm nay. Bạn quay lại vào ngày mai nhé.");

    await setApplicationStatus(app.id, value.status, encryptOptional(value.note || null));
    // Nhật ký chỉ có mã và trạng thái: không tên ứng viên, không nội dung ghi chú
    await audit({
      actorId: viewer.id,
      action: "jobapply.status",
      targetType: "jobApplication",
      targetId: app.id,
      meta: { postingId: app.posting.id, from: app.status, to: value.status },
    });
    if (app.status !== value.status)
      await notifyApplicantOfStatus(
        {
          id: app.id,
          applicantId: app.applicantId,
          postingTitle: app.postingTitle || app.posting.title,
          companyName: app.companyName || app.posting.employer.name,
        },
        value.status,
      );
    revalidatePath(`/app/tin-tuyen-dung/${app.posting.id}/ho-so`);
    revalidatePath("/app/ung-tuyen");
    revalidatePath("/app/tin-tuyen-dung");
  }, "Đã cập nhật hồ sơ.");
}
