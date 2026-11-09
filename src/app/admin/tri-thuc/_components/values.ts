/**
 * Kiểu giá trị form + chuyển đổi dữ liệu ↔ form cho Kho tri thức.
 * File thuần: dùng được ở client (form) lẫn server (trang nạp dữ liệu ban đầu).
 *
 * Luồng dùng (Admin CRUD và màn duyệt bản nháp nhập liệu AI):
 *   dữ liệu (RoleData / output AI dạng gần đúng) ─ roleFormFromData() ─► RoleForm (value/onChange)
 *   ─ toRoleData() ─► server action (saveRoleAction / action duyệt bản nháp) ─► write.ts
 */
import {
  CRITERION_KINDS,
  NATIONWIDE_LABEL,
  SECTION_KEYS,
  SENIORITIES,
  type CriterionItem,
  type GuidelineSection,
  type Seniority,
} from "@/server/knowledge/schema";
import { foldVi } from "@/lib/utils";

export type Opt = { id: string; name: string };
export type RoleOpt = Opt & { fieldId: string };
export type CompanyOpt = Opt & { fieldId: string | null; provinceIds: string[] };
export type TemplateOpt = { slug: string; name: string };

export const REGIONS = ["NORTH", "CENTRAL", "SOUTH"] as const;
export type RegionKey = (typeof REGIONS)[number];
export const REGION_LABELS: Record<RegionKey, string> = {
  NORTH: "Miền Bắc",
  CENTRAL: "Miền Trung - Tây Nguyên",
  SOUTH: "Miền Nam",
};
/** Giá trị lọc danh sách "chỉ bộ tiêu chí Toàn quốc" (provinceId = null). */
export const NATIONWIDE_FILTER = "toan-quoc";

/** Nhóm tỉnh không thuộc miền nào (VD "Làm việc từ xa"). */
export const OTHER_REGION_LABEL = "Khác";

/** Tỉnh/thành trong danh mục (gồm cả mục đã ẩn để hiển thị tên ở bản ghi cũ). */
export type ProvinceOpt = Opt & {
  slug: string;
  region: RegionKey | null;
  aliases: string[];
  isRemote: boolean;
  isActive: boolean;
};

/** Danh sách lựa chọn cho form (nạp bằng `loadKnowledgeOptions()` ở `_lib/queries.ts`). */
export type KnowledgeOptions = {
  fields: Opt[];
  roles: RoleOpt[];
  companies: CompanyOpt[];
  provinces: ProvinceOpt[];
  templates: TemplateOpt[];
};

/**
 * Tìm tỉnh/thành không dấu theo tên, mã và tên gọi khác (tên tỉnh cũ đã sáp nhập, viết tắt).
 * Trả về `{ match, alias }`: `alias` = tên gọi khác khớp khi tên chính không khớp (để hiện "Bình Dương").
 */
export function provinceSearch(p: Pick<ProvinceOpt, "name" | "slug" | "aliases">, query: string) {
  const key = (s: string) =>
    foldVi(s)
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const q = key(query);
  if (!q) return { match: true, alias: null as string | null };
  if (key(p.name).includes(q) || key(p.slug).includes(q)) return { match: true, alias: null };
  const alias = p.aliases.find((a) => key(a).includes(q)) ?? null;
  return { match: Boolean(alias), alias };
}

/** Tên nơi làm việc để hiển thị: rỗng = "Toàn quốc". */
export function provinceLabel(provinces: ProvinceOpt[], id: string | null | undefined): string {
  if (!id) return NATIONWIDE_LABEL;
  return provinces.find((p) => p.id === id)?.name ?? "(tỉnh/thành đã xoá)";
}

/** Lỗi theo đường dẫn trường như `zodFieldErrors` trả về: "name", "items.0.label"... */
export type FieldErrors = Record<string, string>;

/* ---------- tiện ích đọc dữ liệu lỏng (output AI có thể thiếu/sai kiểu) ---------- */

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const list = (v: unknown): string[] =>
  Array.isArray(v)
    ? v
        .map(str)
        .map((s) => s.trim())
        .filter(Boolean)
    : typeof v === "string"
      ? v
          .split(/[,\n]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
const num = (v: unknown, def: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
};
const seniority = (v: unknown): Seniority | "" =>
  (SENIORITIES as readonly string[]).includes(str(v)) ? (str(v) as Seniority) : "";

let uidSeq = 0;
/** Khoá React ổn định cho dòng có thể sắp xếp (không gửi lên server). */
export const newUid = () => `k${Date.now().toString(36)}${(uidSeq++).toString(36)}`;

/* ---------------- Vị trí ---------------- */

export type RoleFormValue = {
  fieldId: string;
  name: string;
  slug: string;
  aliases: string[];
  summary: string;
  levels: Seniority[];
  keywords: string[];
};

export function roleFormFromData(data?: unknown): RoleFormValue {
  const d = obj(data);
  return {
    fieldId: str(d.fieldId),
    name: str(d.name),
    slug: str(d.slug),
    aliases: list(d.aliases),
    summary: str(d.summary),
    levels: list(d.levels).filter((s): s is Seniority => (SENIORITIES as readonly string[]).includes(s)),
    keywords: list(d.keywords),
  };
}

export function toRoleData(v: RoleFormValue) {
  return { ...v, slug: v.slug.trim() || undefined, summary: v.summary.trim() || null };
}

/* ---------------- Công ty ---------------- */

export type CompanyFormValue = {
  name: string;
  slug: string;
  aliases: string[];
  fieldId: string;
  website: string;
  size: string;
  overview: string;
  culture: string;
  hiringProcess: string;
  notes: string;
  sources: Array<{ label: string; url: string }>;
  /** Nơi làm việc / văn phòng tuyển dụng (id tỉnh/thành). */
  provinceIds: string[];
};

export function companyFormFromData(data?: unknown): CompanyFormValue {
  const d = obj(data);
  return {
    name: str(d.name),
    slug: str(d.slug),
    aliases: list(d.aliases),
    fieldId: str(d.fieldId),
    website: str(d.website),
    size: str(d.size),
    overview: str(d.overview),
    culture: str(d.culture),
    hiringProcess: str(d.hiringProcess),
    notes: str(d.notes),
    sources: (Array.isArray(d.sources) ? d.sources : []).map((s) => ({
      label: str(obj(s).label),
      url: str(obj(s).url),
    })),
    // Dữ liệu form/bản nháp: provinceIds; bản ghi DB kèm quan hệ: provinces [{ id }].
    provinceIds: Array.from(
      new Set(
        Array.isArray(d.provinceIds)
          ? list(d.provinceIds)
          : (Array.isArray(d.provinces) ? d.provinces : []).map((p) => str(obj(p).id)).filter(Boolean),
      ),
    ),
  };
}

export function toCompanyData(v: CompanyFormValue) {
  return {
    ...v,
    slug: v.slug.trim() || undefined,
    fieldId: v.fieldId || null,
    website: v.website.trim(),
    sources: v.sources.filter((s) => s.label.trim() || s.url.trim()),
  };
}

/* ---------------- Tiêu chí ---------------- */

export type CriterionFormItem = Omit<CriterionItem, "kind"> & { kind: CriterionItem["kind"]; uid: string };

/**
 * Bộ tiêu chí: admin chọn rõ ngành (bắt buộc) → vị trí (thuộc ngành, tuỳ chọn) → công ty (tuỳ chọn)
 * → nơi làm việc ("" = Toàn quốc) → cấp bậc. Mức (Ngành/Vị trí/Công ty) suy ra bằng `criteriaScopeOf`.
 */
export type CriteriaFormValue = {
  fieldId: string;
  /** "" = mọi vị trí trong ngành */
  roleId: string;
  /** "" = không gắn công ty */
  companyId: string;
  /** "" = Toàn quốc */
  provinceId: string;
  /** "" = mọi cấp bậc */
  seniority: Seniority | "";
  title: string;
  summary: string;
  items: CriterionFormItem[];
  keywords: string[];
};

export function emptyCriterion(): CriterionFormItem {
  return { uid: newUid(), label: "", description: "", importance: 3, kind: "must", keywords: [], evidence: "" };
}

export function criteriaFormFromData(data?: unknown): CriteriaFormValue {
  const d = obj(data);
  const items = (Array.isArray(d.items) ? d.items : []).map((raw): CriterionFormItem => {
    const it = obj(raw);
    const kind = str(it.kind);
    return {
      uid: newUid(),
      label: str(it.label),
      description: str(it.description),
      importance: num(it.importance, 3, 1, 5),
      kind: (CRITERION_KINDS as readonly string[]).includes(kind) ? (kind as CriterionItem["kind"]) : "must",
      keywords: list(it.keywords),
      evidence: str(it.evidence),
    };
  });
  return {
    fieldId: str(d.fieldId),
    roleId: str(d.roleId),
    companyId: str(d.companyId),
    provinceId: str(d.provinceId),
    seniority: seniority(d.seniority),
    title: str(d.title),
    summary: str(d.summary),
    items: items.length ? items : [emptyCriterion()],
    keywords: list(d.keywords),
  };
}

export function toCriteriaData(v: CriteriaFormValue) {
  return {
    fieldId: v.fieldId,
    roleId: v.roleId || null,
    companyId: v.companyId || null,
    provinceId: v.provinceId || null,
    seniority: v.seniority || null,
    title: v.title,
    summary: v.summary.trim() || null,
    items: v.items.map(({ uid: _uid, ...it }) => it),
    keywords: v.keywords,
  };
}

/* ---------------- Bố cục CV ---------------- */

export type GuidelineFormSection = GuidelineSection & { uid: string };

export type GuidelineFormValue = {
  fieldId: string;
  roleId: string;
  seniority: Seniority | "";
  title: string;
  summary: string;
  pages: number;
  sections: GuidelineFormSection[];
  tips: string[];
  pitfalls: string[];
  sampleLines: string[];
  templateSlugs: string[];
};

export const DEFAULT_SECTION_ORDER: Array<(typeof SECTION_KEYS)[number]> = [
  "summary",
  "experience",
  "skills",
  "education",
];

export function newSection(key: (typeof SECTION_KEYS)[number]): GuidelineFormSection {
  return { uid: newUid(), key, label: "", required: false, tips: "", maxItems: 0 };
}

export function guidelineFormFromData(data?: unknown): GuidelineFormValue {
  const d = obj(data);
  const sections = (Array.isArray(d.sections) ? d.sections : [])
    .map(obj)
    .filter((s) => (SECTION_KEYS as readonly string[]).includes(str(s.key)))
    .map((s): GuidelineFormSection => ({
      uid: newUid(),
      key: str(s.key) as GuidelineSection["key"],
      label: str(s.label),
      required: s.required === true,
      tips: str(s.tips),
      maxItems: num(s.maxItems, 0, 0, 20),
    }));
  return {
    fieldId: str(d.fieldId),
    roleId: str(d.roleId),
    seniority: seniority(d.seniority),
    title: str(d.title),
    summary: str(d.summary),
    pages: num(d.pages, 1, 1, 3),
    sections: sections.length ? sections : DEFAULT_SECTION_ORDER.map(newSection),
    tips: list(Array.isArray(d.tips) ? d.tips : []),
    pitfalls: list(Array.isArray(d.pitfalls) ? d.pitfalls : []),
    sampleLines: list(Array.isArray(d.sampleLines) ? d.sampleLines : []),
    templateSlugs: list(d.templateSlugs),
  };
}

export function toGuidelineData(v: GuidelineFormValue) {
  return {
    fieldId: v.fieldId || null,
    roleId: v.roleId || null,
    seniority: v.seniority || null,
    title: v.title,
    summary: v.summary.trim() || null,
    pages: v.pages,
    sections: v.sections.map(({ uid: _uid, ...s }) => s),
    tips: v.tips.map((s) => s.trim()).filter(Boolean),
    pitfalls: v.pitfalls.map((s) => s.trim()).filter(Boolean),
    sampleLines: v.sampleLines.map((s) => s.trim()).filter(Boolean),
    templateSlugs: v.templateSlugs,
  };
}
