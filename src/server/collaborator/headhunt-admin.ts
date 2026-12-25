"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { INVITE_CODE_RE, directInviteSchema, jobChannelSchema, reviewInputSchema } from "@/lib/headhunt";
import { parseRejectReasons } from "@/lib/hiring";
import { audit } from "@/server/audit";
import { assertAdmin } from "@/server/auth/session";
import { notifyApplicantNotForwarded } from "@/server/jobapply/notify";
import { getSetting } from "@/server/settings";
import { loadHeadhuntGate } from "./headhunt-gate";
import { notifyCollaborator } from "./notify";
import { releaseApplication } from "./release";

/**
 * Quản trị kênh Tuyển hộ: duyệt hồ sơ trước khi chuyển cho nhà tuyển dụng, chọn kênh phân phối của từng việc và mời đích
 * danh cộng tác viên. Người duyệt đọc nhận xét và câu trả lời sàng lọc, không mở CV (đúng câu ứng viên đã đồng ý).
 */

const refresh = () => {
  revalidatePath("/admin/cong-tac-vien");
  revalidatePath("/app/cong-tac-vien", "layout");
};

/** Duyệt hoặc trả lại. Làm được cả khi kênh đã đóng: hồ sơ đang chờ phải có người trả lời. */
export async function reviewReferralAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = reviewInputSchema.parse(input);
    const approve = value.decision === "approve";
    if (!approve) {
      const reasons = parseRejectReasons((await getSetting("headhunt")).reviewRejectReasons);
      if (!reasons.includes(value.reason))
        throw new ActionError("Lý do này không còn trong danh sách. Bạn tải lại trang rồi chọn lại nhé.", {
          reason: "Chọn lại lý do.",
        });
    }
    const now = new Date();
    const referral = await db.referral.findUnique({
      where: { id: value.referralId },
      select: {
        collaboratorId: true,
        applicationId: true,
        application: { select: { applicantId: true, postingTitle: true, companyName: true } },
      },
    });
    // Ghi có điều kiện: hai người duyệt cùng lúc, hoặc ứng viên vừa rút, thì chỉ một thao tác thắng
    const done = referral
      ? await db.$transaction(async (tx) => {
          const res = await tx.referral.updateMany({
            where: {
              id: value.referralId,
              review: "PENDING",
              revokedAt: null,
              application: { applicant: { status: "ACTIVE" } },
            },
            data: {
              review: approve ? "APPROVED" : "REJECTED",
              reviewedAt: now,
              reviewedById: admin.id,
              reviewReason: approve ? null : value.reason,
            },
          });
          if (!res.count) return false;
          await tx.referralEvent.create({
            data: { referralId: value.referralId, step: approve ? "REVIEW_APPROVED" : "REVIEW_REJECTED", at: now },
          });
          // Hồ sơ vẫn giữ (chưa ai ở công ty thấy); lý do lưu ở hồ sơ để ứng viên đọc được cả khi lượt giới thiệu bị xoá
          if (!approve)
            await tx.jobApplication.updateMany({
              where: { id: referral.applicationId, heldAt: { not: null } },
              data: { rejectReasonEnc: encrypt(value.reason), statusAt: now },
            });
          return true;
        })
      : false;
    if (!referral || !done) throw new ActionError("Hồ sơ này vừa được xử lý hoặc ứng viên đã rút.");
    // Ứng viên rút hồ sơ đúng lúc này thì không có gì được chuyển: không báo cộng tác viên là "đã chuyển"
    const told = approve
      ? await releaseApplication(referral.applicationId, now)
      : (await notifyApplicantNotForwarded(referral.application, value.reason), true);
    if (told)
      await notifyCollaborator(referral.collaboratorId, { kind: approve ? "review_approved" : "review_rejected" });
    await audit({
      actorId: admin.id,
      action: `referral.review.${value.decision}`,
      targetType: "jobApplication",
      targetId: referral.applicationId,
    });
    refresh();
    revalidatePath("/app/ung-tuyen");
  }, "Đã xử lý hồ sơ.");
}

/**
 * Xoá một lời mời theo link, khi người được mời viết thư yêu cầu: hệ thống không biết họ là ai nên link là cách tra duy
 * nhất. Lời mời đã thành hồ sơ thì xoá theo hồ sơ (ứng viên tự rút).
 */
export async function eraseInviteAction(link: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const code = z.string().max(300).parse(link).trim().split(/[?#]/)[0]!.split("/").filter(Boolean).pop() ?? "";
    if (!INVITE_CODE_RE.test(code))
      throw new ActionError("Link lời mời không đúng dạng.", { link: "Dán cả link dạng .../moi/<mã>." });
    const res = await db.candidateInvite.deleteMany({ where: { code, referralId: null } });
    if (!res.count) throw new ActionError("Không có lời mời nào chưa dùng ứng với link này.");
    // Không ghi mã lời mời: mã là chìa khoá đọc nhận xét
    await audit({ actorId: admin.id, action: "headhunt.invite_erase", targetType: "candidateInvite" });
    refresh();
  }, "Đã xoá lời mời và nhận xét.");
}

export async function saveJobChannelsAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = jobChannelSchema.parse(input);
    const res = await db.referralJob.updateMany({
      where: { postingId: value.postingId, closedAt: null },
      data: {
        headhunt: value.headhunt,
        affiliate: value.affiliate,
        brief: value.brief || null,
        briefAi: value.brief ? value.briefAi : false,
      },
    });
    if (!res.count) throw new ActionError("Tin này không đang mở tuyển hộ.");
    await audit({
      actorId: admin.id,
      action: "referraljob.channels",
      targetType: "jobPosting",
      targetId: value.postingId,
      meta: { headhunt: value.headhunt, affiliate: value.affiliate, brief: value.brief.length > 0 },
    });
    refresh();
  }, "Đã lưu cách phân phối.");
}

/** Mời đích danh: cộng tác viên này thấy việc ngay, không chờ lịch mở theo hạng. Không độc quyền. */
export async function inviteCollaboratorAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = directInviteSchema.parse(input);
    if (!(await loadHeadhuntGate()).open) throw new ActionError("Kênh Tuyển hộ hiện chưa mở.");
    const [job, member] = await Promise.all([
      db.referralJob.findUnique({
        where: { postingId: value.postingId },
        select: { closedAt: true, headhunt: true, posting: { select: { employer: { select: { ownerId: true } } } } },
      }),
      db.collaborator.findUnique({ where: { userId: value.collaboratorId }, select: { status: true } }),
    ]);
    if (!job || job.closedAt || !job.headhunt) throw new ActionError("Tin này không đang mở kênh Tuyển hộ.");
    if (member?.status !== "ACTIVE" || job.posting.employer.ownerId === value.collaboratorId)
      throw new ActionError("Không mời được người này. Bạn chọn cộng tác viên khác nhé.");
    const key = { collaboratorId: value.collaboratorId, postingId: value.postingId };
    const existing = await db.headhuntClaim.findUnique({
      where: { collaboratorId_postingId: key },
      select: { source: true },
    });
    if (existing?.source === "INVITED") throw new ActionError("Bạn đã mời người này cho việc này rồi.");
    await db.headhuntClaim.upsert({
      where: { collaboratorId_postingId: key },
      create: { ...key, source: "INVITED" },
      update: { source: "INVITED" },
    });
    await audit({
      actorId: admin.id,
      action: "headhunt.direct_invite",
      targetType: "jobPosting",
      targetId: value.postingId,
      meta: { collaboratorId: value.collaboratorId },
    });
    await notifyCollaborator(value.collaboratorId, { kind: "direct_invite" });
    refresh();
  }, "Đã mời. Cộng tác viên thấy việc này ngay.");
}
