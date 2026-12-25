import { z } from "zod";

/** Schema output AI. Không có trường nào chứa dữ liệu ứng viên. */

export const SECTION_KEYS = [
  "summary",
  "experience",
  "projects",
  "education",
  "skills",
  "certificates",
  "languages",
  "activities",
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const SECTION_LABELS_VI: Record<SectionKey, string> = {
  summary: "Tóm tắt",
  experience: "Kinh nghiệm làm việc",
  projects: "Dự án",
  education: "Học vấn",
  skills: "Kỹ năng",
  certificates: "Chứng chỉ",
  languages: "Ngoại ngữ",
  activities: "Hoạt động",
};

export const SECTION_LABELS_EN: Record<SectionKey, string> = {
  summary: "Summary",
  experience: "Work Experience",
  projects: "Projects",
  education: "Education",
  skills: "Skills",
  certificates: "Certificates",
  languages: "Languages",
  activities: "Activities",
};

export const SENIORITIES = ["intern", "fresher", "junior", "middle", "senior", "lead", "manager"] as const;
export const SENIORITY_LABELS: Record<(typeof SENIORITIES)[number], string> = {
  intern: "Thực tập",
  fresher: "Fresher",
  junior: "Junior",
  middle: "Middle",
  senior: "Senior",
  lead: "Trưởng nhóm",
  manager: "Quản lý",
};

export const CRITERIA_TYPES = [
  "skill",
  "experience_domain",
  "years",
  "education",
  "certificate",
  "language",
  "soft_skill",
  "tool",
] as const;

export const FONT_PAIRINGS = ["inter", "be-vietnam-pro", "roboto", "merriweather", "playfair", "jakarta"] as const;
export const DENSITIES = ["compact", "normal", "airy"] as const;
export const HEADER_STYLES = ["classic", "band", "minimal"] as const;

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Màu phải ở dạng #RRGGBB")
  .transform((s) => s.toLowerCase());

const lenient = <T extends readonly [string, ...string[]]>(values: T, fallback: T[number]) =>
  z
    .string()
    .transform((s) => s.trim().toLowerCase())
    .pipe(z.string())
    .transform((s) => ((values as readonly string[]).includes(s) ? (s as T[number]) : fallback));

export const designSchema = z.object({
  accentColor: hexColor.catch("#1e3a8a"),
  fontPairing: lenient(FONT_PAIRINGS, "inter").catch("inter"),
  density: lenient(DENSITIES, "normal").catch("normal"),
  showPhoto: z.boolean().catch(false),
  headerStyle: lenient(HEADER_STYLES, "classic").catch("classic"),
});
export type CvDesign = z.infer<typeof designSchema>;

export const criterionSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(140),
  weight: z.number().min(0).max(1),
  type: lenient(CRITERIA_TYPES, "skill"),
  keywords: z.array(z.string().min(1).max(60)).max(15).default([]),
  mustHave: z.boolean().default(false),
});
export type Criterion = z.infer<typeof criterionSchema>;

export const jdAnalysisSchema = z
  .object({
    jobTitle: z.string().min(1).max(140),
    seniority: lenient(SENIORITIES, "junior"),
    fields: z.array(z.string().max(60)).max(5).default([]),
    language: z.enum(["vi", "en"]).catch("vi"),
    criteria: z.array(criterionSchema).min(1).max(12),
    atsKeywords: z.array(z.string().min(1).max(60)).max(30).default([]),
    sectionPriority: z.array(z.enum(SECTION_KEYS)).default(["summary", "experience", "skills", "education"]),
    tone: lenient(["formal", "dynamic", "creative", "technical"] as const, "formal"),
    writingTips: z.array(z.string().max(240)).max(8).default([]),
    designSuggestion: designSchema.extend({ rationale: z.string().max(300).default("") }),
    recommendedTemplates: z.array(z.string().max(60)).max(4).default([]),
  })
  .transform((a) => {
    const total = a.criteria.reduce((s, c) => s + c.weight, 0) || 1;
    return { ...a, criteria: a.criteria.map((c) => ({ ...c, weight: Math.round((c.weight / total) * 100) / 100 })) };
  });
export type JdAnalysis = z.infer<typeof jdAnalysisSchema>;

export const cvBlueprintSchema = z.object({
  sectionOrder: z.array(z.enum(SECTION_KEYS)).min(1),
  headline: z.string().max(200).default("{{profile.targetTitle}}"),
  summaryVariants: z.array(z.string().min(1).max(420)).min(1).max(3),
  sectionTitles: z.partialRecord(z.enum(SECTION_KEYS), z.string().max(40)).default({}),
  skillGroups: z
    .array(z.object({ title: z.string().min(1).max(40), criteriaIds: z.array(z.string()).default([]) }))
    .max(5)
    .default([]),
  design: designSchema,
});
export type CvBlueprint = z.infer<typeof cvBlueprintSchema>;

/* ---------------- Nhập liệu tri thức (knowledge_extract) ----------------
 * Output AI khi đọc tài liệu nguồn của admin (tin tuyển dụng, bài viết công khai...) → tri thức tuyển dụng.
 * Không có trường nào về ứng viên. Schema "dễ tính": chuỗi quá dài bị cắt, phần tử sai bị bỏ thay vì
 * làm hỏng cả kết quả; tham chiếu ngành/vị trí/công ty là slug hoặc tên (chuẩn hoá ở ingest-match.ts).
 */

const looseText = (max: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : ""));

const looseList = (maxItems: number, maxLen: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => {
      const arr: unknown[] = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,\n;]/) : [];
      const out = arr.filter((s): s is string => typeof s === "string").map((s) => s.trim().slice(0, maxLen));
      return Array.from(new Set(out.filter(Boolean))).slice(0, maxItems);
    });

/** Mảng mà phần tử sai schema bị bỏ qua (không làm hỏng cả output). */
const looseArray = <T>(item: z.ZodType<T>, max: number) =>
  z
    .unknown()
    .optional()
    .transform((v): T[] =>
      (Array.isArray(v) ? v : [])
        .flatMap((x) => {
          const r = item.safeParse(x);
          return r.success ? [r.data] : [];
        })
        .slice(0, max),
    );

const looseEnum = <T extends readonly [string, ...string[]]>(values: T, fallback: T[number] | null) =>
  z
    .unknown()
    .optional()
    .transform((v): T[number] | null => {
      const s = typeof v === "string" ? v.trim().toLowerCase() : "";
      return (values as readonly string[]).includes(s) ? (s as T[number]) : fallback;
    });

const looseInt = (min: number, max: number, def: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => {
      const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
    });

export const extractedRoleSchema = z
  .object({
    name: looseText(160),
    /** slug ngành trong taxonomy (hoặc rỗng) */
    field: looseText(80),
    aliases: looseList(10, 80),
    summary: looseText(800),
    levels: looseList(7, 20),
    keywords: looseList(25, 60),
  })
  .refine((o) => o.name.length >= 2);

export const extractedCompanySchema = z
  .object({
    name: looseText(160),
    field: looseText(80),
    aliases: looseList(8, 120),
    website: looseText(300),
    size: looseText(60),
    overview: looseText(2000),
    culture: looseText(2000),
    hiringProcess: looseText(2000),
    notes: looseText(2000),
    /** Nơi làm việc / văn phòng: slug hoặc tên tỉnh/thành trong PROVINCES (chuẩn hoá ở ingest-match.ts). */
    locations: looseList(10, 80),
  })
  .refine((o) => o.name.length >= 2);

export const extractedCriterionSchema = z
  .object({
    label: looseText(120),
    description: looseText(500),
    importance: looseInt(1, 5, 3),
    kind: looseEnum(["must", "nice", "redflag"] as const, "must"),
    keywords: looseList(10, 60),
    evidence: looseText(400),
  })
  .refine((c) => c.label.length >= 2);

export const extractedCriteriaSchema = z
  .object({
    scope: looseEnum(["field", "role", "company"] as const, "role"),
    field: looseText(80),
    role: looseText(160),
    company: looseText(160),
    /** 1 tỉnh/thành (slug hoặc tên trong PROVINCES); rỗng = Toàn quốc. */
    location: looseText(80),
    seniority: looseEnum(SENIORITIES, null),
    title: looseText(160),
    summary: looseText(1200),
    keywords: looseList(30, 60),
    items: looseArray(extractedCriterionSchema, 15),
  })
  .refine((c) => c.items.length > 0);

export const extractedSectionSchema = z
  .object({
    key: looseEnum(SECTION_KEYS, null),
    label: looseText(60),
    required: z
      .unknown()
      .optional()
      .transform((v) => v === true),
    tips: looseText(400),
    maxItems: looseInt(0, 20, 0),
  })
  .refine((s) => s.key !== null)
  .transform((s) => ({ ...s, key: s.key as SectionKey }));

export const extractedGuidelineSchema = z
  .object({
    field: looseText(80),
    role: looseText(160),
    seniority: looseEnum(SENIORITIES, null),
    title: looseText(160),
    summary: looseText(1200),
    pages: looseInt(1, 3, 1),
    sections: looseArray(extractedSectionSchema, SECTION_KEYS.length),
    tips: looseList(10, 300),
    pitfalls: looseList(10, 300),
    sampleLines: looseList(10, 300),
  })
  .refine((g) => g.sections.length > 0);

export const knowledgeExtractSchema = z.object({
  roles: looseArray(extractedRoleSchema, 10),
  companies: looseArray(extractedCompanySchema, 5),
  criteria: looseArray(extractedCriteriaSchema, 10),
  guidelines: looseArray(extractedGuidelineSchema, 5),
  notes: looseText(1000),
});
export type KnowledgeExtract = z.infer<typeof knowledgeExtractSchema>;
export type ExtractedRole = z.infer<typeof extractedRoleSchema>;
export type ExtractedCompany = z.infer<typeof extractedCompanySchema>;
export type ExtractedCriteria = z.infer<typeof extractedCriteriaSchema>;
export type ExtractedGuideline = z.infer<typeof extractedGuidelineSchema>;

/** Tác vụ AI hệ thống hỗ trợ - mỗi tác vụ có prompt riêng trong bảng Prompt. */
export const AI_TASKS = ["jd_analysis", "cv_blueprint", "knowledge_extract", "job_draft", "job_brief"] as const;
export type AiTask = (typeof AI_TASKS)[number] | "health_check";
