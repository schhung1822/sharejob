/**
 * Chống bịa thông tin: mọi câu AI viết chỉ được gồm từ nối chung + biến trong whitelist.
 * - Placeholder lạ → từ chối.
 * - Văn bản ngoài placeholder có chữ số, %, email/URL, tên riêng viết hoa giữa câu,
 *   hoặc từ khoá kỹ năng/công cụ của JD viết bằng chữ → từ chối.
 * - Khi điền: câu có biến rỗng → bỏ cả câu.
 */
import { SECTION_KEYS, type CvBlueprint, type JdAnalysis, type SectionKey } from "@/server/ai/schemas";
import { containsTerm, norm } from "./matcher";
import type { DesignTokens, TemplateManifest } from "./types";

export const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

const WHITELIST: RegExp[] = [
  /^profile\.(fullName|targetTitle|city)$/,
  /^derived\.(yearsTotal|topFieldLabel|fieldsLabel)$/,
  /^derived\.matchedSkills\.[0-4]$/,
  /^derived\.yearsInField\.[a-z0-9-]+$/,
  /^education\.[0-1]\.(school|major|degree)$/,
  /^experience\.[0-1]\.(title|company)$/,
];

export function isAllowedVariable(name: string): boolean {
  return WHITELIST.some((re) => re.test(name));
}

export function listAllowedVariables(availability: Record<string, boolean>): string[] {
  return Object.keys(availability).filter(isAllowedVariable);
}

const ALLOWED_CAPS = new Set(["CV", "AI", "IT", "HR", "KPI", "B2B", "B2C"]);

export type ValidationResult = { ok: true } | { ok: false; reason: string };

export function validateTemplateString(
  tpl: string,
  opts: { maxChars: number; jdTerms: string[]; available?: Record<string, boolean> },
): ValidationResult {
  if (!tpl.trim()) return { ok: false, reason: "rỗng" };
  if (tpl.length > opts.maxChars) return { ok: false, reason: "quá dài" };
  const vars = [...tpl.matchAll(PLACEHOLDER_RE)].map((m) => m[1]);
  for (const v of vars) {
    if (!isAllowedVariable(v)) return { ok: false, reason: `biến không được phép: ${v}` };
    if (opts.available && opts.available[v] === false) return { ok: false, reason: `biến không có dữ liệu: ${v}` };
  }
  if (/\{\{|\}\}/.test(tpl.replace(PLACEHOLDER_RE, ""))) return { ok: false, reason: "cú pháp biến sai" };
  const free = tpl.replace(PLACEHOLDER_RE, " ");
  if (/\d/.test(free)) return { ok: false, reason: "có chữ số ngoài biến" };
  if (/%|@|https?:|www\./i.test(free)) return { ok: false, reason: "có ký hiệu/đường dẫn ngoài biến" };
  // Tên riêng viết hoa giữa câu
  const sentences = free.split(/(?<=[.!?;:])\s+/);
  for (const s of sentences) {
    const words = s
      .trim()
      .split(/[\s,()/-]+/)
      .filter(Boolean);
    for (let i = 1; i < words.length; i++) {
      const w = words[i].replace(/[^\p{L}0-9+#]/gu, "");
      if (w.length > 1 && /^\p{Lu}/u.test(w) && !ALLOWED_CAPS.has(w))
        return { ok: false, reason: `tên riêng ngoài biến: ${w}` };
    }
  }
  // Từ khoá kỹ năng/công cụ của JD không được viết thẳng
  const freeNorm = norm(free);
  for (const t of opts.jdTerms) {
    if (norm(t).length >= 3 && containsTerm(freeNorm, t)) return { ok: false, reason: `từ khoá JD ngoài biến: ${t}` };
  }
  return { ok: true };
}

/** Điền biến; câu nào có biến rỗng thì bỏ cả câu. */
export function fillTemplateString(tpl: string, values: Record<string, string | number | undefined | null>): string {
  const sentences = tpl.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  for (const s of sentences) {
    let missing = false;
    const filled = s.replace(PLACEHOLDER_RE, (_m, name: string) => {
      const v = values[name];
      if (v === undefined || v === null || String(v).trim() === "" || v === 0) {
        missing = true;
        return "";
      }
      return String(v);
    });
    if (!missing && filled.trim()) out.push(filled.trim());
  }
  return out
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// ---------- Màu ----------

function luminance(hex: string): number {
  const c = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Màu nhấn phải đạt tương phản AA (≥ 4.5) trên nền trắng. */
export function isSafeAccent(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex) && contrastRatio(hex, "#ffffff") >= 4.5;
}

// ---------- Blueprint ----------

const DEFAULT_SUMMARIES: Record<"vi" | "en", string[]> = {
  vi: [
    "{{derived.yearsTotal}} năm kinh nghiệm {{derived.topFieldLabel}}, thế mạnh {{derived.matchedSkills.0}} và {{derived.matchedSkills.1}}.",
    "Định hướng phát triển ở vị trí {{profile.targetTitle}}, có nền tảng {{education.0.major}}.",
    "{{profile.targetTitle}} với kinh nghiệm {{derived.matchedSkills.0}}, {{derived.matchedSkills.1}} và {{derived.matchedSkills.2}}.",
  ],
  en: [
    "{{derived.yearsTotal}} years of experience in {{derived.topFieldLabel}}, strong in {{derived.matchedSkills.0}} and {{derived.matchedSkills.1}}.",
    "Aspiring {{profile.targetTitle}} with a background in {{education.0.major}}.",
    "{{profile.targetTitle}} experienced in {{derived.matchedSkills.0}}, {{derived.matchedSkills.1}} and {{derived.matchedSkills.2}}.",
  ],
};

export type SanitizedBlueprint = CvBlueprint & { rejected: Array<{ field: string; reason: string }> };

export function jdTermsOf(analysis: Pick<JdAnalysis, "criteria" | "atsKeywords">): string[] {
  return Array.from(new Set([...analysis.atsKeywords, ...analysis.criteria.flatMap((c) => c.keywords)]));
}

/**
 * Lọc blueprint của AI (hoặc tạo blueprint mặc định khi AI lỗi).
 * Chỉ giữ câu hợp lệ; thiếu thì dùng câu khung mặc định của hệ thống.
 */
export function sanitizeBlueprint(
  bp: CvBlueprint | null,
  ctx: {
    analysis: Pick<JdAnalysis, "criteria" | "atsKeywords" | "language" | "sectionPriority" | "designSuggestion">;
    manifest: TemplateManifest;
    tokens: DesignTokens;
    availability: Record<string, boolean>;
    nonEmptySections: Set<SectionKey>;
  },
): SanitizedBlueprint {
  const rejected: Array<{ field: string; reason: string }> = [];
  const lang = ctx.analysis.language;
  const jdTerms = jdTermsOf(ctx.analysis);
  const check = (field: string, tpl: string, maxChars: number) => {
    const r = validateTemplateString(tpl, { maxChars, jdTerms, available: ctx.availability });
    if (!r.ok) rejected.push({ field, reason: r.reason });
    return r.ok;
  };

  const supported = ctx.manifest.sections.map((s) => s.key);
  const usable = (k: SectionKey) => supported.includes(k) && (k === "summary" || ctx.nonEmptySections.has(k));
  const order: SectionKey[] = [];
  for (const k of [...(bp?.sectionOrder ?? []), ...ctx.analysis.sectionPriority, ...supported]) {
    if (SECTION_KEYS.includes(k) && usable(k) && !order.includes(k)) order.push(k);
  }

  const headline = bp?.headline && check("headline", bp.headline, 200) ? bp.headline : "{{profile.targetTitle}}";

  let summaries = (bp?.summaryVariants ?? []).filter((s, i) =>
    check(`summaryVariants.${i}`, s, ctx.manifest.summaryMaxChars),
  );
  if (summaries.length === 0) {
    summaries = DEFAULT_SUMMARIES[lang];
  }

  const titles: Partial<Record<SectionKey, string>> = {};
  for (const [k, v] of Object.entries(bp?.sectionTitles ?? {})) {
    const t = String(v ?? "").trim();
    if (t && t.length <= 40 && !/\d|\{\{/.test(t)) titles[k as SectionKey] = t;
  }

  const groups = (bp?.skillGroups ?? [])
    .filter((g) => g.title && !/\d|\{\{/.test(g.title) && g.title.length <= 40)
    .slice(0, 5);

  const suggested = bp?.design ?? ctx.analysis.designSuggestion;
  const accent = isSafeAccent(suggested.accentColor) ? suggested.accentColor : ctx.tokens.defaultAccent;
  const design = {
    accentColor: accent,
    fontPairing: ctx.tokens.fonts.includes(suggested.fontPairing) ? suggested.fontPairing : ctx.tokens.defaultFont,
    density: ctx.tokens.densities.includes(suggested.density) ? suggested.density : ctx.tokens.densities[0],
    showPhoto: Boolean(suggested.showPhoto && ctx.manifest.supportsPhoto),
    headerStyle: ctx.tokens.headerStyles.includes(suggested.headerStyle)
      ? suggested.headerStyle
      : ctx.tokens.headerStyles[0],
  };

  return {
    sectionOrder: order,
    headline,
    summaryVariants: summaries.slice(0, 3),
    sectionTitles: titles,
    skillGroups: groups,
    design,
    rejected,
  };
}
