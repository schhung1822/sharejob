"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { RECONSENT_MESSAGE } from "@/lib/job-application";
import {
  AGREED_ONLINE,
  approveRequestSchema,
  buildServiceConsent,
  confirmServiceSchema,
  readSchedule,
  rejectRequestSchema,
  serviceRequestSchema,
} from "@/lib/recruiting";
import { audit } from "@/server/audit";
import { assertAdmin, assertUser } from "@/server/auth/session";
import { hashContent, needsReconsent, recordConsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { loadRecruitingGate } from "./gate";
import { notifyPlatformOfRequest, notifyServiceOwner } from "./notify";
import { planOptions } from "./requests";

/**
 * Đề nghị tuyển hộ: doanh nghiệp gửi / đồng ý mức phí mới / huỷ; quản trị viên duyệt hoặc từ chối.
 * Mọi hàm export là endpoint công khai: kiểm tra quyền trước, chỉ chạm tin của chính người đó, validate bằng Zod.
 * Câu đồng ý do máy chủ dựng lại từ DB, chỉ nhận khi trùng từng chữ câu người dùng đã đọc.
 */

const CHANGED = "Thông tin tin hoặc mức phí vừa thay đổi. Bạn tải lại trang, đọc lại rồi tích đồng ý.";
const CLOSED = "Hiện sharejob.vn chưa nhận đề nghị tuyển hộ.";
const NOT_ELIGIBLE =
  "Chỉ đăng ký tuyển hộ được cho tin đang hiển thị, có nhận hồ sơ và của doanh nghiệp đã được xác minh.";
const DAILY_LIMIT = 30;

const refresh = (postingId: string) => {
  revalidatePath("/app/tin-tuyen-dung");
  revalidatePath(`/app/tin-tuyen-dung/${postingId}/tuyen-ho`);
  revalidatePath("/admin/cong-tac-vien");
  revalidatePath("/app/cong-tac-vien", "layout");
};

const POSTING_SELECT = {
  id: true,
  title: true,
  status: true,
  deadline: true,
  acceptApplications: true,
  salaryMin: true,
  salaryMax: true,
  employer: { select: { name: true, ownerId: true, verifiedAt: true, owner: { select: { status: true } } } },
  referralJob: { select: { closedAt: true } },
  referralRequest: {
    select: { status: true, plan: true, schedule: true, quotedFeeVnd: true, decidedById: true },
  },
} as const;

type PostingForService = {
  status: string;
  deadline: Date | null;
  acceptApplications: boolean;
  employer: { verifiedAt: Date | null; owner: { status: string } };
};

const eligible = (p: PostingForService, now = new Date()) =>
  p.status === "PUBLISHED" &&
  p.acceptApplications &&
  p.employer.verifiedAt !== null &&
  p.employer.owner.status === "ACTIVE" &&
  (p.deadline === null || p.deadline > now);

async function ownPosting(userId: string, postingId: string) {
  const posting = await db.jobPosting.findFirst({
    where: { id: postingId, employer: { ownerId: userId } },
    select: POSTING_SELECT,
  });
  if (!posting) throw new ActionError("Không tìm thấy tin này.");
  return posting;
}

export async function requestServiceAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const value = serviceRequestSchema.parse(input);
    const gate = await loadRecruitingGate();
    if (!gate.requestOpen) throw new ActionError(CLOSED);
    const posting = await ownPosting(viewer.id, value.postingId);
    if (!eligible(posting)) throw new ActionError(NOT_ELIGIBLE);
    if (posting.referralJob && !posting.referralJob.closedAt) throw new ActionError("Tin này đang được tuyển hộ rồi.");
    const current = posting.referralRequest?.status;
    if (current === "PENDING" || current === "CONFIRM")
      throw new ActionError("Bạn đã gửi đề nghị cho tin này. Bạn xem trạng thái ở trang này nhé.");
    if ((await needsReconsent(viewer.id)).length > 0) throw new ActionError(RECONSENT_MESSAGE);

    const options = await planOptions({ min: posting.salaryMin, max: posting.salaryMax });
    const option = options.find((o) => o.plan.id === value.plan);
    if (!option) throw new ActionError(CHANGED);
    const consent = buildServiceConsent({
      company: posting.employer.name,
      jobTitle: posting.title,
      plan: option.plan,
      feeVnd: option.feeVnd,
    });
    if (value.consentText !== consent) throw new ActionError(CHANGED);
    const quota = await hitRateLimit(`recruit:${viewer.id}`, "day", DAILY_LIMIT);
    if (!quota.ok) throw new ActionError("Bạn gửi quá nhiều đề nghị hôm nay. Bạn quay lại vào ngày mai nhé.");

    const data = {
      status: "PENDING" as const,
      plan: value.plan,
      schedule: option.plan,
      agreedFeeVnd: option.feeVnd,
      quotedFeeVnd: null,
      note: null,
      consentText: consent,
      requestedById: viewer.id,
      requestedAt: new Date(),
      decidedById: null,
      decidedAt: null,
    };
    await db.$transaction(async (tx) => {
      await tx.referralRequest.upsert({
        where: { postingId: posting.id },
        create: { postingId: posting.id, ...data },
        update: data,
      });
      const proof = { version: gate.termsVersion, contentHash: hashContent(consent) };
      await recordConsent(viewer.id, "REFERRAL_SERVICE", true, proof, tx, posting.id);
    });
    await audit({
      actorId: viewer.id,
      action: "recruit.request",
      targetType: "jobPosting",
      targetId: posting.id,
      meta: { plan: value.plan, feeVnd: option.feeVnd },
    });
    await notifyPlatformOfRequest(posting.id);
    refresh(posting.id);
  }, "Đã gửi đề nghị. sharejob.vn xem rồi báo lại cho bạn qua email.");
}

/** Doanh nghiệp đồng ý mức phí sharejob.vn đề nghị: mở tuyển hộ ngay. */
export async function confirmServiceFeeAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const value = confirmServiceSchema.parse(input);
    const gate = await loadRecruitingGate();
    if (!gate.docsReady) throw new ActionError(CLOSED);
    const posting = await ownPosting(viewer.id, value.postingId);
    const request = posting.referralRequest;
    const schedule = readSchedule(request?.schedule);
    if (!request || request.status !== "CONFIRM" || !request.quotedFeeVnd || !schedule)
      throw new ActionError("Không có mức phí nào đang chờ bạn đồng ý.");
    if (!eligible(posting)) throw new ActionError(NOT_ELIGIBLE);
    if ((await needsReconsent(viewer.id)).length > 0) throw new ActionError(RECONSENT_MESSAGE);
    const consent = buildServiceConsent({
      company: posting.employer.name,
      jobTitle: posting.title,
      plan: schedule,
      feeVnd: request.quotedFeeVnd,
    });
    if (value.consentText !== consent) throw new ActionError(CHANGED);
    const feeVnd = request.quotedFeeVnd;
    await db.$transaction(async (tx) => {
      // Điều kiện trên mức phí đang chờ: quản trị viên vừa đổi mức thì không nhận đồng ý cho mức cũ
      const res = await tx.referralRequest.updateMany({
        where: { postingId: posting.id, status: "CONFIRM", quotedFeeVnd: feeVnd },
        data: { status: "APPROVED", agreedFeeVnd: feeVnd, quotedFeeVnd: null, consentText: consent },
      });
      if (!res.count) throw new ActionError(CHANGED);
      const job = {
        plan: request.plan,
        schedule,
        feeVnd,
        agreedBy: AGREED_ONLINE,
        openedById: request.decidedById ?? viewer.id,
        openedAt: new Date(),
        closedAt: null,
      };
      await tx.referralJob.upsert({
        where: { postingId: posting.id },
        create: { postingId: posting.id, ...job },
        update: job,
      });
      const proof = { version: gate.termsVersion, contentHash: hashContent(consent) };
      await recordConsent(viewer.id, "REFERRAL_SERVICE", true, proof, tx, posting.id);
    });
    await audit({
      actorId: viewer.id,
      action: "recruit.confirm",
      targetType: "jobPosting",
      targetId: posting.id,
      meta: { feeVnd },
    });
    refresh(posting.id);
  }, "Đã đồng ý. Tin đang được tuyển hộ.");
}

export async function cancelServiceRequestAction(postingId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const target = z.string().regex(/^[a-z0-9]{10,40}$/i).parse(postingId);
    const posting = await ownPosting(viewer.id, target);
    await db.$transaction(async (tx) => {
      const res = await tx.referralRequest.updateMany({
        where: { postingId: posting.id, status: { in: ["PENDING", "CONFIRM"] } },
        data: { status: "CANCELLED", quotedFeeVnd: null },
      });
      if (!res.count) throw new ActionError("Không có đề nghị nào đang chờ để huỷ.");
      await recordConsent(viewer.id, "REFERRAL_SERVICE", false, null, tx, posting.id);
    });
    await audit({ actorId: viewer.id, action: "recruit.cancel", targetType: "jobPosting", targetId: posting.id });
    refresh(posting.id);
  }, "Đã huỷ đề nghị.");
}

/**
 * Duyệt đề nghị với mức phí `feeMillion`. Đúng mức doanh nghiệp đã đồng ý thì mở tuyển hộ ngay; khác (hoặc chưa có mức)
 * thì chuyển sang chờ doanh nghiệp đồng ý - không bao giờ tính tiền theo mức họ chưa đọc.
 */
export async function approveServiceRequestAction(input: unknown) {
  let message = "";
  const result = await runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = approveRequestSchema.parse(input);
    if (!(await loadRecruitingGate()).docsReady)
      throw new ActionError("Chưa công bố Điều khoản và Chính sách bảo mật bản có nói về tuyển hộ.");
    const request = await db.referralRequest.findUnique({
      where: { postingId: value.postingId },
      select: {
        status: true,
        plan: true,
        schedule: true,
        agreedFeeVnd: true,
        consentText: true,
        posting: { select: POSTING_SELECT },
      },
    });
    const schedule = readSchedule(request?.schedule);
    if (!request || (request.status !== "PENDING" && request.status !== "CONFIRM") || !schedule)
      throw new ActionError("Đề nghị này không còn chờ duyệt. Bạn tải lại trang.");
    if (!eligible(request.posting)) throw new ActionError(NOT_ELIGIBLE);
    const feeVnd = Math.round(value.feeMillion * 1_000_000);
    // Đúng mức VÀ đúng câu đã đọc: đổi tên tin hay tên công ty sau khi gửi thì doanh nghiệp phải đồng ý lại
    const agreed =
      request.agreedFeeVnd === feeVnd &&
      request.consentText ===
        buildServiceConsent({
          company: request.posting.employer.name,
          jobTitle: request.posting.title,
          plan: schedule,
          feeVnd,
        });
    const decided = { decidedById: admin.id, decidedAt: new Date() };
    await db.$transaction(async (tx) => {
      const res = await tx.referralRequest.updateMany({
        where: { postingId: value.postingId, status: request.status },
        data: agreed
          ? { status: "APPROVED", quotedFeeVnd: null, ...decided }
          : { status: "CONFIRM", quotedFeeVnd: feeVnd, ...decided },
      });
      if (!res.count) throw new ActionError("Đề nghị vừa thay đổi. Bạn tải lại trang.");
      if (!agreed) return;
      const job = {
        plan: request.plan,
        schedule,
        feeVnd,
        agreedBy: AGREED_ONLINE,
        openedById: admin.id,
        openedAt: new Date(),
        closedAt: null,
      };
      await tx.referralJob.upsert({
        where: { postingId: value.postingId },
        create: { postingId: value.postingId, ...job },
        update: job,
      });
    });
    await audit({
      actorId: admin.id,
      action: agreed ? "recruit.approve" : "recruit.quote",
      targetType: "jobPosting",
      targetId: value.postingId,
      meta: { feeVnd },
    });
    await notifyServiceOwner(value.postingId, agreed ? "approved" : "confirm");
    message = agreed ? "Đã mở tuyển hộ." : "Đã gửi mức phí cho doanh nghiệp. Chờ họ đồng ý.";
    refresh(value.postingId);
  });
  if (result.ok) result.message = message;
  return result;
}

export async function rejectServiceRequestAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.manage");
    const value = rejectRequestSchema.parse(input);
    const res = await db.referralRequest.updateMany({
      where: { postingId: value.postingId, status: { in: ["PENDING", "CONFIRM"] } },
      data: { status: "REJECTED", note: value.note, quotedFeeVnd: null, decidedById: admin.id, decidedAt: new Date() },
    });
    if (!res.count) throw new ActionError("Đề nghị này không còn chờ duyệt. Bạn tải lại trang.");
    await audit({ actorId: admin.id, action: "recruit.reject", targetType: "jobPosting", targetId: value.postingId });
    await notifyServiceOwner(value.postingId, "rejected");
    refresh(value.postingId);
  }, "Đã từ chối đề nghị.");
}
