"use server";

import { revalidatePath } from "next/cache";
import type { CvDocument } from "@prisma/client";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { encrypt, encryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import {
  APPLICATION_CONSENT_CHANGED_MESSAGE,
  APPLICATION_DOCS_OUTDATED_MESSAGE,
  APPLICATION_PDF_MAX_BYTES,
  RECONSENT_MESSAGE,
  applyInputSchema,
  applyUploadSchema,
  buildApplicationConsent,
  buildUploadConsent,
  canApply,
  uploadFileTitle,
} from "@/lib/job-application";
import { assertUser, type Viewer } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { htmlToPdf, PdfBusyError } from "@/server/cv/pdf";
import { readContent, renderCvDocument } from "@/server/cv/pipeline";
import { assertFileReadQuota } from "@/server/cv/upload-quota";
import { readCvPdf } from "@/server/cv/upload";
import { hashContent, needsReconsent } from "@/server/legal";
import { hitRateLimit, refundRateLimit } from "@/server/rate-limit";
import { trackSharedEvent } from "@/server/tracking/server-events";
import { referralConsentFor } from "@/lib/headhunt";
import { dropInvite, resolveInvite } from "@/server/collaborator/invite";
import { notifyCollaborator, notifyStaffOfReview } from "@/server/collaborator/notify";
import { attachReferral, createReferral, resolveReferrer, type Referrer } from "@/server/collaborator/referral";
import { getProfile } from "@/server/profile/repo";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { getSetting, type Settings } from "@/server/settings";
import { loadApplicationDocs, uploadDocsReady } from "./docs";
import { hiringDocsReady, type ScreeningItem } from "@/lib/hiring";
import { notifyEmployerOfApplication, notifyEmployerOfWithdrawal } from "./notify";
import {
  countApplicationsToday,
  getApplyTarget,
  getOwnApplicationFor,
  saveApplication,
  withdrawApplication,
} from "./repo";

/**
 * Ứng tuyển qua sharejob.vn - thao tác của ứng viên trên hồ sơ của chính họ.
 * Không có AI trong luồng này: CV được dựng lại thành PDF bằng đúng bộ dựng ứng viên vẫn tải về.
 * Mọi hàm export ở đây là endpoint công khai: đều bắt đầu bằng assertUser và validate dữ liệu.
 */

const idSchema = z.string().min(1).max(40);
const DAILY_LIMIT_MESSAGE = (max: number) =>
  `Bạn đã nộp ${max} hồ sơ hôm nay - đây là mức tối đa mỗi ngày. Bạn quay lại vào ngày mai nhé.`;

type ApplyContext = {
  viewer: Viewer;
  cfg: Settings<"jobs">;
  target: NonNullable<Awaited<ReturnType<typeof getApplyTarget>>>;
  docs: { termsVersion: string; privacyVersion: string };
  /** Câu hỏi sàng lọc phải trả lời (rỗng khi chưa mở hoặc tin không có câu nào) */
  questions: string[];
};

/** Các điều kiện chung của cả hai cách nộp: tin còn nhận hồ sơ, chưa nộp, Điều khoản và Chính sách bảo mật đủ mới. */
async function openApplication(viewer: Viewer, slug: string): Promise<ApplyContext> {
  const cfg = await getSetting("jobs");
  const target = await getApplyTarget(slug);
  if (!target) throw new ActionError("Không tìm thấy tin tuyển dụng này.");
  const check = canApply({
    posting: target,
    employerVerified: target.employerVerified,
    ownerStatus: target.ownerStatus,
    ownerId: target.ownerId,
    applicantId: viewer.id,
  });
  if (!check.ok) throw new ActionError(check.message);
  // Tin sharejob.vn nhận thay: công tắc và văn bản riêng của tuyển hộ phải đang mở
  if (target.managed && !(await loadRecruitingGate()).onBehalfOpen)
    throw new ActionError("Tin này đang tạm ngừng nhận hồ sơ. Bạn quay lại sau nhé.");
  const existing = await getOwnApplicationFor(viewer.id, target.id);
  if (existing && existing.status !== "WITHDRAWN")
    throw new ActionError("Bạn đã nộp hồ sơ cho tin này rồi. Bạn xem trạng thái ở mục Việc đã ứng tuyển nhé.");

  // Chưa công bố Điều khoản và Chính sách bảo mật đủ mới (có phần hồ sơ ứng viên) thì chưa nhận hồ sơ, chưa ghi gì
  const docs = await loadApplicationDocs();
  if (!docs.ok) throw new ActionError(APPLICATION_DOCS_OUTDATED_MESSAGE);
  // Phiên bản ghi vào bằng chứng phải là bản người này đã đồng ý
  if ((await needsReconsent(viewer.id)).length > 0) throw new ActionError(RECONSENT_MESSAGE);
  const asks = hiringDocsReady(docs) && (cfg.screeningMaxQuestions ?? 0) > 0;
  return { viewer, cfg, target, docs, questions: asks ? (target.screeningQuestions ?? []) : [] };
}

/** Câu trả lời phải khớp đúng danh sách câu hỏi hiện hành và đủ câu. */
function readScreening(ctx: ApplyContext, answers: ScreeningItem[]): ScreeningItem[] {
  const matches = answers.length === ctx.questions.length && answers.every((a, i) => a.question === ctx.questions[i]);
  if (!matches) throw new ActionError(APPLICATION_CONSENT_CHANGED_MESSAGE);
  const missing = Object.fromEntries(
    answers.flatMap((a, i) => (a.answer ? [] : [[`screening.${i}`, "Trả lời câu hỏi này."]])),
  );
  if (Object.keys(missing).length) throw new ActionError("Bạn trả lời đủ các câu hỏi rồi nộp nhé.", missing);
  return answers;
}

/** Phần riêng của từng cách nộp: tệp PDF sẽ gửi và những gì hiện cho nhà tuyển dụng trong danh sách. */
type ApplyPayload = {
  cvId: string | null;
  cvTitle: string;
  pdf: Buffer;
  applicantName: string | null;
  fromUpload: boolean;
};

/**
 * Người giới thiệu của lần nộp này: chỉ khi ứng viên tích ô riêng. Câu đồng ý dựng lại từ dữ liệu máy chủ phải khớp
 * từng chữ; link hết hiệu lực hoặc tên đã đổi thì yêu cầu tải lại trang thay vì tự ý chia sẻ hay bỏ qua.
 */
async function readReferral(ctx: ApplyContext, referralText: string | undefined, inviteCode: string | undefined) {
  if (!referralText) return null;
  const who = { slug: ctx.target.slug, applicantId: ctx.viewer.id };
  // Lời mời riêng thắng link chia sẻ: ứng viên đang mở đúng lời mời đó
  const referrer = (await resolveInvite({ ...who, code: inviteCode })) ?? (await resolveReferrer(who));
  const expected = referrer
    ? referralConsentFor(referrer, {
        company: ctx.target.companyName,
        jobTitle: ctx.target.title,
        viaPlatform: ctx.target.managed,
      })
    : null;
  if (!referrer || expected !== referralText) throw new ActionError(APPLICATION_CONSENT_CHANGED_MESSAGE);
  return { referrer, consentHash: hashContent(expected) };
}

/**
 * Kênh Chia sẻ link: ghi người giới thiệu sau khi hồ sơ đã lưu (nộp lại không tích ô thì bỏ bản ghi cũ). Lỗi ở đây không
 * huỷ hồ sơ. Kênh Tuyển hộ ghi ngay trong giao dịch lưu hồ sơ vì hồ sơ có thể phải chờ duyệt.
 */
async function saveReferral(
  ctx: ApplyContext,
  saved: { id: string; resubmitted: boolean },
  referral: { referrer: Referrer; consentHash: string } | null,
) {
  if (!referral && !saved.resubmitted) return;
  try {
    await attachReferral({
      applicationId: saved.id,
      applicantId: ctx.viewer.id,
      referrer: referral?.referrer ?? null,
      consentHash: referral?.consentHash ?? "",
      privacyVersion: ctx.docs.privacyVersion,
    });
  } catch (e) {
    console.error("[jobapply] referral", e instanceof Error ? e.name : typeof e);
  }
}

/**
 * Hạn mức ngày → dựng nội dung (TRƯỚC khi ghi DB, lỗi thì chưa lưu gì) → một giao dịch lưu hồ sơ + tệp + đồng ý
 * (kèm mã băm câu đồng ý) → nhật ký → báo người đăng.
 */
async function sendApplication(
  ctx: ApplyContext,
  input: {
    message: string;
    consentText: string;
    screening: ScreeningItem[];
    referral: { referrer: Referrer; consentHash: string } | null;
    inviteCode?: string;
    build: () => Promise<ApplyPayload>;
  },
): Promise<{ id: string; eventId: string | null }> {
  const { viewer, cfg, target, docs } = ctx;
  // Hạn mức: số hồ sơ đã nộp hôm nay (bền, lấy từ DB) và số lần dựng tệp hôm nay (bộ đếm nguyên tử, chặn bấm dồn dập)
  if ((await countApplicationsToday(viewer.id)) >= cfg.applicationMaxPerDay)
    throw new ActionError(DAILY_LIMIT_MESSAGE(cfg.applicationMaxPerDay));
  const quotaKey = `apply:${viewer.id}`;
  const quota = await hitRateLimit(quotaKey, "day", cfg.applicationMaxPerDay, { refundOnReject: true });
  if (!quota.ok) throw new ActionError(DAILY_LIMIT_MESSAGE(cfg.applicationMaxPerDay));

  try {
    const payload = await input.build();
    const invited = input.referral?.referrer.kind === "HEADHUNT" ? input.referral : null;
    const held = invited?.referrer.review ?? false;
    const saved = await saveApplication({
      userId: viewer.id,
      postingId: target.id,
      cvId: payload.cvId,
      cvTitle: payload.cvTitle,
      fromUpload: payload.fromUpload,
      messageEnc: encryptOptional(input.message || null),
      applicantNameEnc: encryptOptional(payload.applicantName),
      ...(input.screening.length ? { screeningEnc: encrypt(JSON.stringify(input.screening)) } : {}),
      fileEnc: encrypt(payload.pdf.toString("base64")),
      postingTitle: target.title,
      companyName: target.companyName,
      recipientId: target.ownerId,
      consentHash: hashContent(input.consentText),
      termsVersion: docs.termsVersion,
      privacyVersion: docs.privacyVersion,
      now: new Date(),
      ...(invited
        ? {
            held,
            attach: (tx, applicationId) =>
              createReferral(tx, {
                applicationId,
                applicantId: viewer.id,
                referrer: invited.referrer,
                consentHash: invited.consentHash,
                privacyVersion: docs.privacyVersion,
              }),
          }
        : {}),
    });
    if (!invited) {
      await saveReferral(ctx, saved, input.referral);
      // Nộp từ lời mời mà không tích ô: nhận xét về ứng viên bị xoá, lời mời khép lại. Lỗi ở đây không huỷ hồ sơ
      await dropInvite(input.inviteCode, target.slug).catch((e: unknown) =>
        console.error("[jobapply] invite", e instanceof Error ? e.name : typeof e),
      );
    }
    // Nhật ký chỉ có mã: không tên, email, tiêu đề CV, tên tệp hay lời nhắn
    await audit({
      actorId: viewer.id,
      action: saved.resubmitted ? "jobapply.resubmit" : "jobapply.submit",
      targetType: "jobApplication",
      targetId: saved.id,
      meta: payload.fromUpload ? { postingId: target.id, upload: true } : { postingId: target.id },
    });
    revalidatePath("/app/ung-tuyen");
    // Báo người đăng có hồ sơ mới (gộp theo giờ, không kèm thông tin ứng viên). Lỗi gửi không làm hỏng việc nộp.
    // Hồ sơ tuyển hộ phải duyệt thì báo người duyệt, chưa báo nhà tuyển dụng.
    if (held) await notifyStaffOfReview(viewer.id, target);
    else await notifyEmployerOfApplication(target.id);
    if (invited) await notifyCollaborator(invited.referrer.collaboratorId, { kind: "invite_used", review: held });
    // Đo lường chuyển đổi: chỉ tên sự kiện và mã sự kiện, không mã tin, đường dẫn của tin hay nội dung hồ sơ
    // (đường dẫn ghi lại là trang danh sách chung). Nộp lại sau khi rút không tính lần hai. Hàm không ném lỗi;
    // `eventId` là null khi sự kiện chưa được phép gửi cho bên thứ ba.
    const eventId = saved.resubmitted
      ? null
      : await trackSharedEvent("application_submitted", { userId: viewer.id, path: "/app/ung-tuyen" });
    return { id: saved.id, eventId };
  } catch (e) {
    // Chưa nộp được thì không tính vào hạn mức ngày của người dùng
    await refundRateLimit(quotaKey, "day");
    throw e;
  }
}

const SUBMITTED_MESSAGE = "Đã nộp hồ sơ. Bạn theo dõi trạng thái ở mục Việc đã ứng tuyển.";

/**
 * Nộp một CV đã tạo cho nhà tuyển dụng của một tin. Nhận đối tượng `{ slug, cvId, message, consentShare, consentText }`.
 * Thứ tự: đăng nhập → dữ liệu hợp lệ + đã đồng ý → điều kiện chung → CV là của mình và đã xong → câu đồng ý khớp với
 * bản máy chủ dựng lại → nộp.
 */
export async function applyToJobAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const value = applyInputSchema.parse(input);
    const ctx = await openApplication(viewer, value.slug);

    // Chỉ CV của chính mình: CV của người khác báo cùng một lỗi để không lộ CV đó có tồn tại
    const cv = await db.cvDocument.findFirst({ where: { id: value.cvId, userId: viewer.id } });
    if (!cv) throw new ActionError("Không tìm thấy CV này.", { cvId: "Chọn một CV của bạn." });
    if (cv.status !== "READY")
      throw new ActionError("CV này chưa tạo xong nên chưa nộp được.", { cvId: "Chọn một CV đã sẵn sàng." });

    // Câu đồng ý do máy chủ dựng lại từ dữ liệu trong DB phải giống từng chữ câu ứng viên đã đọc, rồi mới băm làm bằng chứng
    const consentText = buildApplicationConsent({
      company: ctx.target.companyName,
      jobTitle: ctx.target.title,
      cvTitle: cv.title,
      retentionDays: ctx.cfg.retentionDays,
      questionCount: ctx.questions.length,
      viaPlatform: ctx.target.managed,
    });
    if (value.consentText !== consentText) throw new ActionError(APPLICATION_CONSENT_CHANGED_MESSAGE);
    const screening = readScreening(ctx, value.screening);
    const referral = await readReferral(ctx, value.referralText, value.inviteCode);

    return sendApplication(ctx, {
      inviteCode: value.inviteCode,
      message: value.message,
      consentText,
      screening,
      referral,
      build: async () => ({
        cvId: cv.id,
        cvTitle: cv.title,
        pdf: await renderPdf(cv),
        // Họ tên đúng như trên CV đã chọn (doanh nghiệp thấy cả trong PDF): để họ nhận ra hồ sơ trong danh sách
        applicantName: readContent(cv)?.profile.fullName.trim() || null,
        fromUpload: false,
      }),
    });
  }, SUBMITTED_MESSAGE);
}

/**
 * Nộp tệp PDF có sẵn. Nhận FormData `slug, message, consentShare="true", consentText, file`.
 * Cần công tắc `jobs.cvUploadEnabled` và Điều khoản + Chính sách bảo mật đã nói về tệp tải lên. Tệp được kiểm tra
 * (`readCvPdf`), lưu đúng byte gốc, không gửi cho AI.
 */
export async function applyWithFileAction(formData: FormData) {
  return runAction(async () => {
    const viewer = await assertUser();
    const text = (name: string) => String(formData.get(name) ?? "");
    const value = applyUploadSchema.parse({
      slug: text("slug"),
      // Gửi qua FormData thì xuống dòng thành CRLF
      message: text("message").replace(/\r/g, ""),
      consentShare: formData.get("consentShare") === "true",
      consentText: text("consentText"),
      screening: parseAnswers(text("screening")),
      referralText: text("referralText") || undefined,
      inviteCode: text("inviteCode") || undefined,
    });
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0)
      throw new ActionError("Bạn chọn tệp CV dạng PDF trước nhé.", { file: "Chọn một tệp PDF." });

    const ctx = await openApplication(viewer, value.slug);
    if (!ctx.cfg.cvUploadEnabled || !uploadDocsReady(ctx.docs))
      throw new ActionError("Hiện chưa nhận hồ sơ bằng tệp tải lên. Bạn nộp một CV đã tạo trên sharejob.vn nhé.");

    const fileName = uploadFileTitle(file.name);
    const consentText = buildUploadConsent({
      company: ctx.target.companyName,
      jobTitle: ctx.target.title,
      fileName,
      retentionDays: ctx.cfg.retentionDays,
      questionCount: ctx.questions.length,
      viaPlatform: ctx.target.managed,
    });
    if (value.consentText !== consentText) throw new ActionError(APPLICATION_CONSENT_CHANGED_MESSAGE);
    const screening = readScreening(ctx, value.screening);
    const referral = await readReferral(ctx, value.referralText, value.inviteCode);
    // Đọc PDF tốn CPU, tệp bị từ chối vẫn tính lượt nên không thể gửi tệp hỏng liên tục
    await assertFileReadQuota(viewer.id);

    return sendApplication(ctx, {
      inviteCode: value.inviteCode,
      message: value.message,
      consentText,
      screening,
      referral,
      build: async () => {
        const { bytes } = await readCvPdf(file);
        const profile = await getProfile(viewer.id);
        return {
          cvId: null,
          // Tên tệp thường chứa họ tên: lưu mã hoá (đọc bằng readCvTitle)
          cvTitle: encrypt(fileName),
          pdf: bytes,
          applicantName: profile?.fullName.trim() || viewer.name?.trim() || null,
          fromUpload: true,
        };
      },
    });
  }, SUBMITTED_MESSAGE);
}

/** Câu trả lời gửi qua FormData (JSON); chuỗi hỏng thì coi như chưa trả lời, schema kiểm tra tiếp. */
function parseAnswers(raw: string): unknown {
  if (!raw) return [];
  try {
    return JSON.parse(raw.length > 20_000 ? "[]" : raw);
  } catch {
    return [];
  }
}

/** Dựng PDF của CV giống hệt bản ứng viên tải về. Lỗi nào cũng thành thông báo tiếng Việt, không lộ chi tiết. */
async function renderPdf(cv: CvDocument): Promise<Buffer> {
  let pdf: Buffer;
  try {
    const html = await renderCvDocument(cv, { embedFonts: true });
    if (!html) throw new ActionError("Không hiển thị được CV này. Bạn mở CV kiểm tra lại rồi thử lần nữa nhé.");
    pdf = await htmlToPdf(html);
  } catch (e) {
    if (e instanceof ActionError) throw e;
    if (e instanceof PdfBusyError) throw new ActionError("Hệ thống đang tạo nhiều PDF. Bạn thử lại sau ít giây nhé.");
    // Chỉ ghi loại lỗi: thông điệp lỗi của trình duyệt có thể kèm nội dung trang (là nội dung CV)
    console.error("[jobapply] pdf", e instanceof Error ? e.name : typeof e);
    throw new ActionError("Không tạo được bản PDF của CV. Bạn thử lại sau ít phút nhé.");
  }
  if (pdf.length > APPLICATION_PDF_MAX_BYTES)
    throw new ActionError("CV này nặng quá nên chưa nộp được. Bạn thử bỏ ảnh chân dung hoặc chọn CV khác nhé.");
  return pdf;
}

/** Rút hồ sơ: xoá ngay bản PDF đã gửi và lời nhắn. Luôn dùng được, kể cả khi công tắc nhận hồ sơ đang tắt. */
export async function withdrawApplicationAction(id: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const applicationId = idSchema.parse(id);
    const { postingId, employerOpened } = await withdrawApplication(viewer.id, applicationId);
    await audit({
      actorId: viewer.id,
      action: "jobapply.withdraw",
      targetType: "jobApplication",
      targetId: applicationId,
      meta: { postingId },
    });
    // Doanh nghiệp đã mở xem hoặc tải CV thì nhắc họ xoá bản đã tải về hoặc lưu riêng (Điều khoản mục 4b.7)
    if (employerOpened) await notifyEmployerOfWithdrawal(postingId, applicationId);
    revalidatePath("/app/ung-tuyen");
    revalidatePath(`/app/tin-tuyen-dung/${postingId}/ho-so`);
  }, "Đã rút hồ sơ. Bản CV đã gửi được xoá.");
}
