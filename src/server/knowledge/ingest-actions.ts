"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { redact, redactText } from "@/lib/redact";
import { ActionError, runAction } from "@/lib/action";
import { formatDate, formatNumber } from "@/lib/format";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { enqueue } from "@/server/queue";
import { getSetting } from "@/server/settings";
import { extractJdText } from "@/server/cv/jd-extract";
import { MAX_JD_IMAGES, ocrJdImages } from "@/server/cv/jd-ocr";
import { KNOWLEDGE_ENTITY_TYPES, type KnowledgeEntityType } from "./schema";
import { isCompanyContent, publishGate } from "./write";
import { approveKnowledgeDraft, draftFreeWhere, EXTRACT_STALE_MS, type ApproveResult } from "./ingest";
import {
  CANDIDATE_CV_MESSAGE,
  MIN_SOURCE_CHARS,
  SOURCE_KINDS,
  cleanSourceUrl,
  isPersonalProfileUrl,
  looksLikeCandidateCv,
  parseDraftPayload,
  sortForApproval,
  urlHostname,
} from "./ingest-match";

/**
 * Server action Admin › Nhập liệu bằng AI (quyền `knowledge.manage`).
 * Logic nằm ở `ingest.ts` (job + duyệt) và `write.ts` (ghi kho tri thức, quy tắc xuất bản).
 */

const id = z.string().min(1).max(40);

function done(sourceId?: string) {
  // Layout admin đếm bản nháp chờ duyệt (badge menu) → làm mới toàn bộ khu admin.
  revalidatePath("/admin", "layout");
  if (sourceId) revalidatePath(`/admin/tri-thuc/nhap-lieu/${sourceId}`);
}

/* ---------------- Gửi nguồn ---------------- */

const optId = z
  .string()
  .max(40)
  .optional()
  .transform((v) => v || null);

const sourceInput = z.object({
  title: z.string().trim().max(160, "Tiêu đề tối đa 160 ký tự").optional().default(""),
  kind: z.enum(["text", "file", "image"]),
  text: z.string().max(400_000).optional().default(""),
  sourceUrl: z
    .string()
    .trim()
    .max(500, "Link tối đa 500 ký tự")
    .optional()
    .default("")
    .refine((v) => !v || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v), "Link chưa đúng định dạng (https://...)"),
  sourceKind: z.enum(SOURCE_KINDS, { message: "Chọn loại nguồn" }),
  rightsConfirmed: z.literal(true, { message: "Bạn cần xác nhận quyền sử dụng nguồn" }),
  fieldId: optId,
  roleId: optId,
  companyId: optId,
  provinceId: optId,
  types: z.array(z.enum(KNOWLEDGE_ENTITY_TYPES)).max(4).default([]),
  note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự").optional().default(""),
});

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s);

export async function submitKnowledgeSource(fd: FormData) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const cfg = await getSetting("knowledge");
    const d = sourceInput.parse({
      title: fd.get("title") ?? undefined,
      kind: fd.get("kind"),
      text: fd.get("text") ?? undefined,
      sourceUrl: fd.get("sourceUrl") ?? undefined,
      sourceKind: fd.get("sourceKind"),
      rightsConfirmed: fd.get("rightsConfirmed") === "true",
      fieldId: fd.get("fieldId") ?? undefined,
      roleId: fd.get("roleId") ?? undefined,
      companyId: fd.get("companyId") ?? undefined,
      provinceId: fd.get("provinceId") ?? undefined,
      types: fd.getAll("types").map(String),
      note: fd.get("note") ?? undefined,
    });

    if (d.sourceUrl && isPersonalProfileUrl(d.sourceUrl))
      throw new ActionError(
        "Link trỏ tới trang hoặc tài liệu cá nhân. Bạn dùng link trang tuyển dụng hoặc bài viết công khai.",
        { sourceUrl: "Không dùng link trang cá nhân" },
      );
    const sourceUrl = d.sourceUrl ? cleanSourceUrl(d.sourceUrl) : "";

    let text = d.text;
    let fileName: string | null = null;
    if (d.kind === "file") {
      const file = fd.get("file");
      if (!(file instanceof File) || file.size === 0)
        throw new ActionError("Bạn chọn file nguồn.", { file: "Chọn file" });
      fileName = file.name.slice(0, 200);
      try {
        text = await extractJdText(file);
      } catch (e) {
        if (e instanceof ActionError)
          throw new ActionError(e.message.replace(/JD/g, "nguồn"), { file: "Không đọc được file" });
        throw e;
      }
    }
    text = text.replace(/\r/g, "").trim();
    if (text.length < MIN_SOURCE_CHARS)
      throw new ActionError(`Nguồn quá ngắn - cần ít nhất ${MIN_SOURCE_CHARS} ký tự.`, { text: "Nguồn quá ngắn" });
    if (text.length > cfg.maxRawChars)
      throw new ActionError(
        `Nguồn dài ${formatNumber(text.length)} ký tự, tối đa ${formatNumber(cfg.maxRawChars)}. Bạn chia thành nhiều nguồn nhỏ hơn.`,
        { text: "Nguồn quá dài" },
      );

    // Che thông tin liên hệ / số giấy tờ TRƯỚC khi lưu (nguồn chỉ lưu bản đã che).
    const red = redact(text);
    // Không nhận CV / hồ sơ cá nhân của ứng viên làm nguồn (CLAUDE.md §0).
    if (looksLikeCandidateCv(red.text) || looksLikeCandidateCv(text)) {
      await audit({
        actorId: admin.id,
        action: "knowledge.source.blocked",
        targetType: "knowledge_source",
        meta: { reason: "candidate_cv", kind: d.kind },
      });
      throw new ActionError(CANDIDATE_CV_MESSAGE, { text: "Nội dung giống CV/hồ sơ cá nhân" });
    }
    // Tiêu đề không lấy từ nội dung (có thể chứa họ tên): tên file → tên miền link → "Nguồn <ngày>".
    const title = clip(
      d.title || fileName || (sourceUrl ? urlHostname(sourceUrl) : null) || `Nguồn ${formatDate(new Date())}`,
      160,
    );
    const hint = {
      fieldId: d.fieldId,
      roleId: d.roleId,
      companyId: d.companyId,
      provinceId: d.provinceId,
      types: d.types,
      note: d.note ? redactText(d.note) : null,
    };
    const source = await db.knowledgeSource.create({
      data: {
        title: redactText(title),
        kind: d.kind,
        fileName: fileName ? redactText(fileName) : null,
        sourceUrl: sourceUrl || null,
        sourceKind: d.sourceKind,
        rightsConfirmed: true,
        rawText: red.text,
        hint: hint as Prisma.InputJsonValue,
        createdBy: admin.id,
      },
      select: { id: true },
    });
    await audit({
      actorId: admin.id,
      action: "knowledge.source.create",
      targetType: "knowledge_source",
      targetId: source.id,
      meta: {
        kind: d.kind,
        sourceKind: d.sourceKind,
        chars: red.text.length,
        redactions: red.count,
        rightsConfirmed: true,
      },
    });
    await enqueue("knowledge.extract", { sourceId: source.id });
    done();
    return { id: source.id, redactions: red.count };
  }, "Đã gửi nguồn. AI đang đọc và tạo bản nháp.");
}

/** Ảnh → văn bản (OCR trên máy chủ, không gọi AI). Ảnh không được lưu. */
export async function ocrKnowledgeImages(fd: FormData) {
  return runAction(async () => {
    await assertAdmin("knowledge.manage");
    const files = fd.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length > MAX_JD_IMAGES) throw new ActionError(`Tối đa ${MAX_JD_IMAGES} ảnh mỗi lần.`);
    return ocrJdImages(files);
  });
}

/* ---------------- Duyệt / từ chối ---------------- */

const approveInput = z.object({
  id,
  /** Dữ liệu dạng form admin đã sửa (write.ts parse lại bằng schema tương ứng). */
  data: z.record(z.string(), z.unknown()).optional(),
  publish: z.boolean(),
  withDeps: z.boolean().default(true),
  attest: z.boolean().optional(),
});

async function auditApproval(actorId: string, r: ApproveResult, publish: boolean, attest: boolean | undefined) {
  for (const dep of r.deps) {
    await audit({
      actorId,
      action: `knowledge.${dep.type}.create`,
      targetType: `knowledge_${dep.type}`,
      targetId: dep.id,
      meta: { status: dep.status, draftId: dep.draftId, viaDependency: true },
    });
  }
  await audit({
    actorId,
    action: `knowledge.${r.type}.${r.action}`,
    targetType: `knowledge_${r.type}`,
    targetId: r.id,
    meta: { status: publish ? "PUBLISHED" : "DRAFT", draftId: r.draftId, ...(attest ? { attested: true } : {}) },
  });
  await audit({
    actorId,
    action: "knowledge.draft.approve",
    targetType: "knowledge_draft",
    targetId: r.draftId,
    meta: { resultId: r.id, publish, deps: r.deps.length },
  });
}

export async function approveDraft(input: z.input<typeof approveInput>) {
  return runAction(
    async () => {
      const admin = await assertAdmin("knowledge.manage");
      const d = approveInput.parse(input);
      const draft = await db.knowledgeDraft.findUnique({ where: { id: d.id }, select: { sourceId: true } });
      if (!draft) throw new ActionError("Bản nháp không còn tồn tại.");
      const r = await approveKnowledgeDraft(d.id, {
        data: d.data,
        publish: d.publish,
        actorId: admin.id,
        withDeps: d.withDeps,
        gate: publishGate(admin.admin.role, d.attest),
      });
      await auditApproval(admin.id, r, d.publish, d.attest);
      done(draft.sourceId);
      return { id: r.id, deps: r.deps.length };
    },
    input?.publish ? "Đã duyệt và xuất bản." : "Đã duyệt vào kho tri thức, chưa xuất bản.",
  );
}

const rejectInput = z.object({ id, note: z.string().trim().max(300, "Lý do tối đa 300 ký tự").optional() });

export async function rejectDraft(input: z.input<typeof rejectInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const d = rejectInput.parse(input);
    const draft = await db.knowledgeDraft.findUnique({ where: { id: d.id }, select: { sourceId: true, status: true } });
    if (!draft) throw new ActionError("Bản nháp không còn tồn tại.");
    if (draft.status !== "PENDING") throw new ActionError("Bản nháp này đã được xử lý.");
    // Có điều kiện: không ghi đè bản nháp vừa được duyệt / đang được duyệt song song.
    const r = await db.knowledgeDraft.updateMany({
      where: { id: d.id, ...draftFreeWhere(new Date()) },
      data: {
        status: "REJECTED",
        reviewedBy: admin.id,
        reviewedAt: new Date(),
        note: d.note ? redactText(d.note) : null,
      },
    });
    if (r.count === 0) throw new ActionError("Bản nháp vừa được xử lý hoặc đang được duyệt. Bạn tải lại trang.");
    await audit({ actorId: admin.id, action: "knowledge.draft.reject", targetType: "knowledge_draft", targetId: d.id });
    done(draft.sourceId);
  }, "Đã từ chối bản nháp.");
}

const approveAllInput = z.object({ sourceId: id, publish: z.boolean(), attest: z.boolean().optional() });

/**
 * Duyệt mọi bản nháp chờ của 1 nguồn theo thứ tự phụ thuộc (vị trí, công ty → tiêu chí, bố cục).
 * Nội dung về công ty chỉ được xuất bản khi có quyền + ô xác nhận; nếu không, lưu ở dạng bản nháp.
 * Bản nháp lỗi (thiếu ngành, trùng...) được bỏ qua và báo lại.
 */
export async function approveAll(input: z.input<typeof approveAllInput>) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const d = approveAllInput.parse(input);
    const gate = publishGate(admin.admin.role, d.attest);
    const companyOk = gate.canPublishCompany && gate.attested;
    const drafts = await db.knowledgeDraft.findMany({
      where: { sourceId: d.sourceId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: { id: true, entityType: true, title: true, data: true },
    });
    if (!drafts.length) throw new ActionError("Không còn bản nháp nào chờ duyệt.");
    let approved = 0;
    let keptDraft = 0;
    const failed: Array<{ id: string; title: string; error: string }> = [];
    for (const dr of sortForApproval(drafts)) {
      // Có thể đã được duyệt kèm ở vòng trước.
      const fresh = await db.knowledgeDraft.findUnique({ where: { id: dr.id }, select: { status: true } });
      if (fresh?.status !== "PENDING") continue;
      const type = dr.entityType as KnowledgeEntityType;
      const payload = parseDraftPayload(dr.data);
      // Tiêu chí trỏ tới công ty mới trong lô cũng là nội dung về công ty (companyId được điền khi duyệt).
      const company = isCompanyContent(type, payload.entity) || (type === "criteria" && Boolean(payload.refs?.company));
      const publish = d.publish && (!company || companyOk);
      try {
        const r = await approveKnowledgeDraft(dr.id, { publish, actorId: admin.id, withDeps: true, gate });
        await auditApproval(admin.id, r, publish, company && publish ? d.attest : undefined);
        approved += 1 + r.deps.length;
        if (d.publish && !publish) keptDraft++;
      } catch (e) {
        failed.push({
          id: dr.id,
          title: dr.title,
          error:
            e instanceof ActionError
              ? e.message
              : e instanceof z.ZodError
                ? "Dữ liệu chưa hợp lệ - bạn mở bản nháp để sửa."
                : "Có lỗi khi lưu.",
        });
      }
    }
    await audit({
      actorId: admin.id,
      action: "knowledge.source.approveAll",
      targetType: "knowledge_source",
      targetId: d.sourceId,
      meta: { approved, failed: failed.length, publish: d.publish, keptDraft },
    });
    done(d.sourceId);
    return { approved, failed, keptDraft };
  });
}

/* ---------------- Nguồn: chạy lại / xoá ---------------- */

export async function retrySource(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const sourceId = id.parse(input?.id);
    const s = await db.knowledgeSource.findUnique({
      where: { id: sourceId },
      select: { status: true, rawText: true, createdAt: true, processedAt: true },
    });
    if (!s) throw new ActionError("Nguồn không còn tồn tại.");
    if (!s.rawText.trim())
      throw new ActionError("Văn bản nguồn đã được xoá theo thời hạn lưu trữ. Bạn thêm lại nguồn.");
    // Đổi trạng thái có điều kiện (nguyên tử): đang xử lý và chưa quá hạn → không chạy lại.
    const stale = new Date(Date.now() - EXTRACT_STALE_MS);
    const r = await db.knowledgeSource.updateMany({
      where: {
        id: sourceId,
        OR: [
          { status: { in: ["DONE", "FAILED"] } },
          {
            status: { in: ["PENDING", "PROCESSING"] },
            OR: [{ processedAt: { lt: stale } }, { processedAt: null, createdAt: { lt: stale } }],
          },
        ],
      },
      data: { status: "PENDING", error: null },
    });
    if (r.count === 0) throw new ActionError("Nguồn đang được xử lý. Bạn đợi thêm ít phút.");
    await enqueue("knowledge.extract", { sourceId });
    await audit({
      actorId: admin.id,
      action: "knowledge.source.retry",
      targetType: "knowledge_source",
      targetId: sourceId,
    });
    done(sourceId);
  }, "Đã gửi lại cho AI xử lý.");
}

export async function deleteSource(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const sourceId = id.parse(input?.id);
    const counts = await db.knowledgeDraft.groupBy({ by: ["status"], where: { sourceId }, _count: true });
    // Bản nháp bị xoá theo nguồn (cascade); mục đã duyệt vào kho tri thức vẫn giữ nguyên.
    await db.knowledgeSource.delete({ where: { id: sourceId } }).catch(() => {
      throw new ActionError("Nguồn không còn tồn tại.");
    });
    await audit({
      actorId: admin.id,
      action: "knowledge.source.delete",
      targetType: "knowledge_source",
      targetId: sourceId,
      meta: Object.fromEntries(counts.map((c) => [c.status.toLowerCase(), c._count])),
    });
    done();
  }, "Đã xoá nguồn.");
}
