"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import {
  buildMilestones,
  dueDate,
  hasReplacement,
  leftInputSchema,
  milestonesToCancel,
  openReferralJobSchema,
  payoutState,
  placementInputSchema,
  rateFor,
  replacementFee,
  withholdingVnd,
} from "@/lib/collaborator";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import { readSchedule } from "@/lib/recruiting";
import { startOfVnDay } from "@/lib/format";
import { subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { getSetting } from "@/server/settings";
import { loadRank } from "./data";
import { notifyCollaborator } from "./notify";
import { dropJobAlert } from "./job-alert-core";
import { lockUser, removePayee } from "./payout-core";

/**
 * Quản trị chương trình cộng tác viên. Tiền chạy ở chế độ đối soát: hệ thống chỉ ghi nhận, việc thu phí và chuyển khoản
 * làm ngoài hệ thống, quản trị viên xác nhận từng mốc. Yêu cầu rút tiền và tài khoản nhận tiền của cộng tác viên xử lý
 * ở `payout-admin.ts`; file này không đọc tài khoản ngân hàng.
 */

const PATH = "/admin/cong-tac-vien";
const id = z.string().regex(/^[a-z0-9]{10,40}$/i, "Mã không hợp lệ.");
const refresh = () => {
  revalidatePath(PATH);
  revalidatePath("/app/cong-tac-vien", "layout");
};

/** Ngày "yyyy-mm-dd" theo giờ Việt Nam. */
const vnDate = (value: string) => new Date(`${value}T00:00:00+07:00`);

export async function reviewCollaboratorAction(input: { userId: string; decision: "approve" | "suspend" }) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = z.object({ userId: id, decision: z.enum(["approve", "suspend"]) }).parse(input);
    const status = value.decision === "approve" ? "ACTIVE" : "SUSPENDED";
    const res = await db.collaborator.updateMany({
      where: { userId: value.userId },
      data: { status, reviewedAt: new Date(), reviewedById: admin.id },
    });
    if (!res.count) throw new ActionError("Không tìm thấy cộng tác viên này.");
    await audit({
      actorId: admin.id,
      action: `collaborator.${value.decision}`,
      targetType: "user",
      targetId: value.userId,
    });
    await notifyCollaborator(value.userId, { kind: value.decision === "approve" ? "approved" : "suspended" });
    refresh();
  }, "Đã cập nhật cộng tác viên.");
}

/**
 * Từ chối đăng ký đang chờ duyệt: xoá đăng ký (kèm tài khoản nhận tiền và danh tính đã nhập) như khi người đó tự rời
 * chương trình, họ đăng ký lại được. Chỉ áp dụng khi còn chờ duyệt: người đã từng hoạt động thì dùng Tạm khoá, vì còn
 * link, hồ sơ giới thiệu và hoa hồng gắn với họ.
 */
export async function rejectCollaboratorAction(input: { userId: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const { userId } = z.object({ userId: id }).parse(input);
    await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      await removePayee(tx, userId, "admin");
      await dropJobAlert(tx, userId, "admin");
      const withdrawn: Array<"COLLABORATOR_PROGRAM" | "COLLABORATOR_ID"> = ["COLLABORATOR_PROGRAM"];
      if ((await tx.collaboratorIdentity.deleteMany({ where: { userId } })).count) withdrawn.push("COLLABORATOR_ID");
      // Điều kiện nằm ngay trong lệnh xoá: vừa được duyệt ở nơi khác thì cả giao dịch bị huỷ
      const removed = await tx.collaborator.deleteMany({ where: { userId, status: "PENDING" } });
      if (!removed.count) throw new ActionError("Đăng ký này không còn chờ duyệt. Bạn tải lại trang.");
      await tx.consentRecord.createMany({
        data: withdrawn.map((type) => ({
          userId,
          subjectRef: subjectRef(userId),
          type,
          granted: false,
          refId: type === "COLLABORATOR_ID" ? "collaborator" : "program",
          channel: "admin",
        })),
      });
    });
    await audit({ actorId: admin.id, action: "collaborator.reject", targetType: "user", targetId: userId });
    await notifyCollaborator(userId, { kind: "rejected" });
    refresh();
  }, "Đã từ chối đăng ký.");
}

export async function openReferralJobAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = openReferralJobSchema.parse(input);
    const posting = await db.jobPosting.findUnique({
      where: { id: value.postingId },
      select: {
        status: true,
        acceptApplications: true,
        employer: { select: { verifiedAt: true } },
        referralRequest: { select: { status: true } },
      },
    });
    if (posting?.status !== "PUBLISHED" || !posting.acceptApplications || !posting.employer.verifiedAt)
      throw new ActionError("Chỉ mở tuyển hộ cho tin đang hiển thị, có nhận hồ sơ và của doanh nghiệp đã xác minh.");
    const waiting = posting.referralRequest?.status;
    if (waiting === "PENDING" || waiting === "CONFIRM")
      throw new ActionError("Tin này đang có đề nghị tuyển hộ. Bạn xử lý ở tab Yêu cầu tuyển hộ.");
    const schedule = buildFeeSchedule(await getSetting("partner")).find((p) => p.id === value.plan);
    const data = {
      plan: value.plan,
      ...(schedule ? { schedule } : {}),
      feeVnd: Math.round(value.feeMillion * 1_000_000),
      agreedBy: value.agreedBy,
      openedById: admin.id,
      openedAt: new Date(),
      closedAt: null,
    };
    await db.referralJob.upsert({
      where: { postingId: value.postingId },
      create: { postingId: value.postingId, ...data },
      update: data,
    });
    await audit({
      actorId: admin.id,
      action: "referraljob.open",
      targetType: "jobPosting",
      targetId: value.postingId,
      meta: { plan: value.plan, feeVnd: data.feeVnd, agreedBy: value.agreedBy },
    });
    refresh();
  }, "Đã mở tuyển hộ cho tin này.");
}

export async function closeReferralJobAction(postingId: string) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const target = id.parse(postingId);
    const res = await db.referralJob.updateMany({
      where: { postingId: target, closedAt: null },
      data: { closedAt: new Date() },
    });
    if (!res.count) throw new ActionError("Tin này không đang mở tuyển hộ.");
    await audit({ actorId: admin.id, action: "referraljob.close", targetType: "jobPosting", targetId: target });
    refresh();
  }, "Đã đóng tuyển hộ. Hồ sơ đã giới thiệu trước đó vẫn được tính.");
}

/** Dấu "cần người thay thế" của tin theo số lượt đi làm còn đang chờ. */
async function syncReplacementFlag(tx: Pick<typeof db, "placement" | "referralJob">, postingId: string) {
  const waiting = await tx.placement.findFirst({
    where: { replacementPostingId: postingId },
    orderBy: { leftAt: "asc" },
    select: { leftAt: true },
  });
  await tx.referralJob.updateMany({
    where: { postingId },
    data: { replacementAt: waiting ? (waiting.leftAt ?? new Date()) : null },
  });
}

/** Doanh nghiệp chọn dừng các đợt phí còn lại thay vì nhận người thay thế cho một lượt đã nghỉ. */
export async function dismissReplacementAction(placementId: string) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const target = id.parse(placementId);
    const waiting = await db.placement.findUnique({ where: { id: target }, select: { replacementPostingId: true } });
    const postingId = waiting?.replacementPostingId;
    if (!postingId) throw new ActionError("Lượt này không còn chờ người thay thế.");
    await db.$transaction(async (tx) => {
      await tx.placement.updateMany({
        where: { id: target, replacementPostingId: postingId },
        data: { replacementPostingId: null },
      });
      await syncReplacementFlag(tx, postingId);
    });
    await audit({
      actorId: admin.id,
      action: "referraljob.replacement.dismiss",
      targetType: "placement",
      targetId: target,
    });
    refresh();
  }, "Đã ghi nhận doanh nghiệp không cần người thay thế.");
}

/** Chốt "đã đi làm": chụp phí, hạng, tỉ lệ và lịch mốc tại thời điểm này. */
export async function confirmPlacementAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = placementInputSchema.parse(input);
    const referral = await db.referral.findUnique({
      where: { id: value.referralId },
      select: {
        collaboratorId: true,
        kind: true,
        revokedAt: true,
        consentAt: true,
        placement: { select: { id: true } },
        application: {
          select: {
            status: true,
            applicantId: true,
            postingTitle: true,
            companyName: true,
            postingId: true,
            posting: { select: { referralJob: { select: { plan: true, schedule: true, feeVnd: true } } } },
          },
        },
      },
    });
    if (!referral || referral.revokedAt) throw new ActionError("Không tìm thấy lượt giới thiệu này.");
    if (referral.placement) throw new ActionError("Lượt giới thiệu này đã được chốt.");
    if (referral.application.status !== "HIRED")
      throw new ActionError('Doanh nghiệp chưa đánh dấu "Đã nhận việc" cho hồ sơ này.');
    const plan = referral.application.posting.referralJob?.plan;
    if (!plan) throw new ActionError("Tin này chưa từng mở tuyển hộ.");
    const { postingId } = referral.application;
    let feeVnd = Math.round((value.feeMillion ?? 0) * 1_000_000);
    const agreedFee = referral.application.posting.referralJob?.feeVnd;
    if (value.replacesId) {
      const left = await db.placement.findFirst({
        where: { id: value.replacesId, replacementPostingId: postingId },
        select: { milestones: { select: { collectVnd: true, collectedAt: true, cancelledAt: true } } },
      });
      if (!left) throw new ActionError("Lượt đi làm này không còn chờ người thay thế. Bạn tải lại trang nhé.");
      feeVnd = replacementFee(left.milestones).feeVnd;
    } else if (!feeVnd) {
      throw new ActionError("Nhập mức phí doanh nghiệp trả.", { feeMillion: "Nhập mức phí (triệu đồng)." });
    } else if (agreedFee && agreedFee !== feeVnd)
      throw new ActionError("Phí khác mức doanh nghiệp đã thoả thuận cho tin này.", {
        feeMillion: `Mức đã thoả thuận: ${agreedFee / 1_000_000} triệu.`,
      });
    const startDate = vnDate(value.startDate);
    const now = new Date();
    if (Number.isNaN(startDate.getTime()) || startDate > now || startDate < startOfVnDay(referral.consentAt))
      throw new ActionError("Ngày đi làm phải từ ngày nộp hồ sơ tới hôm nay.", { startDate: "Chọn lại ngày." });

    const partner = await getSetting("partner");
    // Lịch đã thoả thuận lúc mở tuyển hộ; tin mở trước khi có việc lưu lịch thì dùng cài đặt hiện hành
    const schedule =
      readSchedule(referral.application.posting.referralJob?.schedule) ??
      buildFeeSchedule(partner).find((p) => p.id === plan);
    if (!schedule) throw new ActionError("Nhóm phí của tin không còn hợp lệ. Bạn mở lại tuyển hộ rồi chốt.");
    // Hạng tính trên kết quả trước lần đi làm này
    const { tier } = await loadRank(referral.collaboratorId, now);
    const ratePct = rateFor(tier, partner);
    const data = {
      referralId: value.referralId,
      replacesId: value.replacesId ?? null,
      kind: referral.kind,
      candidateRef: subjectRef(referral.application.applicantId),
      collaboratorId: referral.collaboratorId,
      postingTitle: referral.application.postingTitle,
      companyName: referral.application.companyName,
      plan,
      feeVnd,
      tier,
      ratePct,
      startDate,
      createdById: admin.id,
      milestones: { create: buildMilestones(schedule, feeVnd, ratePct) },
    };
    const placement = await db.$transaction(async (tx) => {
      if (value.replacesId) {
        // Có điều kiện: hai người cùng chốt cho một lượt nghỉ thì chỉ một người được
        const claimed = await tx.placement.updateMany({
          where: { id: value.replacesId, replacementPostingId: postingId },
          data: { replacementPostingId: null },
        });
        if (!claimed.count) throw new ActionError("Lượt đi làm này vừa có người thay thế. Bạn tải lại trang nhé.");
      }
      const created = await tx.placement.create({ data, select: { id: true } });
      if (value.replacesId) await syncReplacementFlag(tx, postingId);
      return created;
    });
    await audit({
      actorId: admin.id,
      action: "placement.create",
      targetType: "placement",
      targetId: placement.id,
      meta: { feeVnd, tier, ratePct, replacement: Boolean(value.replacesId) },
    });
    await notifyCollaborator(referral.collaboratorId, { kind: "placement" });
    refresh();
  }, "Đã chốt đi làm và lập lịch thu chi.");
}

export async function markCollectedAction(milestoneId: string) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.payout");
    const target = id.parse(milestoneId);
    const res = await db.placementMilestone.updateMany({
      where: { id: target, collectedAt: null, cancelledAt: null, collectVnd: { gt: 0 } },
      data: { collectedAt: new Date() },
    });
    if (!res.count) throw new ActionError("Mốc này đã được ghi nhận hoặc đã huỷ.");
    await audit({ actorId: admin.id, action: "placement.collect", targetType: "milestone", targetId: target });
    refresh();
  }, "Đã ghi nhận doanh nghiệp trả mốc này.");
}

export async function markPaidAction(input: { milestoneId: string; code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.payout");
    const value = z.object({ milestoneId: id, code: z.string().max(10) }).parse(input);
    await assertReauth(admin.id, value.code);
    const milestone = await db.placementMilestone.findUnique({
      where: { id: value.milestoneId },
      include: {
        placement: {
          select: {
            startDate: true,
            milestones: true,
            collaborator: { select: { status: true, collaborator: { select: { status: true } } } },
          },
        },
      },
    });
    if (!milestone) throw new ActionError("Không tìm thấy mốc này.");
    // Rút tiền đang bật thì chỉ chi theo yêu cầu rút: đường đó mới kiểm tra tài khoản nhận tiền, danh tính và tính thuế
    // trên cả lần chi như Điều khoản mục 4d.8 nêu
    if ((await getSetting("payout")).enabled)
      throw new ActionError("Rút tiền đang bật: khoản này được chi khi cộng tác viên gửi yêu cầu rút, ở tab Rút tiền.");
    // Khoản đã nằm trong một yêu cầu rút thì chi ở tab Rút tiền, để một khoản không bị ghi chi hai nơi
    if (milestone.withdrawalId)
      throw new ActionError("Khoản này đang nằm trong một yêu cầu rút tiền. Bạn xử lý ở tab Rút tiền.");
    const payee = milestone.placement.collaborator;
    if (payee && (payee.status !== "ACTIVE" || payee.collaborator?.status === "SUSPENDED"))
      throw new ActionError("Cộng tác viên này đang tạm khoá hoặc tài khoản không còn hoạt động nên chưa chi được.");
    const now = new Date();
    const { state } = payoutState(milestone, milestone.placement.milestones, milestone.placement.startDate, now);
    if (state !== "available") throw new ActionError("Khoản này chưa đủ điều kiện chi hoặc đã chi rồi.");
    const taxVnd = withholdingVnd(milestone.payoutVnd, await getSetting("collaborator"));
    const res = await db.placementMilestone.updateMany({
      where: { id: milestone.id, paidAt: null, cancelledAt: null, withdrawalId: null },
      data: { paidAt: now, paidById: admin.id, taxVnd },
    });
    if (!res.count) throw new ActionError("Khoản này vừa được xử lý. Bạn tải lại trang nhé.");
    await audit({
      actorId: admin.id,
      action: "placement.payout",
      targetType: "milestone",
      targetId: milestone.id,
      meta: { payoutVnd: milestone.payoutVnd, taxVnd },
    });
    refresh();
  }, "Đã ghi nhận chi hoa hồng.");
}

export async function markLeftAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = leftInputSchema.parse(input);
    const placement = await db.placement.findUnique({
      where: { id: value.placementId },
      include: {
        milestones: true,
        referral: { select: { application: { select: { postingId: true, posting: { select: { level: true } } } } } },
      },
    });
    if (!placement) throw new ActionError("Không tìm thấy lượt đi làm này.");
    if (placement.leftAt) throw new ActionError("Đã ghi nhận nghỉ việc cho lượt này.");
    const leftAt = vnDate(value.leftDate);
    if (Number.isNaN(leftAt.getTime()) || leftAt < placement.startDate || leftAt > new Date())
      throw new ActionError("Ngày nghỉ phải từ ngày đi làm tới hôm nay.", { leftDate: "Chọn lại ngày." });
    if (leftAt > dueDate(placement.startDate, Math.max(...placement.milestones.map((m) => m.day))))
      throw new ActionError("Đã qua mốc cuối nên không còn khoản nào phải huỷ.");
    const application = placement.referral?.application;
    const cancel = milestonesToCancel(placement.milestones, placement.startDate, leftAt);
    // Chỉ tìm người thay thế khi doanh nghiệp chọn vậy, nhóm phí có bảo hành và còn đợt phí chưa tới mốc
    const replacementPostingId =
      value.replace && application && cancel.length && hasReplacement(placement.plan, application.posting.level)
        ? application.postingId
        : null;
    if (value.replace && !replacementPostingId)
      throw new ActionError("Lượt này không còn bảo hành nên không có người thay thế. Bạn chọn dừng các đợt còn lại.");
    await db.$transaction(async (tx) => {
      await tx.placement.update({ where: { id: placement.id }, data: { leftAt, replacementPostingId } });
      await tx.placementMilestone.updateMany({
        where: { placementId: placement.id, seq: { in: cancel }, paidAt: null },
        data: { cancelledAt: new Date() },
      });
      if (replacementPostingId) await syncReplacementFlag(tx, replacementPostingId);
    });
    await audit({
      actorId: admin.id,
      action: "placement.left",
      targetType: "placement",
      targetId: placement.id,
      meta: { cancelled: cancel.length, replacement: replacementPostingId !== null },
    });
    refresh();
  }, "Đã ghi nhận nghỉ việc và huỷ các mốc chưa tới.");
}
