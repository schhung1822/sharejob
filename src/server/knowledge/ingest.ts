import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { redactText } from "@/lib/redact";
import { ActionError } from "@/lib/action";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { AllProvidersFailed, callAi } from "@/server/ai/router";
import { buildAiSafeInput } from "@/server/ai/safe-input";
import { fillPrompt, getActivePrompt } from "@/server/ai/prompts";
import { knowledgeExtractSchema } from "@/server/ai/schemas";
import { KNOWLEDGE_ENTITY_LABELS, KNOWLEDGE_ENTITY_TYPES, type KnowledgeEntityType } from "./schema";
import {
  findExistingEntity,
  isCompanyContent,
  readEntityForEdit,
  saveKnowledgeEntity,
  type PublishGate,
} from "./write";
import {
  CANDIDATE_CV_MESSAGE,
  hasPersonalData,
  hintText,
  looksLikeCandidateCv,
  mergeForUpdate,
  parseDraftPayload,
  planDrafts,
  sortForApproval,
  taxonomyText,
  type DraftPayload,
  type SourceHint,
  type Taxonomy,
} from "./ingest-match";

/**
 * Nhập liệu tri thức bằng AI (docs/mcp.md §7):
 *   KnowledgeSource (rawText đã che) ─► extractKnowledgeJob ─► AI (prompt knowledge_extract) ─► KnowledgeDraft
 *   ─► admin duyệt (approveKnowledgeDraft) ─► write.ts ─► JobRole / Company / HiringCriteria / CvGuideline.
 *
 * AI CHỈ nhận: văn bản nguồn đã che thông tin liên hệ + tên/slug ngành, vị trí, công ty, tỉnh/thành có sẵn + gợi ý của
 * biên tập viên. Không có dữ liệu ứng viên.
 */

/* ---------------- Gợi ý & kết quả lưu trong KnowledgeSource.hint ---------------- */

export type SourceResult = { notes: string; provider: string; drafts: number; autoPublished: number };
export type StoredHint = SourceHint & { result?: SourceResult };

export function parseHint(v: unknown): StoredHint {
  const d = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const s = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : null);
  const r = d.result && typeof d.result === "object" ? (d.result as Record<string, unknown>) : null;
  return {
    fieldId: s(d.fieldId),
    roleId: s(d.roleId),
    companyId: s(d.companyId),
    provinceId: s(d.provinceId),
    note: s(d.note),
    types: Array.isArray(d.types)
      ? d.types.filter((t): t is KnowledgeEntityType =>
          (KNOWLEDGE_ENTITY_TYPES as readonly string[]).includes(String(t)),
        )
      : [],
    result: r
      ? {
          notes: typeof r.notes === "string" ? r.notes : "",
          provider: typeof r.provider === "string" ? r.provider : "",
          drafts: Number(r.drafts) || 0,
          autoPublished: Number(r.autoPublished) || 0,
        }
      : undefined,
  };
}

async function loadTaxonomy(): Promise<Taxonomy> {
  const [fields, roles, companies, provinces] = await Promise.all([
    db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true },
    }),
    db.jobRole.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { name: "asc" },
      select: { id: true, slug: true, name: true, aliases: true, fieldId: true },
    }),
    db.company.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { name: "asc" },
      select: { id: true, slug: true, name: true, aliases: true, fieldId: true },
    }),
    db.province.findMany({
      where: { isActive: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, slug: true, name: true, aliases: true, isRemote: true },
    }),
  ]);
  return { fields, roles, companies, provinces };
}

/** Thông điệp lỗi an toàn (tiếng Việt, đã che) cho cột `error`. */
function failureMessage(e: unknown): string {
  if (e instanceof AllProvidersFailed) {
    return e.attempts.length
      ? `AI đang bận hoặc lỗi ở mọi nhà cung cấp (${e.attempts.map((a) => `${a.provider}: ${a.kind}`).join(", ")}). Bạn chạy lại sau ít phút.`
      : "Chưa có nhà cung cấp AI nào đang bật. Bạn bật ở Admin › Nhà cung cấp AI rồi chạy lại.";
  }
  if (e instanceof Error && e.message.startsWith("AiSafeInput"))
    return "Nguồn còn thông tin liên hệ chưa che được. Bạn xoá email, số điện thoại khỏi nguồn rồi thêm lại.";
  if (e instanceof ActionError) return e.message;
  return "Có lỗi khi xử lý nguồn. Bạn bấm Chạy lại; nếu vẫn lỗi, kiểm tra Nhật ký AI.";
}

/* ---------------- Job knowledge.extract ---------------- */

/** Nguồn ở trạng thái Đang xử lý quá lâu (job chết giữa chừng) → được nhận lại / chạy lại. */
export const EXTRACT_STALE_MS = 10 * 60_000;

/**
 * Đọc nguồn → AI → tạo bản nháp. Không ném lỗi ra ngoài (tránh BullMQ thử lại vô hạn):
 * lỗi được ghi vào nguồn (FAILED + thông điệp an toàn) để admin bấm "Chạy lại".
 */
export async function extractKnowledgeJob(sourceId: string): Promise<void> {
  // Nhận việc nguyên tử: job trùng (bấm Chạy lại 2 lần, BullMQ chạy lại job "stalled") không chạy song song
  // → không gọi AI 2 lần, không tự xuất bản trùng. `processedAt` của nguồn PROCESSING = lúc bắt đầu xử lý.
  const now = new Date();
  const claimed = await db.knowledgeSource.updateMany({
    where: {
      id: sourceId,
      OR: [
        { status: "PENDING" },
        {
          status: "PROCESSING",
          OR: [{ processedAt: null }, { processedAt: { lt: new Date(now.getTime() - EXTRACT_STALE_MS) } }],
        },
      ],
    },
    data: { status: "PROCESSING", error: null, processedAt: now },
  });
  if (claimed.count === 0) return;
  const source = await db.knowledgeSource.findUnique({ where: { id: sourceId } });
  if (!source) return;

  const hint = parseHint(source.hint);
  try {
    const [cfg, tax, prompt] = await Promise.all([
      getSetting("knowledge"),
      loadTaxonomy(),
      getActivePrompt("knowledge_extract"),
    ]);
    // Che lần nữa (phòng khi quy tắc che được bổ sung sau lúc lưu) + giới hạn độ dài.
    const text = redactText(source.rawText).slice(0, cfg.maxRawChars);
    // Lớp chặn thứ 2 (nguồn cũ / chạy lại): không gửi CV / hồ sơ cá nhân lên AI.
    if (looksLikeCandidateCv(text)) throw new ActionError(CANDIDATE_CV_MESSAGE);
    const input = buildAiSafeInput({
      task: "knowledge_extract",
      system: prompt.system,
      user: fillPrompt(prompt.content, { source: text, taxonomy: taxonomyText(tax), hint: hintText(hint, tax) }),
    });
    const { data, provider } = await callAi(input, knowledgeExtractSchema);

    const planned = planDrafts(data, { ...tax, hint, source: { title: source.title, url: source.sourceUrl } });

    // Khớp bản có sẵn → hành động Cập nhật + gộp dữ liệu (không ghi đè mất nội dung cũ).
    const rows = await Promise.all(
      planned.map(async (p) => {
        let entity = p.payload.entity;
        let targetId: string | null = null;
        if (p.entityType === "role" || p.entityType === "company") {
          targetId = p.matchId ?? (await findExistingEntity(p.entityType, entity))?.id ?? null;
        } else if (!p.payload.refs) {
          targetId = (await findExistingEntity(p.entityType, entity))?.id ?? null;
        }
        if (targetId) {
          try {
            const existing = (await readEntityForEdit(p.entityType, targetId)) as Record<string, unknown>;
            entity = mergeForUpdate(p.entityType, existing, entity);
          } catch {
            targetId = null; // vừa bị xoá → tạo mới
          }
        }
        const payload: DraftPayload = { ...p.payload, entity };
        return {
          sourceId,
          entityType: p.entityType,
          action: targetId ? "update" : "create",
          targetId,
          title: p.title.slice(0, 200),
          data: payload as unknown as Prisma.InputJsonValue,
        };
      }),
    );

    await db.$transaction([
      db.knowledgeDraft.deleteMany({ where: { sourceId, status: "PENDING" } }),
      db.knowledgeDraft.createMany({ data: rows }),
    ]);

    let autoPublished = 0;
    if (cfg.autoPublish) autoPublished = await autoPublishSource(sourceId);

    const result: SourceResult = { notes: data.notes, provider, drafts: rows.length, autoPublished };
    const { result: _old, ...hintOnly } = hint;
    await db.knowledgeSource.update({
      where: { id: sourceId },
      data: {
        status: "DONE",
        error: null,
        processedAt: new Date(),
        hint: { ...hintOnly, result } as unknown as Prisma.InputJsonValue,
      },
    });
    await audit({
      actorLabel: "system",
      action: "knowledge.source.extract",
      targetType: "knowledge_source",
      targetId: sourceId,
      meta: { drafts: rows.length, autoPublished, provider, promptVersion: prompt.version },
    }).catch(() => {});
  } catch (e) {
    const message = redactText(failureMessage(e)).slice(0, 500);
    console.error(
      "[knowledge.extract] lỗi:",
      e instanceof AllProvidersFailed ? "all_providers_failed" : e instanceof Error ? e.name : "unknown",
    );
    await db.knowledgeSource
      .update({ where: { id: sourceId }, data: { status: "FAILED", error: message, processedAt: new Date() } })
      .catch(() => {});
  }
}

/**
 * `knowledge.autoPublish`: duyệt & xuất bản luôn các bản nháp hợp lệ (actor "system").
 * Nội dung về công ty (công ty, tiêu chí có gắn công ty) KHÔNG BAO GIỜ tự xuất bản - chờ người duyệt.
 */
async function autoPublishSource(sourceId: string): Promise<number> {
  const drafts = await db.knowledgeDraft.findMany({
    where: { sourceId, status: "PENDING" },
    orderBy: { createdAt: "asc" },
    select: { id: true, entityType: true, action: true, data: true },
  });
  let n = 0;
  for (const d of sortForApproval(drafts)) {
    const type = d.entityType as KnowledgeEntityType;
    const payload = parseDraftPayload(d.data);
    // Chỉ tự xuất bản bản nháp TẠO MỚI, sạch, không về công ty - còn lại chờ người duyệt.
    if (d.action === "update") continue;
    if (payload.warnings?.length) continue;
    if (isCompanyContent(type, payload.entity)) continue;
    // Tiêu chí/bố cục trỏ tới công ty mới trong lô → cũng chờ người duyệt.
    if (payload.refs?.company) continue;
    if (hasPersonalData(payload.entity)) continue;
    if (!(await targetsActive(payload.entity))) continue;
    try {
      const r = await approveKnowledgeDraft(d.id, { publish: true, actorId: null, withDeps: false });
      await audit({
        actorLabel: "system",
        action: `knowledge.${type}.${r.action === "update" ? "update" : "create"}`,
        targetType: `knowledge_${type}`,
        targetId: r.id,
        meta: { status: "PUBLISHED", draftId: d.id, sourceId, autoPublish: true },
      }).catch(() => {});
      n++;
    } catch {
      // Bản nháp chưa hợp lệ (thiếu ngành, trùng...) → giữ PENDING cho admin sửa.
    }
  }
  return n;
}

/** Vị trí / công ty mà bản nháp trỏ tới phải đang ở Bản nháp hoặc Đã xuất bản (không Lưu trữ). */
async function targetsActive(entity: Record<string, unknown>): Promise<boolean> {
  const id = (v: unknown) => (typeof v === "string" && v ? v : null);
  const roleId = id(entity.roleId);
  const companyId = id(entity.companyId);
  const [role, company] = await Promise.all([
    roleId ? db.jobRole.findUnique({ where: { id: roleId }, select: { status: true } }) : null,
    companyId ? db.company.findUnique({ where: { id: companyId }, select: { status: true } }) : null,
  ]);
  if (roleId && (!role || role.status === "ARCHIVED")) return false;
  if (companyId && (!company || company.status === "ARCHIVED")) return false;
  return true;
}

/* ---------------- Duyệt bản nháp ---------------- */

export type ApproveOpts = {
  /** Dữ liệu admin đã sửa (dạng form); bỏ trống = dùng dữ liệu AI trong bản nháp. */
  data?: unknown;
  publish: boolean;
  actorId: string | null;
  /** Duyệt kèm vị trí/công ty mới trong cùng lô mà bản nháp này tham chiếu. */
  withDeps: boolean;
  /** Quyền + ô xác nhận khi xuất bản nội dung về công ty (write.ts kiểm tra). */
  gate?: PublishGate;
};

export type ApproveResult = {
  id: string;
  draftId: string;
  type: KnowledgeEntityType;
  action: "create" | "update";
  /** Bản nháp phụ thuộc được duyệt kèm. */
  deps: Array<{ draftId: string; id: string; type: KnowledgeEntityType; title: string; status: "PUBLISHED" | "DRAFT" }>;
};

const isType = (s: string): s is KnowledgeEntityType => (KNOWLEDGE_ENTITY_TYPES as readonly string[]).includes(s);
const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {};

/** Giữ chỗ duyệt 1 bản nháp tối đa chừng này (tiến trình chết giữa chừng → người khác duyệt lại được). */
export const APPROVE_LEASE_MS = 2 * 60_000;

/** Điều kiện "chưa ai đang duyệt": bản nháp chờ, chưa có giữ chỗ hoặc giữ chỗ đã quá hạn. */
export function draftFreeWhere(now: Date) {
  return {
    status: "PENDING" as const,
    OR: [{ reviewedAt: null }, { reviewedAt: { lt: new Date(now.getTime() - APPROVE_LEASE_MS) } }],
  };
}

/**
 * Duyệt 1 bản nháp. Giữ chỗ nguyên tử (`reviewedAt` = mốc giữ chỗ khi còn PENDING) TRƯỚC khi ghi vào kho:
 * 2 lần duyệt song song (bấm 2 lần, 2 admin, Duyệt tất cả + duyệt lẻ, 2 tiêu chí cùng kéo theo 1 vị trí mới)
 * không thể tạo 2 thực thể trùng. Lỗi → nhả chỗ.
 */
export async function approveKnowledgeDraft(draftId: string, opts: ApproveOpts): Promise<ApproveResult> {
  const leaseAt = new Date();
  const claim = await db.knowledgeDraft.updateMany({
    where: { id: draftId, ...draftFreeWhere(leaseAt) },
    data: { reviewedAt: leaseAt, reviewedBy: opts.actorId },
  });
  if (claim.count === 0) {
    const cur = await db.knowledgeDraft.findUnique({ where: { id: draftId }, select: { status: true } });
    if (!cur) throw new ActionError("Bản nháp không còn tồn tại.");
    if (cur.status !== "PENDING") throw new ActionError("Bản nháp này đã được xử lý.");
    throw new ActionError("Bản nháp đang được duyệt (có thể bởi người khác). Bạn đợi một chút rồi tải lại trang.");
  }
  try {
    return await approveClaimedDraft(draftId, leaseAt, opts);
  } catch (e) {
    await db.knowledgeDraft
      .updateMany({
        where: { id: draftId, status: "PENDING", reviewedAt: leaseAt },
        data: { reviewedAt: null, reviewedBy: null },
      })
      .catch(() => undefined);
    throw e;
  }
}

async function approveClaimedDraft(draftId: string, leaseAt: Date, opts: ApproveOpts): Promise<ApproveResult> {
  const draft = await db.knowledgeDraft.findUnique({ where: { id: draftId } });
  if (!draft) throw new ActionError("Bản nháp không còn tồn tại.");
  if (draft.status !== "PENDING") throw new ActionError("Bản nháp này đã được xử lý.");
  if (!isType(draft.entityType)) throw new ActionError("Loại bản nháp không hợp lệ.");
  const type = draft.entityType;
  const payload = parseDraftPayload(draft.data);
  const entity = opts.data !== undefined ? asRecord(opts.data) : { ...payload.entity };
  const deps: ApproveResult["deps"] = [];

  // Tham chiếu tới vị trí/công ty mới trong cùng lô (chỉ khi admin chưa tự chọn đối tượng).
  const resolveRef = async (ref: string, kind: "role" | "company"): Promise<string> => {
    const siblings = await db.knowledgeDraft.findMany({
      where: { sourceId: draft.sourceId, entityType: kind },
      select: { id: true, status: true, resultId: true, title: true, data: true },
    });
    const dep = siblings.find((s) => parseDraftPayload(s.data).key === ref);
    const label = KNOWLEDGE_ENTITY_LABELS[kind].toLowerCase();
    const field = kind === "role" ? "roleId" : "companyId";
    if (!dep)
      throw new ActionError(`Không tìm thấy ${label} được tham chiếu. Bạn chọn ${label} có sẵn.`, {
        [field]: `Chọn ${label}`,
      });
    if (dep.status === "APPROVED" && dep.resultId) return dep.resultId;
    if (dep.status === "REJECTED")
      throw new ActionError(
        `${KNOWLEDGE_ENTITY_LABELS[kind]} "${dep.title}" đã bị từ chối. Bạn sửa bản nháp và chọn ${label} có sẵn.`,
        {
          [field]: `Chọn ${label}`,
        },
      );
    if (!opts.withDeps)
      throw new ActionError(`Bạn duyệt ${label} "${dep.title}" trước, hoặc chọn "Duyệt kèm".`, {
        [field]: `Duyệt ${label} trước`,
      });
    // Công ty duyệt kèm luôn ở dạng bản nháp: xuất bản công ty cần người có quyền xem xét riêng.
    const depPublish = opts.publish && kind !== "company";
    const r = await approveKnowledgeDraft(dep.id, {
      publish: depPublish,
      actorId: opts.actorId,
      withDeps: false,
      gate: opts.gate,
    });
    deps.push({ draftId: dep.id, id: r.id, type: kind, title: dep.title, status: depPublish ? "PUBLISHED" : "DRAFT" });
    return r.id;
  };

  if (type === "criteria") {
    // Ô vị trí/công ty để trống + bản nháp trỏ tới vị trí/công ty mới trong lô → dùng mục đó (duyệt kèm).
    if (!entity.roleId && payload.refs?.role) {
      entity.roleId = await resolveRef(payload.refs.role, "role");
      // Vị trí phải thuộc ngành của bộ tiêu chí → ngành theo vị trí vừa duyệt.
      const r = await db.jobRole.findUnique({ where: { id: String(entity.roleId) }, select: { fieldId: true } });
      if (r) entity.fieldId = r.fieldId;
    }
    if (!entity.companyId && payload.refs?.company)
      entity.companyId = await resolveRef(payload.refs.company, "company");
  } else if (type === "guideline" && !entity.roleId && payload.refs?.role) {
    entity.roleId = await resolveRef(payload.refs.role, "role");
  }

  // Bản đích có thể đã bị xoá sau khi AI tạo bản nháp → tạo mới.
  let targetId = draft.targetId;
  if (targetId) {
    try {
      await readEntityForEdit(type, targetId);
    } catch {
      targetId = null;
    }
  }

  const { id } = await saveKnowledgeEntity(type, entity, {
    id: targetId ?? undefined,
    status: opts.publish ? "PUBLISHED" : "DRAFT",
    actorId: opts.actorId,
    sourceId: draft.sourceId,
    gate: opts.gate,
  });

  const claimed = await db.knowledgeDraft.updateMany({
    where: { id: draft.id, status: "PENDING", reviewedAt: leaseAt },
    data: {
      status: "APPROVED",
      resultId: id,
      reviewedBy: opts.actorId,
      reviewedAt: new Date(),
      data: { ...payload, entity } as unknown as Prisma.InputJsonValue,
    },
  });
  if (!claimed.count) throw new ActionError("Bản nháp vừa được người khác xử lý. Bạn tải lại trang.");
  return { id, draftId: draft.id, type, action: targetId ? "update" : "create", deps };
}
