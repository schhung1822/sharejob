import { z } from "zod";
import { DENSITIES, FONT_PAIRINGS, HEADER_STYLES, SECTION_KEYS, type SectionKey } from "@/server/ai/schemas";

/** Kiểu dữ liệu của luồng CV. Không chứa giá trị hồ sơ ngoài CvContent (được mã hoá khi lưu). */

export const TEMPLATE_CATEGORIES = ["vietnam", "international", "industry", "level"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];
export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  vietnam: "Việt Nam",
  international: "Quốc tế",
  industry: "Theo ngành",
  level: "Theo cấp bậc",
};

/** Cấp bậc của mẫu (nhóm "Theo cấp bậc"). */
export const TEMPLATE_LEVELS = ["intern", "junior", "senior", "lead", "manager", "expert"] as const;
export type TemplateLevel = (typeof TEMPLATE_LEVELS)[number];
export const TEMPLATE_LEVEL_LABELS: Record<TemplateLevel, string> = {
  intern: "Intern",
  junior: "Junior",
  senior: "Senior",
  lead: "Leader",
  manager: "Manager",
  expert: "Chuyên gia",
};
/** Cấp bậc JD (AI phân tích) → cấp bậc mẫu nên gợi ý. */
export const SENIORITY_TO_LEVELS: Record<string, TemplateLevel[]> = {
  intern: ["intern"],
  fresher: ["intern", "junior"],
  junior: ["junior"],
  middle: ["junior", "senior"],
  senior: ["senior", "expert"],
  lead: ["lead", "expert"],
  manager: ["manager"],
};

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Màu dạng #RRGGBB");

export const templateManifestSchema = z.object({
  columns: z.union([z.literal(1), z.literal(2)]).default(1),
  sections: z
    .array(
      z.object({
        key: z.enum(SECTION_KEYS),
        maxItems: z.number().int().min(1).max(20).default(6),
        maxBullets: z.number().int().min(0).max(10).default(4),
      }),
    )
    .min(1),
  summaryMaxChars: z.number().int().min(80).max(800).default(360),
  /** Mục luôn đặt lên đầu theo chuẩn của mẫu (VD Harvard: Học vấn trước) - sắp ngay trong HTML để ATS đọc đúng thứ tự. */
  leadSections: z.array(z.enum(SECTION_KEYS)).max(8).default([]),
  supportsPhoto: z.boolean().default(false),
  atsFriendly: z.boolean().default(true),
  // Phân loại thư viện mẫu (không đổi schema DB - lưu trong manifest JSON)
  category: z.enum(TEMPLATE_CATEGORIES).default("vietnam"),
  level: z.enum(TEMPLATE_LEVELS).optional(),
  region: z.string().trim().max(8).default("VN"),
  language: z.enum(["vi", "en"]).default("vi"),
  tags: z.array(z.string().trim().max(40)).max(12).default([]),
  standardNote: z.string().trim().max(300).default(""),
  recommendedFor: z
    .object({
      seniority: z.array(z.string().max(20)).max(8).default([]),
      fields: z.array(z.string().max(60)).max(12).default([]),
    })
    .default({ seniority: [], fields: [] }),
});
export type TemplateManifest = z.infer<typeof templateManifestSchema>;
export type TemplateManifestInput = z.input<typeof templateManifestSchema>;

export const designTokensSchema = z.object({
  palette: z.array(hex).min(1).max(10),
  defaultAccent: hex,
  fonts: z.array(z.enum(FONT_PAIRINGS)).min(1),
  defaultFont: z.enum(FONT_PAIRINGS),
  densities: z.array(z.enum(DENSITIES)).min(1).default(["compact", "normal", "airy"]),
  headerStyles: z.array(z.enum(HEADER_STYLES)).min(1).default(["classic"]),
});
export type DesignTokens = z.infer<typeof designTokensSchema>;

export const cvDesignStateSchema = z.object({
  accentColor: hex,
  fontPairing: z.enum(FONT_PAIRINGS),
  density: z.enum(DENSITIES),
  headerStyle: z.enum(HEADER_STYLES),
  showPhoto: z.boolean(),
});
export type CvDesignState = z.infer<typeof cvDesignStateSchema>;

const str = (max: number) => z.string().max(max).default("");
const bullets = z.array(z.string().max(400)).max(12).default([]);

/** Nội dung CV đã ghép (ảnh chụp tại thời điểm tạo). Tên trường trùng tên biến để hiển thị "biến dữ liệu". */
export const cvContentSchema = z.object({
  lang: z.enum(["vi", "en"]).default("vi"),
  profile: z.object({
    fullName: str(120),
    targetTitle: str(160),
    workEmail: str(200),
    phone: str(30),
    city: str(80),
    links: z.object({ linkedin: str(300), portfolio: str(300), github: str(300) }),
    avatar: z.string().max(2_000_000).default(""),
  }),
  headline: str(300),
  headlineTpl: str(300),
  summaries: z.array(z.string().max(1000)).max(3).default([]),
  summaryTpls: z.array(z.string().max(1000)).max(3).default([]),
  sectionOrder: z.array(z.enum(SECTION_KEYS)).default([]),
  sectionTitles: z.partialRecord(z.enum(SECTION_KEYS), z.string().max(60)).default({}),
  experience: z
    .array(
      z.object({
        company: str(200),
        title: str(160),
        period: str(60),
        location: str(100),
        bullets,
      }),
    )
    .max(20)
    .default([]),
  projects: z
    .array(z.object({ name: str(200), role: str(120), link: str(300), bullets }))
    .max(20)
    .default([]),
  education: z
    .array(
      z.object({
        school: str(200),
        major: str(160),
        degree: str(100),
        period: str(40),
        gpa: str(30),
        honors: str(240),
      }),
    )
    .max(10)
    .default([]),
  skillGroups: z
    .array(z.object({ title: str(60), items: z.array(z.string().max(80)).max(30) }))
    .max(8)
    .default([]),
  languages: z
    .array(z.object({ name: str(60), level: str(80) }))
    .max(10)
    .default([]),
  certificates: z
    .array(z.object({ name: str(200), issuer: str(160), year: str(10) }))
    .max(20)
    .default([]),
  activities: z
    .array(z.object({ name: str(200), role: str(120), bullets }))
    .max(20)
    .default([]),
});
export type CvContent = z.infer<typeof cvContentSchema>;

export type MatchCriterion = {
  id: string;
  label: string;
  weight: number;
  mustHave: boolean;
  covered: boolean;
  evidence: number;
};

export type MatchReport = {
  score: number; // 0-100, theo trọng số
  covered: number;
  total: number;
  criteria: MatchCriterion[];
};

export const SECTION_HAS_ITEMS: Record<SectionKey, boolean> = {
  summary: false,
  experience: true,
  projects: true,
  education: true,
  skills: true,
  certificates: true,
  languages: true,
  activities: true,
};
