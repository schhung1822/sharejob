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
  APPLY_BLOCK_MESSAGES,
  applyInputSchema,
  buildApplicationConsent,
  canApply,
} from "@/lib/job-application";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { htmlToPdf, PdfBusyError } from "@/server/cv/pdf";
import { readContent, renderCvDocument } from "@/server/cv/pipeline";
import { hashContent } from "@/server/legal";
import { hitRateLimit, refundRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { loadApplicationDocs } from "./docs";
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

/**
 * Nộp một CV đã tạo cho nhà tuyển dụng của một tin. Nhận đối tượng `{ slug, cvId, message, consentShare }`.
 * Thứ tự: đăng nhập → công tắc tổng → dữ liệu hợp lệ + đã đồng ý → tin còn nhận hồ sơ → Điều khoản và Chính sách bảo
 * mật đã công bố đủ mới → CV là của mình và đã xong → câu đồng ý khớp với bản máy chủ dựng lại → hạn mức ngày →
 * dựng PDF (TRƯỚC khi ghi DB, lỗi thì chưa lưu gì) → một giao dịch lưu hồ sơ + PDF + đồng ý (kèm mã băm câu đồng ý).
 */
export async function applyToJobAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cfg = await getSetting("jobs");
    if (!cfg.applicationsEnabled) throw new ActionError(APPLY_BLOCK_MESSAGES.disabled);
    const value = applyInputSchema.parse(input);

    const target = await getApplyTarget(value.slug);
    if (!target) throw new ActionError("Không tìm thấy tin tuyển dụng này.");
    const check = canApply({
      enabled: cfg.applicationsEnabled,
      posting: target,
      employerVerified: target.employerVerified,
      ownerStatus: target.ownerStatus,
      ownerId: target.ownerId,
      applicantId: viewer.id,
    });
    if (!check.ok) throw new ActionError(check.message);
    const existing = await getOwnApplicationFor(viewer.id, target.id);
    if (existing && existing.status !== "WITHDRAWN")
      throw new ActionError("Bạn đã nộp hồ sơ cho tin này rồi. Bạn xem trạng thái ở mục Việc đã ứng tuyển nhé.");

    // Chưa công bố Điều khoản và Chính sách bảo mật đủ mới (có phần hồ sơ ứng viên) thì chưa nhận hồ sơ, chưa ghi gì
    const docs = await loadApplicationDocs();
    if (!docs.ok) throw new ActionError(APPLICATION_DOCS_OUTDATED_MESSAGE);

    // Chỉ CV của chính mình: CV của người khác báo cùng một lỗi để không lộ CV đó có tồn tại
    const cv = await db.cvDocument.findFirst({ where: { id: value.cvId, userId: viewer.id } });
    if (!cv) throw new ActionError("Không tìm thấy CV này.", { cvId: "Chọn một CV của bạn." });
    if (cv.status !== "READY")
      throw new ActionError("CV này chưa tạo xong nên chưa nộp được.", { cvId: "Chọn một CV đã sẵn sàng." });

    // Câu đồng ý do máy chủ dựng lại từ dữ liệu trong DB phải giống từng chữ câu ứng viên đã đọc, rồi mới băm làm bằng chứng
    const consentText = buildApplicationConsent({
      company: target.companyName,
      jobTitle: target.title,
      cvTitle: cv.title,
      retentionDays: cfg.retentionDays,
    });
    if (value.consentText !== consentText) throw new ActionError(APPLICATION_CONSENT_CHANGED_MESSAGE);

    // Hạn mức: số hồ sơ đã nộp hôm nay (bền, lấy từ DB) và số lần dựng PDF hôm nay (bộ đếm nguyên tử, chặn bấm dồn dập)
    if ((await countApplicationsToday(viewer.id)) >= cfg.applicationMaxPerDay)
      throw new ActionError(DAILY_LIMIT_MESSAGE(cfg.applicationMaxPerDay));
    const quotaKey = `apply:${viewer.id}`;
    const quota = await hitRateLimit(quotaKey, "day", cfg.applicationMaxPerDay, { refundOnReject: true });
    if (!quota.ok) throw new ActionError(DAILY_LIMIT_MESSAGE(cfg.applicationMaxPerDay));

    try {
      const pdf = await renderPdf(cv);
      const saved = await saveApplication({
        userId: viewer.id,
        postingId: target.id,
        cvId: cv.id,
        cvTitle: cv.title,
        messageEnc: encryptOptional(value.message || null),
        // Họ tên đúng như trên CV đã chọn (doanh nghiệp thấy cả trong PDF): để họ nhận ra hồ sơ trong danh sách
        applicantNameEnc: encryptOptional(readContent(cv)?.profile.fullName.trim() || null),
        fileEnc: encrypt(pdf.toString("base64")),
        postingTitle: target.title,
        companyName: target.companyName,
        recipientId: target.ownerId,
        consentHash: hashContent(consentText),
        termsVersion: docs.termsVersion,
        privacyVersion: docs.privacyVersion,
        now: new Date(),
      });
      // Nhật ký chỉ có mã: không tên, email, tiêu đề CV hay lời nhắn
      await audit({
        actorId: viewer.id,
        action: saved.resubmitted ? "jobapply.resubmit" : "jobapply.submit",
        targetType: "jobApplication",
        targetId: saved.id,
        meta: { postingId: target.id },
      });
      revalidatePath("/app/ung-tuyen");
      // Báo người đăng có hồ sơ mới (gộp theo giờ, không kèm thông tin ứng viên). Lỗi gửi không làm hỏng việc nộp.
      await notifyEmployerOfApplication(target.id);
      return { id: saved.id };
    } catch (e) {
      // Chưa nộp được thì không tính vào hạn mức ngày của người dùng
      await refundRateLimit(quotaKey, "day");
      throw e;
    }
  }, "Đã nộp hồ sơ. Bạn theo dõi trạng thái ở mục Việc đã ứng tuyển.");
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
    if (employerOpened) await notifyEmployerOfWithdrawal(postingId);
    revalidatePath("/app/ung-tuyen");
    revalidatePath(`/app/tin-tuyen-dung/${postingId}/ho-so`);
  }, "Đã rút hồ sơ. Bản CV đã gửi được xoá.");
}
