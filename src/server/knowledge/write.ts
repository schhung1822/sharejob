import "server-only";
import { z } from "zod";
import { Prisma, type KnowledgeStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { normalizeVi } from "@/lib/crypto";
import { slugify } from "@/lib/utils";
import { ActionError } from "@/lib/action";
import { can } from "@/server/auth/rbac";
import { invalidateKnowledgeCache } from "./query";
import {
  SENIORITIES,
  companyDataSchema,
  criteriaScopeOf,
  criteriaDataSchema,
  guidelineDataSchema,
  roleDataSchema,
  type CompanyData,
  type CriteriaData,
  type GuidelineData,
  type KnowledgeEntityType,
  type RoleData,
} from "./schema";

import { COMPANY_PUBLISH_PERMISSION_MESSAGE, isCompanyContent, publishBlockers } from "./lint";

export {
  COMPANY_ATTESTATION_TEXT,
  COMPANY_PUBLISH_PERMISSION_MESSAGE,
  findDiscrimination,
  hasSourceUrl,
  isCompanyContent,
  lintCompanyText,
  lintCriteriaItems,
  lintCriterion,
  lintSampleLine,
  lintSampleLines,
  publishBlockers,
  type LintIssue,
  type SampleLineWarning,
} from "./lint";

/**
 * Lớp ghi dùng chung cho kho tri thức (Admin CRUD + duyệt bản nháp nhập liệu AI).
 *
 * - KHÔNG kiểm tra quyền: người gọi (server action) tự `assertAdmin("knowledge.manage")`.
 * - Dữ liệu vào là `unknown`, parse bằng Zod trong `schema.ts` → sai thì ném `ZodError`
 *   (`runAction` đổi thành lỗi theo từng trường). Lỗi nghiệp vụ ném `ActionError` tiếng Việt.
 * - Trạng thái: tạo mới mặc định DRAFT; sửa mà không truyền `status` thì giữ nguyên.
 * - Tiêu chí / bố cục: mỗi lần sửa nội dung tăng `version`.
 * - Mọi thao tác ghi thành công gọi `invalidateKnowledgeCache()` (query.ts) để MCP thấy thay đổi ngay.
 *
 * Quy ước lưu tham chiếu (bên đọc - query.ts/MCP - dựa vào đây):
 * - HiringCriteria: luôn có `fieldId` (bắt buộc); `roleId` (vị trí thuộc đúng ngành đó), `companyId`,
 *   `provinceId` (null = Toàn quốc) tuỳ chọn và được LƯU ĐỦ (không còn null hoá khoá ngoài phạm vi).
 *   Cột `scope` = `criteriaScopeOf()` (mức cụ thể nhất: có công ty → COMPANY, có vị trí → ROLE, còn lại FIELD).
 *   Bản ghi cũ (trước đợt 3) có thể thiếu `fieldId` ở bộ tiêu chí theo công ty chưa có ngành.
 * - CvGuideline: bố cục theo vị trí có `roleId` VÀ `fieldId` = ngành của vị trí; bố cục mặc định của ngành
 *   có `roleId = null`.
 * - Tiêu chí: mỗi bộ (ngành, vị trí, công ty, nơi làm việc, cấp bậc) chỉ có 1 bộ chưa lưu trữ.
 *   Bố cục: mỗi (vị trí hoặc ngành, cấp bậc) chỉ có 1 bố cục chưa lưu trữ.
 *
 * Quy tắc XUẤT BẢN (áp dụng khi trạng thái sau khi ghi là PUBLISHED - kể cả sửa mục đang xuất bản):
 * - Nội dung: `publishBlockers()` (lint.ts) - công ty cần ≥ 1 nguồn có link; tiêu chí (mọi phạm vi)
 *   không được có nội dung phân biệt đối xử. Vi phạm → ActionError kèm lỗi theo trường.
 * - Công ty và tiêu chí có gắn công ty (`companyId`) còn cần `opts.gate`: `canPublishCompany` (quyền
 *   `knowledge.publishCompany`) VÀ `attested` (ô xác nhận `COMPANY_ATTESTATION_TEXT`).
 *   Không truyền `gate` = từ chối (an toàn mặc định).
 */

/** Điều kiện của người xuất bản cho nội dung về công ty. */
export type PublishGate = { canPublishCompany: boolean; attested: boolean };

/** Dựng `PublishGate` từ vai trò admin (quyền `knowledge.publishCompany`) + ô xác nhận người dùng gửi lên. */
export function publishGate(role: Parameters<typeof can>[0], attest: unknown): PublishGate {
  return { canPublishCompany: can(role, "knowledge.publishCompany"), attested: attest === true };
}

export type KnowledgeWriteOpts = {
  actorId: string | null;
  status?: KnowledgeStatus;
  sourceId?: string | null;
  /** Bắt buộc khi xuất bản công ty / tiêu chí có gắn công ty. */
  gate?: PublishGate;
};
export type KnowledgeSaveOpts = KnowledgeWriteOpts & { id?: string };

/**
 * Kiểm tra toàn bộ quy tắc xuất bản cho `data` (dạng dữ liệu form / output AI).
 * Ném ActionError nếu không đạt. Dùng được trước khi ghi (VD màn duyệt bản nháp).
 */
export function assertPublishable(type: KnowledgeEntityType, data: unknown, gate?: PublishGate): void {
  if (isCompanyContent(type, data)) {
    if (!gate?.canPublishCompany) throw new ActionError(COMPANY_PUBLISH_PERMISSION_MESSAGE);
    if (!gate.attested)
      throw new ActionError("Bạn cần tích ô xác nhận nội dung trước khi xuất bản thông tin về công ty.", {
        attest: "Tích ô xác nhận để xuất bản",
      });
  }
  const errors = publishBlockers(type, data);
  const keys = Object.keys(errors);
  if (keys.length) {
    const message =
      type === "company"
        ? "Chưa xuất bản được: công ty cần ít nhất 1 nguồn tham khảo có link."
        : "Chưa xuất bản được: có tiêu chí phân biệt đối xử (giới tính, độ tuổi, ngoại hình, hôn nhân, quê quán, tôn giáo, dân tộc). Bạn sửa các mục được đánh dấu.";
    throw new ActionError(message, errors);
  }
}

/** Trạng thái sau khi ghi: truyền vào thì dùng, không thì giữ của bản hiện có (tạo mới = DRAFT). */
function resultingStatus(opts: KnowledgeWriteOpts, current: KnowledgeStatus | null | undefined): KnowledgeStatus {
  return opts.status ?? current ?? "DRAFT";
}

/* ---------------- Tiện ích thuần ---------------- */

/** Slug không dấu (tối đa 80 ký tự), dùng chung `slugify` của Danh mục. */
export function knowledgeSlug(s: string): string {
  return slugify(s, 80);
}

/** Chọn slug còn trống: `base`, rồi `base-2`, `base-3`... */
export function pickFreeSlug(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  for (let i = 2; i < 10_000; i++) {
    const suffix = `-${i}`;
    const candidate = `${base.slice(0, 80 - suffix.length).replace(/-+$/g, "")}${suffix}`;
    if (!set.has(candidate)) return candidate;
  }
  throw new ActionError("Không tạo được mã (slug) mới. Bạn đặt mã khác nhé.", { slug: "Mã đã bị dùng" });
}

/** Khoá so khớp tên: không dấu, thường, gộp khoảng trắng/ký tự đặc biệt. */
export function nameKey(s: string): string {
  return normalizeVi(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Tên/alias có khớp khoá tên nào trong danh sách không. */
export function matchesName(candidate: { name: string; slug: string; aliases: string[] }, keys: Set<string>): boolean {
  if (keys.has(nameKey(candidate.name)) || keys.has(nameKey(candidate.slug))) return true;
  return candidate.aliases.some((a) => keys.has(nameKey(a)));
}

const uniq = (arr: string[]) => Array.from(new Set(arr));
const nul = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/* ---------------- Vị trí ---------------- */

async function assertField(fieldId: string | null | undefined, key = "fieldId") {
  if (!fieldId) return;
  const f = await db.fieldCategory.findUnique({ where: { id: fieldId }, select: { id: true } });
  if (!f) throw new ActionError("Ngành đã chọn không còn tồn tại. Bạn chọn lại nhé.", { [key]: "Ngành không tồn tại" });
}

async function slugFor(
  model: "role" | "company",
  name: string,
  explicit: string | undefined,
  id: string | undefined,
  current: string | null,
): Promise<string> {
  const find = (where: { slug: string | { startsWith: string } }) =>
    model === "role"
      ? db.jobRole.findMany({ where, select: { id: true, slug: true } })
      : db.company.findMany({ where, select: { id: true, slug: true } });

  if (explicit && explicit.trim()) {
    const s = knowledgeSlug(explicit);
    if (!s) throw new ActionError("Mã (slug) chưa hợp lệ.", { slug: "Chỉ dùng chữ, số và dấu gạch" });
    const used = (await find({ slug: s })).find((r) => r.id !== id);
    if (used) throw new ActionError("Mã (slug) này đã được dùng.", { slug: "Mã đã bị dùng - đổi mã khác" });
    return s;
  }
  if (current) return current; // sửa: giữ slug cũ để link/MCP không đổi
  const base = knowledgeSlug(name);
  if (!base) throw new ActionError("Tên chưa hợp lệ để tạo mã.", { name: "Tên cần có chữ hoặc số" });
  const taken = (await find({ slug: { startsWith: base } })).filter((r) => r.id !== id).map((r) => r.slug);
  return pickFreeSlug(base, taken);
}

export async function saveRole(data: unknown, opts: KnowledgeSaveOpts): Promise<{ id: string }> {
  const d: RoleData = roleDataSchema.parse(data);
  await assertField(d.fieldId);
  const current = opts.id
    ? await db.jobRole.findUnique({ where: { id: opts.id }, select: { id: true, slug: true } })
    : null;
  if (opts.id && !current) throw new ActionError("Vị trí không còn tồn tại.");

  const dupe = await db.jobRole.findFirst({
    where: {
      fieldId: d.fieldId,
      name: { equals: d.name, mode: "insensitive" },
      ...(opts.id ? { NOT: { id: opts.id } } : {}),
    },
    select: { id: true },
  });
  if (dupe) throw new ActionError("Ngành này đã có vị trí cùng tên.", { name: "Trùng tên vị trí trong ngành" });

  const slug = await slugFor("role", d.name, d.slug, opts.id, current?.slug ?? null);
  const fields = {
    fieldId: d.fieldId,
    name: d.name,
    slug,
    aliases: uniq(d.aliases.filter((a) => nameKey(a) !== nameKey(d.name))),
    summary: nul(d.summary),
    levels: d.levels,
    keywords: d.keywords,
    updatedBy: opts.actorId,
    ...(opts.status ? { status: opts.status } : {}),
    ...(opts.sourceId ? { sourceId: opts.sourceId } : {}),
  };
  const row = current
    ? await db.jobRole.update({ where: { id: current.id }, data: fields, select: { id: true } })
    : await db.jobRole.create({ data: { ...fields, status: opts.status ?? "DRAFT" }, select: { id: true } });
  invalidateKnowledgeCache();
  return { id: row.id };
}

/* ---------------- Công ty ---------------- */

export async function saveCompany(data: unknown, opts: KnowledgeSaveOpts): Promise<{ id: string }> {
  const d: CompanyData = companyDataSchema.parse(data);
  const fieldId = nul(d.fieldId);
  await assertField(fieldId);
  const current = opts.id
    ? await db.company.findUnique({
        where: { id: opts.id },
        select: { id: true, slug: true, status: true, provinces: { select: { id: true } } },
      })
    : null;
  if (opts.id && !current) throw new ActionError("Công ty không còn tồn tại.");
  if (resultingStatus(opts, current?.status) === "PUBLISHED") assertPublishable("company", d, opts.gate);

  const provinceIds = uniq(d.provinceIds);
  if (provinceIds.length) {
    const found = await db.province.findMany({
      where: { id: { in: provinceIds } },
      select: { id: true, isActive: true },
    });
    const err = checkCompanyProvinces(
      provinceIds,
      found,
      (current?.provinces ?? []).map((p) => p.id),
    );
    if (err) throw new ActionError(err, { provinceIds: err });
  }

  const dupe = await db.company.findFirst({
    where: { name: { equals: d.name, mode: "insensitive" }, ...(opts.id ? { NOT: { id: opts.id } } : {}) },
    select: { id: true },
  });
  if (dupe) throw new ActionError("Đã có công ty cùng tên.", { name: "Trùng tên công ty" });

  const slug = await slugFor("company", d.name, d.slug, opts.id, current?.slug ?? null);
  const sources = d.sources.filter((s) => s.label.trim()).map((s) => ({ label: s.label, url: s.url || "" }));
  const fields = {
    name: d.name,
    slug,
    aliases: uniq(d.aliases.filter((a) => nameKey(a) !== nameKey(d.name))),
    fieldId,
    website: nul(d.website),
    size: nul(d.size),
    overview: nul(d.overview),
    culture: nul(d.culture),
    hiringProcess: nul(d.hiringProcess),
    notes: nul(d.notes),
    sources: sources.length ? (sources as Prisma.InputJsonValue) : Prisma.DbNull,
    updatedBy: opts.actorId,
    ...(opts.status ? { status: opts.status } : {}),
    ...(opts.sourceId ? { sourceId: opts.sourceId } : {}),
  };
  const relation = { set: provinceIds.map((id) => ({ id })) };
  const row = current
    ? await db.company.update({
        where: { id: current.id },
        data: { ...fields, provinces: relation },
        select: { id: true },
      })
    : await db.company.create({
        data: { ...fields, status: opts.status ?? "DRAFT", provinces: { connect: relation.set } },
        select: { id: true },
      });
  invalidateKnowledgeCache();
  return { id: row.id };
}

/**
 * Kiểm tra nơi làm việc của công ty: mọi id phải tồn tại; tỉnh/thành đang ẩn chỉ được giữ nếu công ty
 * đã gắn từ trước (không chọn mới). Trả về thông điệp lỗi hoặc null.
 */
export function checkCompanyProvinces(
  ids: string[],
  found: Array<{ id: string; isActive: boolean }>,
  currentIds: string[] = [],
): string | null {
  const byId = new Map(found.map((p) => [p.id, p]));
  if (ids.some((id) => !byId.has(id))) return "Có nơi làm việc không còn trong danh mục. Bạn chọn lại nhé.";
  if (ids.some((id) => !byId.get(id)!.isActive && !currentIds.includes(id)))
    return "Có tỉnh/thành đang bị ẩn trong danh mục. Bạn chọn nơi khác.";
  return null;
}

/* ---------------- Tiêu chí tuyển dụng ---------------- */

export type CriteriaTarget = {
  scope: "FIELD" | "ROLE" | "COMPANY";
  fieldId: string | null;
  roleId: string | null;
  companyId: string | null;
  /** null = Toàn quốc */
  provinceId: string | null;
};

/** Chuẩn hoá đối tượng áp dụng: giữ ĐỦ các khoá đã chọn, `scope` suy ra từ mức cụ thể nhất. */
export function criteriaTarget(d: {
  fieldId?: string | null;
  roleId?: string | null;
  companyId?: string | null;
  provinceId?: string | null;
}): CriteriaTarget {
  const t = {
    fieldId: nul(d.fieldId),
    roleId: nul(d.roleId),
    companyId: nul(d.companyId),
    provinceId: nul(d.provinceId),
  };
  return { scope: criteriaScopeOf(t), ...t };
}

/** Bản ghi tham chiếu đọc từ DB để kiểm tra đối tượng áp dụng của bộ tiêu chí. */
export type CriteriaRefs = {
  field: { id: string } | null;
  role: { id: string; fieldId: string } | null;
  company: { id: string; name: string; fieldId: string | null } | null;
  province: { id: string; isActive: boolean } | null;
};

/**
 * Kiểm tra (thuần) đối tượng áp dụng của bộ tiêu chí:
 * - ngành phải tồn tại; vị trí (nếu chọn) phải tồn tại và THUỘC ngành đã chọn;
 * - công ty (nếu chọn) phải tồn tại - ngành của công ty khác ngành đã chọn chỉ cảnh báo;
 * - nơi làm việc (nếu chọn) phải tồn tại và đang hiện (tỉnh đã ẩn chỉ được giữ nếu bộ đang dùng sẵn).
 */
export function checkCriteriaRefs(
  t: CriteriaTarget,
  refs: CriteriaRefs,
  currentProvinceId: string | null = null,
): { errors: Record<string, string>; message: string | null; warnings: string[] } {
  const errors: Record<string, string> = {};
  const messages: string[] = [];
  const fail = (key: string, short: string, message: string) => {
    errors[key] = short;
    messages.push(message);
  };
  if (!t.fieldId) fail("fieldId", "Chọn ngành", "Bạn chọn ngành áp dụng cho bộ tiêu chí.");
  else if (!refs.field) fail("fieldId", "Ngành không tồn tại", "Ngành đã chọn không còn tồn tại. Bạn chọn lại nhé.");
  if (t.roleId) {
    if (!refs.role) fail("roleId", "Vị trí không tồn tại", "Vị trí đã chọn không còn tồn tại.");
    else if (t.fieldId && refs.role.fieldId !== t.fieldId)
      fail(
        "roleId",
        "Vị trí không thuộc ngành đã chọn",
        "Vị trí đã chọn không thuộc ngành này. Bạn chọn lại vị trí hoặc ngành.",
      );
  }
  if (t.companyId && !refs.company) fail("companyId", "Công ty không tồn tại", "Công ty đã chọn không còn tồn tại.");
  if (t.provinceId) {
    if (!refs.province)
      fail("provinceId", "Nơi làm việc không tồn tại", "Nơi làm việc đã chọn không còn trong danh mục.");
    else if (!refs.province.isActive && currentProvinceId !== t.provinceId)
      fail("provinceId", "Tỉnh/thành đang bị ẩn", "Tỉnh/thành này đang bị ẩn trong danh mục. Bạn chọn nơi khác.");
  }
  const warnings: string[] = [];
  if (refs.company?.fieldId && t.fieldId && refs.company.fieldId !== t.fieldId)
    warnings.push(`Công ty "${refs.company.name}" có ngành chính khác ngành đã chọn - bạn kiểm tra lại.`);
  return { errors, message: messages[0] ?? null, warnings };
}

async function loadCriteriaRefs(t: CriteriaTarget): Promise<CriteriaRefs> {
  const [field, role, company, province] = await Promise.all([
    t.fieldId ? db.fieldCategory.findUnique({ where: { id: t.fieldId }, select: { id: true } }) : null,
    t.roleId ? db.jobRole.findUnique({ where: { id: t.roleId }, select: { id: true, fieldId: true } }) : null,
    t.companyId
      ? db.company.findUnique({ where: { id: t.companyId }, select: { id: true, name: true, fieldId: true } })
      : null,
    t.provinceId ? db.province.findUnique({ where: { id: t.provinceId }, select: { id: true, isActive: true } }) : null,
  ]);
  return { field, role, company, province };
}

/** Khoá "một bộ đang dùng cho mỗi đối tượng": (ngành, vị trí, công ty, nơi làm việc, cấp bậc). */
export function criteriaUniqueWhere(t: CriteriaTarget, seniority: string | null) {
  return {
    fieldId: t.fieldId,
    roleId: t.roleId,
    companyId: t.companyId,
    provinceId: t.provinceId,
    seniority,
  };
}

export async function saveCriteria(
  data: unknown,
  opts: KnowledgeSaveOpts,
): Promise<{ id: string; warnings: string[] }> {
  const d: CriteriaData = criteriaDataSchema.parse(data);
  const target = criteriaTarget(d);
  const current = opts.id
    ? await db.hiringCriteria.findUnique({
        where: { id: opts.id },
        select: { id: true, status: true, provinceId: true },
      })
    : null;
  if (opts.id && !current) throw new ActionError("Bộ tiêu chí không còn tồn tại.");
  const check = checkCriteriaRefs(target, await loadCriteriaRefs(target), current?.provinceId ?? null);
  if (check.message) throw new ActionError(check.message, check.errors);
  if (resultingStatus(opts, current?.status) === "PUBLISHED") assertPublishable("criteria", d, opts.gate);

  const seniority = d.seniority ?? null;
  const clash = await db.hiringCriteria.findFirst({
    where: {
      ...criteriaUniqueWhere(target, seniority),
      status: { not: "ARCHIVED" },
      ...(opts.id ? { NOT: { id: opts.id } } : {}),
    },
    select: { id: true },
  });
  if (clash)
    throw new ActionError(
      "Đã có bộ tiêu chí cho đúng ngành, vị trí, công ty, nơi làm việc và cấp bậc này. Bạn sửa bộ đó hoặc đổi lựa chọn.",
      {
        seniority: "Đã có bộ tiêu chí cho lựa chọn này",
      },
    );

  const items = d.items.map((it) => ({ ...it, keywords: uniq(it.keywords) }));
  const fields = {
    ...target,
    seniority,
    title: d.title,
    summary: nul(d.summary),
    items: items as Prisma.InputJsonValue,
    keywords: d.keywords,
    updatedBy: opts.actorId,
    ...(opts.status ? { status: opts.status } : {}),
    ...(opts.sourceId ? { sourceId: opts.sourceId } : {}),
  };
  const row = opts.id
    ? await db.hiringCriteria.update({
        where: { id: opts.id },
        data: { ...fields, version: { increment: 1 } },
        select: { id: true },
      })
    : await db.hiringCriteria.create({ data: { ...fields, status: opts.status ?? "DRAFT" }, select: { id: true } });
  invalidateKnowledgeCache();
  return { id: row.id, warnings: check.warnings };
}

/* ---------------- Bố cục CV ---------------- */

export async function saveGuideline(data: unknown, opts: KnowledgeSaveOpts): Promise<{ id: string }> {
  const d: GuidelineData = guidelineDataSchema.parse(data);
  let fieldId = nul(d.fieldId);
  const roleId = nul(d.roleId);
  if (roleId) {
    const role = await db.jobRole.findUnique({ where: { id: roleId }, select: { fieldId: true } });
    if (!role) throw new ActionError("Vị trí đã chọn không còn tồn tại.", { roleId: "Vị trí không tồn tại" });
    fieldId = role.fieldId;
  } else {
    await assertField(fieldId);
  }
  if (opts.id && !(await db.cvGuideline.findUnique({ where: { id: opts.id }, select: { id: true } })))
    throw new ActionError("Bố cục không còn tồn tại.");

  const seniority = d.seniority ?? null;
  const clash = await db.cvGuideline.findFirst({
    where: {
      ...(roleId ? { roleId } : { fieldId, roleId: null }),
      seniority,
      status: { not: "ARCHIVED" },
      ...(opts.id ? { NOT: { id: opts.id } } : {}),
    },
    select: { id: true },
  });
  if (clash)
    throw new ActionError("Đã có bố cục cho đối tượng và cấp bậc này. Bạn sửa bố cục đó hoặc chọn cấp bậc khác.", {
      seniority: "Đã có bố cục cho cấp bậc này",
    });

  // Mẫu CV gợi ý: chỉ giữ slug của mẫu đang bật (AI nhập liệu có thể đoán sai) - bỏ qua slug lạ, không báo lỗi.
  const templateSlugs = d.templateSlugs.length
    ? (
        await db.cvTemplate.findMany({
          where: { slug: { in: d.templateSlugs }, isActive: true },
          select: { slug: true },
        })
      ).map((t) => t.slug)
    : [];
  const orderedTemplates = d.templateSlugs.filter((s) => templateSlugs.includes(s));

  // Mỗi khoá mục chỉ 1 lần, giữ thứ tự admin sắp.
  const seen = new Set<string>();
  const sections = d.sections.filter((s) => (seen.has(s.key) ? false : (seen.add(s.key), true)));

  const fields = {
    fieldId,
    roleId,
    seniority,
    title: d.title,
    summary: nul(d.summary),
    pages: d.pages,
    sections: sections as Prisma.InputJsonValue,
    tips: d.tips,
    pitfalls: d.pitfalls,
    sampleLines: d.sampleLines,
    templateSlugs: orderedTemplates,
    updatedBy: opts.actorId,
    ...(opts.status ? { status: opts.status } : {}),
    ...(opts.sourceId ? { sourceId: opts.sourceId } : {}),
  };
  const row = opts.id
    ? await db.cvGuideline.update({
        where: { id: opts.id },
        data: { ...fields, version: { increment: 1 } },
        select: { id: true },
      })
    : await db.cvGuideline.create({ data: { ...fields, status: opts.status ?? "DRAFT" }, select: { id: true } });
  invalidateKnowledgeCache();
  return { id: row.id };
}

/* ---------------- Dùng chung theo loại ---------------- */

export async function saveKnowledgeEntity(
  type: KnowledgeEntityType,
  data: unknown,
  opts: KnowledgeSaveOpts,
): Promise<{ id: string; warnings?: string[] }> {
  switch (type) {
    case "role":
      return saveRole(data, opts);
    case "company":
      return saveCompany(data, opts);
    case "criteria":
      return saveCriteria(data, opts);
    case "guideline":
      return saveGuideline(data, opts);
  }
}

export async function setKnowledgeStatus(
  type: KnowledgeEntityType,
  id: string,
  status: KnowledgeStatus,
  actorId: string | null,
  /** Bắt buộc khi xuất bản công ty / tiêu chí có gắn công ty. */
  gate?: PublishGate,
): Promise<void> {
  const data = { status, updatedBy: actorId };
  if (status === "PUBLISHED" && (type === "company" || type === "criteria")) {
    const current =
      type === "company" ? await readEntityForEdit("company", id) : await readEntityForEdit("criteria", id);
    assertPublishable(type, current, gate);
  }
  try {
    if (type === "role") await db.jobRole.update({ where: { id }, data });
    else if (type === "company") await db.company.update({ where: { id }, data });
    else if (type === "criteria") {
      if (status !== "ARCHIVED") await assertNoActiveClash("criteria", id);
      await db.hiringCriteria.update({ where: { id }, data });
    } else {
      if (status !== "ARCHIVED") await assertNoActiveClash("guideline", id);
      await db.cvGuideline.update({ where: { id }, data });
    }
    invalidateKnowledgeCache();
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      throw new ActionError("Mục này không còn tồn tại.");
    throw e;
  }
}

/** Khôi phục từ Lưu trữ: không được trùng với bộ đang dùng của cùng đối tượng + cấp bậc. */
async function assertNoActiveClash(type: "criteria" | "guideline", id: string) {
  if (type === "criteria") {
    const c = await db.hiringCriteria.findUnique({ where: { id } });
    if (!c || c.status !== "ARCHIVED") return;
    const clash = await db.hiringCriteria.findFirst({
      where: {
        ...criteriaUniqueWhere(criteriaTarget(c), c.seniority),
        status: { not: "ARCHIVED" },
        NOT: { id },
      },
      select: { id: true },
    });
    if (clash)
      throw new ActionError(
        "Đã có bộ tiêu chí khác cho cùng ngành, vị trí, công ty, nơi làm việc và cấp bậc. Bạn lưu trữ bộ đó trước.",
      );
  } else {
    const g = await db.cvGuideline.findUnique({ where: { id } });
    if (!g || g.status !== "ARCHIVED") return;
    const clash = await db.cvGuideline.findFirst({
      where: {
        ...(g.roleId ? { roleId: g.roleId } : { fieldId: g.fieldId, roleId: null }),
        seniority: g.seniority,
        status: { not: "ARCHIVED" },
        NOT: { id },
      },
      select: { id: true },
    });
    if (clash) throw new ActionError("Đã có bố cục khác cho cùng đối tượng và cấp bậc. Bạn lưu trữ bố cục đó trước.");
  }
}

/** Xoá cứng. Vị trí/công ty: tiêu chí & bố cục liên quan bị xoá theo (cascade trong schema). */
export async function deleteKnowledgeEntity(type: KnowledgeEntityType, id: string): Promise<void> {
  try {
    if (type === "role") await db.jobRole.delete({ where: { id } });
    else if (type === "company") await db.company.delete({ where: { id } });
    else if (type === "criteria") await db.hiringCriteria.delete({ where: { id } });
    else await db.cvGuideline.delete({ where: { id } });
    invalidateKnowledgeCache();
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      throw new ActionError("Mục này không còn tồn tại.");
    throw e;
  }
}

/**
 * "Tạm ẩn (khiếu nại)": gỡ ngay nội dung về công ty khỏi MCP (chuyển Lưu trữ).
 * - Công ty: lưu trữ công ty và mọi bộ tiêu chí gắn công ty đó.
 * - Tiêu chí: chỉ bộ tiêu chí đó (phải có gắn công ty).
 * Không cần quyền xuất bản - ai quản lý tri thức cũng gỡ được. Lý do ghi ở audit (người gọi).
 */
export async function takedownKnowledgeEntity(
  type: "company" | "criteria",
  id: string,
  actorId: string | null,
): Promise<{ archivedCriteria: number }> {
  const data = { status: "ARCHIVED" as const, updatedBy: actorId };
  if (type === "company") {
    const company = await db.company.findUnique({ where: { id }, select: { id: true } });
    if (!company) throw new ActionError("Công ty không còn tồn tại.");
    const [, res] = await db.$transaction([
      db.company.update({ where: { id }, data }),
      db.hiringCriteria.updateMany({ where: { companyId: id, status: { not: "ARCHIVED" } }, data }),
    ]);
    invalidateKnowledgeCache();
    return { archivedCriteria: res.count };
  }
  const c = await db.hiringCriteria.findUnique({ where: { id }, select: { companyId: true } });
  if (!c) throw new ActionError("Bộ tiêu chí không còn tồn tại.");
  if (!c.companyId) throw new ActionError("Chỉ tạm ẩn được bộ tiêu chí có gắn công ty. Bạn dùng Lưu trữ.");
  await db.hiringCriteria.update({ where: { id }, data });
  invalidateKnowledgeCache();
  return { archivedCriteria: 1 };
}

/**
 * Nhân bản tiêu chí / bố cục sang cấp bậc khác (tuỳ chọn: vị trí khác; với tiêu chí: nơi làm việc khác).
 * - `target.provinceId`: bỏ trống (undefined) = giữ nơi làm việc của bản gốc; null/"" = Toàn quốc.
 * - `target.roleId` với tiêu chí: chỉ áp dụng khi bản gốc có vị trí; ngành của bản sao theo vị trí mới.
 * Bản sao luôn là DRAFT, version 1.
 */
export async function duplicateKnowledgeEntity(
  type: "criteria" | "guideline",
  id: string,
  target: { seniority: string | null; roleId?: string | null; provinceId?: string | null },
  actorId: string | null,
): Promise<{ id: string }> {
  const seniority =
    target.seniority && (SENIORITIES as readonly string[]).includes(target.seniority) ? target.seniority : null;
  const title = (t: string) => `${t.slice(0, 150)} (bản sao)`;
  if (type === "criteria") {
    const data = await readEntityForEdit("criteria", id);
    let role: { id: string; fieldId: string } | null = null;
    if (target.roleId && data.roleId) {
      role = await db.jobRole.findUnique({ where: { id: target.roleId }, select: { id: true, fieldId: true } });
      if (!role) throw new ActionError("Vị trí đã chọn không còn tồn tại.", { roleId: "Vị trí không tồn tại" });
    }
    return saveCriteria(
      {
        ...data,
        title: title(data.title),
        seniority,
        ...(role ? { roleId: role.id, fieldId: role.fieldId } : {}),
        ...(target.provinceId !== undefined ? { provinceId: target.provinceId || null } : {}),
      },
      { actorId, status: "DRAFT" },
    );
  }
  const data = await readEntityForEdit("guideline", id);
  return saveGuideline(
    { ...data, title: title(data.title), seniority, ...(target.roleId ? { roleId: target.roleId } : {}) },
    { actorId, status: "DRAFT" },
  );
}

/* ---------------- Đọc để sửa / so khớp ---------------- */

const criterionItemsLoose = z.array(z.unknown()).catch([]);

/**
 * Đọc 1 thực thể ở dạng dữ liệu form (đầu vào của `save*`). Dùng cho trang sửa và
 * cho màn duyệt bản nháp (so sánh với bản đang có). Ném ActionError nếu không tồn tại.
 */
export async function readEntityForEdit(type: "role", id: string): Promise<RoleData>;
export async function readEntityForEdit(type: "company", id: string): Promise<CompanyData>;
export async function readEntityForEdit(type: "criteria", id: string): Promise<CriteriaData>;
export async function readEntityForEdit(type: "guideline", id: string): Promise<GuidelineData>;
export async function readEntityForEdit(
  type: KnowledgeEntityType,
  id: string,
): Promise<RoleData | CompanyData | CriteriaData | GuidelineData>;
export async function readEntityForEdit(
  type: KnowledgeEntityType,
  id: string,
): Promise<RoleData | CompanyData | CriteriaData | GuidelineData> {
  const missing = () => new ActionError("Mục này không còn tồn tại.");
  if (type === "role") {
    const r = await db.jobRole.findUnique({ where: { id } });
    if (!r) throw missing();
    return roleDataSchema.parse({
      fieldId: r.fieldId,
      name: r.name,
      slug: r.slug,
      aliases: r.aliases,
      summary: r.summary,
      levels: r.levels,
      keywords: r.keywords,
    });
  }
  if (type === "company") {
    const c = await db.company.findUnique({ where: { id }, include: { provinces: { select: { id: true } } } });
    if (!c) throw missing();
    return companyDataSchema.parse({
      name: c.name,
      slug: c.slug,
      aliases: c.aliases,
      fieldId: c.fieldId,
      website: c.website ?? "",
      size: c.size,
      overview: c.overview,
      culture: c.culture,
      hiringProcess: c.hiringProcess,
      notes: c.notes,
      sources: Array.isArray(c.sources) ? c.sources : [],
      provinceIds: c.provinces.map((p) => p.id),
    });
  }
  if (type === "criteria") {
    const c = await db.hiringCriteria.findUnique({
      where: { id },
      include: { role: { select: { fieldId: true } }, company: { select: { fieldId: true } } },
    });
    if (!c) throw missing();
    const raw = {
      // Bản ghi cũ có thể thiếu ngành: lấy theo vị trí / công ty.
      fieldId: c.fieldId ?? c.role?.fieldId ?? c.company?.fieldId ?? "",
      roleId: c.roleId,
      companyId: c.companyId,
      provinceId: c.provinceId,
      seniority: c.seniority,
      title: c.title,
      summary: c.summary,
      items: criterionItemsLoose.parse(c.items),
      keywords: c.keywords,
    };
    const parsed = criteriaDataSchema.safeParse(raw);
    if (parsed.success) return parsed.data;
    // Dữ liệu cũ chưa đạt schema (thiếu ngành...): trả gần nguyên dạng để form / so sánh vẫn hiển thị;
    // lưu lại vẫn qua `saveCriteria` kiểm tra như thường.
    return {
      ...raw,
      seniority: (SENIORITIES as readonly string[]).includes(c.seniority ?? "")
        ? (c.seniority as CriteriaData["seniority"])
        : null,
      items: raw.items as CriteriaData["items"],
    };
  }
  const g = await db.cvGuideline.findUnique({ where: { id } });
  if (!g) throw missing();
  return guidelineDataSchema.parse({
    fieldId: g.fieldId,
    roleId: g.roleId,
    seniority: g.seniority,
    title: g.title,
    summary: g.summary,
    pages: g.pages,
    sections: Array.isArray(g.sections) ? g.sections : [],
    tips: g.tips,
    pitfalls: g.pitfalls,
    sampleLines: g.sampleLines,
    templateSlugs: g.templateSlugs,
  });
}

const looseNamed = z.object({
  name: z.string().optional(),
  slug: z.string().optional(),
  aliases: z.union([z.array(z.string()), z.string()]).optional(),
  fieldId: z.string().nullish(),
});
const looseCriteria = z.object({
  fieldId: z.string().nullish(),
  roleId: z.string().nullish(),
  companyId: z.string().nullish(),
  provinceId: z.string().nullish(),
  seniority: z.string().nullish(),
});
const looseGuideline = z.object({
  fieldId: z.string().nullish(),
  roleId: z.string().nullish(),
  seniority: z.string().nullish(),
});

function keysOf(d: z.infer<typeof looseNamed>): Set<string> {
  const aliases = Array.isArray(d.aliases) ? d.aliases : (d.aliases ?? "").split(/[,\n]/);
  return new Set([d.name ?? "", d.slug ?? "", ...aliases].map(nameKey).filter(Boolean));
}

/**
 * Tìm thực thể đã có tương ứng với dữ liệu (thường là output AI nhập liệu) - để quyết định create hay update.
 * - Vị trí / công ty: khớp slug, tên hoặc alias (không dấu, không phân biệt hoa thường). Vị trí ưu tiên cùng ngành.
 * - Tiêu chí: cùng ngành + vị trí + công ty + nơi làm việc (null = Toàn quốc) + cấp bậc (null = mọi cấp).
 *   Chưa xác định ngành (bản nháp AI) thì so khớp theo các khoá còn lại.
 * - Bố cục: cùng vị trí (hoặc ngành nếu không có vị trí) + cấp bậc.
 * Ưu tiên bản chưa lưu trữ. Dữ liệu sai dạng → null (không ném lỗi).
 */
export async function findExistingEntity(type: KnowledgeEntityType, data: unknown): Promise<{ id: string } | null> {
  if (type === "role" || type === "company") {
    const p = looseNamed.safeParse(data);
    if (!p.success) return null;
    const keys = keysOf(p.data);
    const slug = p.data.slug ? knowledgeSlug(p.data.slug) : p.data.name ? knowledgeSlug(p.data.name) : "";
    if (!keys.size && !slug) return null;
    const rows =
      type === "role"
        ? await db.jobRole.findMany({
            select: { id: true, name: true, slug: true, aliases: true, fieldId: true, status: true },
          })
        : await db.company.findMany({
            select: { id: true, name: true, slug: true, aliases: true, fieldId: true, status: true },
          });
    const hits = rows.filter((r) => (slug && r.slug === slug) || matchesName(r, keys));
    if (!hits.length) return null;
    const rank = (r: (typeof hits)[number]) =>
      (r.status === "ARCHIVED" ? 2 : 0) + (p.data.fieldId && r.fieldId !== p.data.fieldId ? 1 : 0);
    hits.sort((a, b) => rank(a) - rank(b));
    return { id: hits[0].id };
  }
  if (type === "criteria") {
    const p = looseCriteria.safeParse(data);
    if (!p.success) return null;
    const target = criteriaTarget(p.data);
    if (!target.fieldId && !target.roleId && !target.companyId) return null;
    const { fieldId, ...rest } = criteriaUniqueWhere(target, p.data.seniority || null);
    const row = await db.hiringCriteria.findFirst({
      where: { ...(fieldId ? { fieldId } : {}), ...rest },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      select: { id: true, status: true },
    });
    return row ? { id: row.id } : null;
  }
  const p = looseGuideline.safeParse(data);
  if (!p.success) return null;
  const roleId = nul(p.data.roleId);
  const fieldId = nul(p.data.fieldId);
  if (!roleId && !fieldId) return null;
  const row = await db.cvGuideline.findFirst({
    where: { ...(roleId ? { roleId } : { fieldId, roleId: null }), seniority: p.data.seniority || null },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    select: { id: true },
  });
  return row ? { id: row.id } : null;
}
