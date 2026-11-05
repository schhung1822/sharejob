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

export const FONT_PAIRINGS = ["inter", "be-vietnam-pro", "roboto", "merriweather"] as const;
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

/** Tác vụ AI hệ thống hỗ trợ - mỗi tác vụ có prompt riêng trong bảng Prompt. */
export const AI_TASKS = ["jd_analysis", "cv_blueprint"] as const;
export type AiTask = (typeof AI_TASKS)[number] | "health_check";
