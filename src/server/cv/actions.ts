"use server";

import { z } from "zod";
import { ID_NUMBER_MESSAGE, containsIdNumber, findIdNumberPath } from "@/lib/sensitive-id";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { encryptJson } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { assertUser } from "@/server/auth/session";
import { enqueue } from "@/server/queue";
import { getProfile } from "@/server/profile/repo";
import { getJobBySlug } from "@/server/jobboard";
import { jdAnalysisSchema } from "@/server/ai/schemas";
import { consumeBuildQuota, createCvFromJd, readOriginalContent, renderCvDocument } from "./pipeline";
import { extractJdText } from "./jd-extract";
import { ocrJdImages } from "./jd-ocr";
import { clampDesign, getTemplate } from "./templates-repo";
import { isSafeAccent } from "./validator";
import { cvContentSchema, cvDesignStateSchema } from "./types";
import { trackServerEvent } from "@/server/tracking/server-events";

const id = z.string().min(10).max(40);

async function ownCv(userId: string, cvId: string) {
  const cv = await db.cvDocument.findUnique({ where: { id: id.parse(cvId) } });
  if (!cv || cv.userId !== userId) throw new ActionError("Không tìm thấy CV.");
  return cv;
}

export async function createCvAction(formData: FormData) {
  return runAction(async () => {
    const viewer = await assertUser();
    const file = formData.get("file");
    const text = String(formData.get("jd") ?? "");
    let jd = text;
    // origin=image: văn bản trong ô là kết quả OCR từ ảnh (ứng viên đã xem/sửa trước khi gửi)
    let source: "paste" | "file" | "image" = formData.get("origin") === "image" ? "image" : "paste";
    if (file instanceof File && file.size > 0) {
      jd = await extractJdText(file);
      source = "file";
    }
    // Liên kết với tin chỉ khi JD gửi bằng ô chữ (đã điền sẵn từ tin) và tin đó còn hiển thị
    const wanted = String(formData.get("viec") ?? "");
    const job = source !== "file" && /^[a-z0-9-]{1,140}$/.test(wanted) ? await getJobBySlug(wanted) : null;
    // Mẫu chọn từ thư viện mẫu (?mau=): chỉ nhận mẫu đang bật, mẫu lạ hoặc đã tắt thì để hệ thống gợi ý như thường
    const wantedTemplate = String(formData.get("mau") ?? "");
    const picked = id.safeParse(wantedTemplate).success ? await getTemplate(wantedTemplate) : null;
    const cvId = await createCvFromJd(viewer.id, jd, source, job?.slug ?? null, picked?.isActive ? picked.id : null);
    const eventId = await trackServerEvent("jd_submitted", { userId: viewer.id, props: { source } });
    revalidatePath("/app", "layout");
    return { id: cvId, eventId };
  });
}

// Giới hạn OCR theo người dùng (tốn CPU): 30 ảnh / 10 phút / tiến trình
const ocrUsage = new Map<string, number[]>();
function ocrQuota(userId: string, n: number) {
  const now = Date.now();
  const recent = (ocrUsage.get(userId) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length + n > 30) throw new ActionError("Bạn tải ảnh hơi nhiều. Thử lại sau vài phút nhé.");
  ocrUsage.set(userId, [...recent, ...Array(n).fill(now)]);
  if (ocrUsage.size > 5000) ocrUsage.clear();
}

/**
 * Ảnh JD → văn bản (OCR trên máy chủ). Chỉ trả văn bản để ứng viên xem/sửa trong ô JD;
 * ảnh không được lưu và không gửi lên AI.
 */
export async function ocrJdAction(formData: FormData) {
  return runAction(async () => {
    const viewer = await assertUser();
    const files = formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
    ocrQuota(viewer.id, files.length);
    return ocrJdImages(files);
  });
}

export async function getCvStatusAction(cvId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cv = await ownCv(viewer.id, cvId);
    return { status: cv.status, error: cv.error };
  });
}

const chooseSchema = z.object({ cvId: id, templateId: id, accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/) });

export async function chooseTemplateAction(input: z.input<typeof chooseSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const data = chooseSchema.parse(input);
    const cv = await ownCv(viewer.id, data.cvId);
    if (cv.status === "ANALYZING" || cv.status === "BUILDING")
      throw new ActionError("CV đang được xử lý. Bạn chờ chút nhé.");
    const tpl = await getTemplate(data.templateId);
    if (!tpl || !tpl.isActive) throw new ActionError("Mẫu CV không còn khả dụng.");
    const analysis = jdAnalysisSchema.safeParse(cv.analysis);
    const suggested = analysis.success ? analysis.data.designSuggestion.accentColor : null;
    const color = data.accentColor.toLowerCase();
    const allowed =
      tpl.tokens.palette.map((c) => c.toLowerCase()).includes(color) || (color === suggested && isSafeAccent(color));
    if (!allowed) throw new ActionError("Màu này không nằm trong bảng màu an toàn của mẫu.");
    const prev = cvDesignStateSchema.partial().safeParse(cv.design);
    const design = clampDesign(tpl, { ...(prev.success ? prev.data : {}), accentColor: color });
    await db.cvDocument.update({ where: { id: cv.id }, data: { templateId: tpl.id, design: design as object } });
    return { ok: true };
  });
}

export async function buildCvAction(cvId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cv = await ownCv(viewer.id, cvId);
    if (!jdAnalysisSchema.safeParse(cv.analysis).success) throw new ActionError("JD chưa được phân tích xong.");
    if (cv.status === "BUILDING" || cv.status === "ANALYZING") return { status: cv.status };
    const profile = await getProfile(viewer.id);
    if (!profile?.isComplete) throw new ActionError("Bạn cần hoàn thiện hồ sơ trước khi tạo CV.");
    await consumeBuildQuota(viewer.id);
    // Chuyển trạng thái có điều kiện: bấm 2 lần / 2 tab cùng lúc chỉ đưa 1 job vào hàng đợi
    const claimed = await db.cvDocument.updateMany({
      where: { id: cv.id, status: { notIn: ["BUILDING", "ANALYZING"] } },
      data: { status: "BUILDING", error: null },
    });
    if (claimed.count === 1) await enqueue("cv.build", { cvId: cv.id });
    return { status: "BUILDING" as const };
  });
}

export async function retryCvAction(cvId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cv = await ownCv(viewer.id, cvId);
    // Đang xử lý: không đưa thêm job (tránh gọi AI trùng); đã xong: không tạo lại (sẽ xoá bản sửa tay)
    if (cv.status === "ANALYZING" || cv.status === "BUILDING") return { status: cv.status };
    if (cv.status === "READY") throw new ActionError("CV đã tạo xong.");
    const analysed = jdAnalysisSchema.safeParse(cv.analysis).success;
    await consumeBuildQuota(viewer.id);
    const next = analysed ? ("BUILDING" as const) : ("ANALYZING" as const);
    const claimed = await db.cvDocument.updateMany({
      where: { id: cv.id, status: cv.status },
      data: { status: next, error: null },
    });
    if (claimed.count === 1) await enqueue(analysed ? "cv.build" : "cv.analyze", { cvId: cv.id });
    return { status: next };
  });
}

const previewSchema = z.object({
  cvId: id,
  variables: z.boolean().default(false),
  summaryIndex: z.number().int().min(0).max(2).optional(),
  design: cvDesignStateSchema.partial().optional(),
});

export async function previewHtmlAction(input: z.input<typeof previewSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const data = previewSchema.parse(input);
    const cv = await ownCv(viewer.id, data.cvId);
    if (cv.status !== "READY") throw new ActionError("CV chưa sẵn sàng.");
    const tpl = await getTemplate(cv.templateId);
    if (!tpl) throw new ActionError("Mẫu CV không còn khả dụng.");
    const current = cvDesignStateSchema.partial().parse(cv.design ?? {});
    const design = clampDesign(tpl, { ...current, ...(data.design ?? {}) });
    const html = await renderCvDocument(cv, { variables: data.variables, design, summaryIndex: data.summaryIndex });
    if (!html) throw new ActionError("Không hiển thị được CV.");
    return { html };
  });
}

const settingsSchema = z.object({
  cvId: id,
  summaryIndex: z.number().int().min(0).max(2).optional(),
  design: cvDesignStateSchema.partial().optional(),
  title: z
    .string()
    .trim()
    .min(1)
    .max(140)
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE)
    .optional(),
});

export async function updateCvSettingsAction(input: z.input<typeof settingsSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const data = settingsSchema.parse(input);
    const cv = await ownCv(viewer.id, data.cvId);
    const tpl = await getTemplate(cv.templateId);
    const update: Record<string, unknown> = {};
    if (data.summaryIndex !== undefined) update.summaryIndex = data.summaryIndex;
    if (data.title) update.title = data.title;
    if (data.design && tpl) {
      if (data.design.accentColor && !isSafeAccent(data.design.accentColor))
        throw new ActionError("Màu này chưa đủ tương phản để CV dễ đọc.");
      const current = cvDesignStateSchema.partial().parse(cv.design ?? {});
      update.design = clampDesign(tpl, { ...current, ...data.design });
    }
    await db.cvDocument.update({ where: { id: cv.id }, data: update });
    revalidatePath(`/app/cv/${cv.id}`);
    return { ok: true };
  }, "Đã lưu.");
}

const contentInput = z.object({ cvId: id, content: cvContentSchema });

export async function saveCvContentAction(input: z.input<typeof contentInput>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const data = contentInput.parse(input);
    const cv = await ownCv(viewer.id, data.cvId);
    if (cv.status !== "READY") throw new ActionError("CV chưa sẵn sàng.");
    const idHit = findIdNumberPath(data.content, new Set(["avatar"]));
    if (idHit !== null) throw new ActionError(ID_NUMBER_MESSAGE, { [idHit]: ID_NUMBER_MESSAGE });
    // Ảnh đại diện chỉ được giữ nguyên (ảnh đã nén ở máy chủ) hoặc bỏ đi - không nhận URL/chuỗi tuỳ ý
    // (sẽ nằm trong <img src> khi xem trước và khi Chromium render PDF).
    const avatar = data.content.profile.avatar;
    if (avatar && avatar !== readOriginalContent(cv)?.profile.avatar)
      throw new ActionError("Ảnh đại diện không hợp lệ. Bạn đổi ảnh trong Hồ sơ nhé.");
    await db.cvDocument.update({ where: { id: cv.id }, data: { overridesEnc: encryptJson(data.content) } });
    revalidatePath(`/app/cv/${cv.id}`);
    return { ok: true };
  }, "Đã lưu chỉnh sửa.");
}

export async function resetCvContentAction(cvId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cv = await ownCv(viewer.id, cvId);
    await db.cvDocument.update({ where: { id: cv.id }, data: { overridesEnc: null } });
    revalidatePath(`/app/cv/${cv.id}`);
    return { ok: true };
  }, "Đã khôi phục nội dung gốc.");
}

export async function deleteCvAction(cvId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cv = await ownCv(viewer.id, cvId);
    await db.$transaction(async (tx) => {
      await tx.cvDocument.delete({ where: { id: cv.id } });
      const others = await tx.cvDocument.count({ where: { jdId: cv.jdId } });
      if (others === 0) await tx.jobDescription.delete({ where: { id: cv.jdId } });
    });
    revalidatePath("/app", "layout");
    return { ok: true };
  }, "Đã xoá CV.");
}

const feedbackSchema = z.object({
  cvId: id,
  message: z
    .string()
    .trim()
    .min(5, "Bạn mô tả ngắn vấn đề nhé")
    .max(1000)
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE),
});

export async function reportContentAction(input: z.input<typeof feedbackSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const data = feedbackSchema.parse(input);
    const cv = await ownCv(viewer.id, data.cvId);
    const recent = await db.contentFeedback.count({
      where: { userId: viewer.id, createdAt: { gte: new Date(Date.now() - 3600_000) } },
    });
    if (recent >= 10) throw new ActionError("Bạn đã gửi nhiều phản hồi. Thử lại sau ít phút nhé.");
    await db.contentFeedback.create({ data: { userId: viewer.id, cvDocumentId: cv.id, message: data.message } });
    return { ok: true };
  }, "Cảm ơn bạn - chúng tôi đã nhận phản hồi.");
}
