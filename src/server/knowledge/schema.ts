import { z } from "zod";
import { SECTION_KEYS, SECTION_LABELS_VI, SENIORITIES, SENIORITY_LABELS } from "@/server/ai/schemas";

/**
 * Kiểu dữ liệu dùng chung cho kho tri thức tuyển dụng (Admin CRUD, nhập liệu AI, MCP).
 * File thuần (không "server-only") để form phía client dùng lại được.
 * Không chứa dữ liệu ứng viên.
 */

export { SECTION_KEYS, SECTION_LABELS_VI, SENIORITIES, SENIORITY_LABELS };
export type Seniority = (typeof SENIORITIES)[number];

export const KNOWLEDGE_STATUS_LABELS = {
  DRAFT: "Bản nháp",
  PUBLISHED: "Đã xuất bản",
  ARCHIVED: "Lưu trữ",
} as const;

export const CRITERIA_SCOPE_LABELS = {
  FIELD: "Ngành",
  ROLE: "Vị trí",
  COMPANY: "Công ty",
} as const;

export const CRITERION_KINDS = ["must", "nice", "redflag"] as const;
export const CRITERION_KIND_LABELS: Record<(typeof CRITERION_KINDS)[number], string> = {
  must: "Bắt buộc",
  nice: "Điểm cộng",
  redflag: "Điểm trừ / cần tránh",
};

const shortText = (max: number) => z.string().trim().max(max);
const stringList = (maxItems: number, maxLen = 120) =>
  z
    .union([z.array(z.string()), z.string()])
    .transform((v) => (Array.isArray(v) ? v : v.split(/[,\n]/)))
    .transform((arr) => Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean))).slice(0, maxItems))
    .pipe(z.array(z.string().max(maxLen)));

export const seniorityList = z
  .array(z.string())
  .transform((arr) => arr.filter((s): s is Seniority => (SENIORITIES as readonly string[]).includes(s)))
  .default([]);

/** 1 tiêu chí tuyển dụng. importance = số sao 1-5 (mức quan trọng với nhà tuyển dụng). */
export const criterionItemSchema = z.object({
  label: shortText(120).min(2, "Nhập tên tiêu chí"),
  description: shortText(600).default(""),
  importance: z.coerce.number().int().min(1).max(5).default(3),
  kind: z.enum(CRITERION_KINDS).default("must"),
  keywords: stringList(15, 60).default([]),
  /** Cách thể hiện trên CV để nhà tuyển dụng thấy được tiêu chí này. */
  evidence: shortText(400).default(""),
});
export type CriterionItem = z.infer<typeof criterionItemSchema>;
export const criterionItemsSchema = z.array(criterionItemSchema).max(40);

/** 1 mục trong bố cục CV chuẩn. */
export const guidelineSectionSchema = z.object({
  key: z.enum(SECTION_KEYS),
  label: shortText(60).default(""),
  required: z.boolean().default(false),
  tips: shortText(500).default(""),
  maxItems: z.coerce.number().int().min(0).max(20).default(0), // 0 = không giới hạn
});
export type GuidelineSection = z.infer<typeof guidelineSectionSchema>;
export const guidelineSectionsSchema = z.array(guidelineSectionSchema).max(SECTION_KEYS.length);

/**
 * Link http(s). `z.string().url()` của Zod chấp nhận mọi scheme (javascript:, data:, file:...) nên phải
 * giới hạn scheme - link này hiển thị cho admin và trả về cho ứng dụng AI của người dùng qua MCP.
 */
const httpUrl = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => {
      try {
        const u = new URL(v);
        return (u.protocol === "http:" || u.protocol === "https:") && Boolean(u.hostname);
      } catch {
        return false;
      }
    }, message);

export const companySourceSchema = z.object({
  label: shortText(120).min(1, "Nhập tên nguồn"),
  url: httpUrl(500, "Link chưa đúng định dạng (bắt đầu bằng https://)").optional().or(z.literal("")),
});
export const companySourcesSchema = z.array(companySourceSchema).max(10);

/* ---------- Dữ liệu từng loại (dùng cho form Admin + output AI nhập liệu + bản nháp) ---------- */

export const roleDataSchema = z.object({
  fieldId: z.string().min(1, "Chọn ngành"),
  name: shortText(120).min(2, "Nhập tên vị trí"),
  slug: shortText(80).optional(),
  aliases: stringList(20, 80).default([]),
  summary: shortText(1000).optional().nullable(),
  levels: seniorityList,
  keywords: stringList(40, 60).default([]),
});
export type RoleData = z.infer<typeof roleDataSchema>;

export const companyDataSchema = z.object({
  name: shortText(160).min(2, "Nhập tên công ty"),
  slug: shortText(80).optional(),
  aliases: stringList(10, 120).default([]),
  fieldId: z.string().optional().nullable(),
  website: httpUrl(300, "Website chưa đúng định dạng (bắt đầu bằng https://)").optional().or(z.literal("")).nullable(),
  size: shortText(60).optional().nullable(),
  overview: shortText(3000).optional().nullable(),
  culture: shortText(3000).optional().nullable(),
  hiringProcess: shortText(3000).optional().nullable(),
  notes: shortText(3000).optional().nullable(),
  sources: companySourcesSchema.default([]),
  /** Nơi làm việc / văn phòng tuyển dụng (id Province). Rỗng = chưa rõ. */
  provinceIds: z.array(z.string().min(1)).max(40).default([]),
});
export type CompanyData = z.infer<typeof companyDataSchema>;

/**
 * Bộ tiêu chí tuyển dụng: admin chọn RÕ ngành (bắt buộc), vị trí, công ty, nơi làm việc (null = Toàn quốc), cấp bậc.
 * `scope` (FIELD/ROLE/COMPANY) không còn nhập tay - suy ra bằng `criteriaScopeOf()` (mức cụ thể nhất được chọn).
 * Trường `scope` cũ trong dữ liệu gửi lên (bản nháp AI, form cũ) được bỏ qua.
 */
export const criteriaDataSchema = z
  .object({
    fieldId: z.string({ error: "Chọn ngành" }).min(1, "Chọn ngành"),
    roleId: z.string().optional().nullable(),
    companyId: z.string().optional().nullable(),
    /** Nơi làm việc - null/rỗng = Toàn quốc */
    provinceId: z.string().optional().nullable(),
    seniority: z.enum(SENIORITIES).optional().nullable(),
    title: shortText(160).min(2, "Nhập tiêu đề"),
    summary: shortText(1500).optional().nullable(),
    items: criterionItemsSchema.min(1, "Thêm ít nhất 1 tiêu chí"),
    keywords: stringList(60, 60).default([]),
  })
  .transform((v) => ({
    ...v,
    roleId: v.roleId || null,
    companyId: v.companyId || null,
    provinceId: v.provinceId || null,
    seniority: v.seniority ?? null,
  }));
export type CriteriaData = z.infer<typeof criteriaDataSchema>;

/** Phạm vi suy ra từ lựa chọn cụ thể nhất: có công ty → COMPANY, có vị trí → ROLE, còn lại → FIELD. */
export function criteriaScopeOf(v: { roleId?: string | null; companyId?: string | null }): "FIELD" | "ROLE" | "COMPANY" {
  return v.companyId ? "COMPANY" : v.roleId ? "ROLE" : "FIELD";
}

/** Nhãn nơi làm việc khi provinceId rỗng. */
export const NATIONWIDE_LABEL = "Toàn quốc";

export const guidelineDataSchema = z
  .object({
    fieldId: z.string().optional().nullable(),
    roleId: z.string().optional().nullable(),
    seniority: z.enum(SENIORITIES).optional().nullable(),
    title: shortText(160).min(2, "Nhập tiêu đề"),
    summary: shortText(1500).optional().nullable(),
    pages: z.coerce.number().int().min(1).max(3).default(1),
    sections: guidelineSectionsSchema.min(1, "Thêm ít nhất 1 mục"),
    tips: stringList(20, 300).default([]),
    pitfalls: stringList(20, 300).default([]),
    /** Câu mẫu chỉ có chỗ trống {{bien}}, không chứa dữ kiện cụ thể. */
    sampleLines: stringList(20, 300).default([]),
    templateSlugs: stringList(10, 80).default([]),
  })
  .superRefine((v, ctx) => {
    if (!v.fieldId && !v.roleId) ctx.addIssue({ code: "custom", path: ["roleId"], message: "Chọn ngành hoặc vị trí" });
  });
export type GuidelineData = z.infer<typeof guidelineDataSchema>;

export const KNOWLEDGE_ENTITY_TYPES = ["role", "company", "criteria", "guideline"] as const;
export type KnowledgeEntityType = (typeof KNOWLEDGE_ENTITY_TYPES)[number];
export const KNOWLEDGE_ENTITY_LABELS: Record<KnowledgeEntityType, string> = {
  role: "Vị trí",
  company: "Công ty",
  criteria: "Tiêu chí tuyển dụng",
  guideline: "Bố cục CV",
};
