/**
 * Chống bịa thông tin: mọi câu AI viết chỉ được gồm từ nối chung + biến trong whitelist.
 * - Placeholder lạ → từ chối.
 * - Văn bản ngoài placeholder có chữ số, %, email/URL, tên riêng viết hoa giữa câu,
 *   hoặc từ khoá kỹ năng/công cụ của JD viết bằng chữ → từ chối.
 * - AI không được nói về số năm hay thâm niên: câu đó do hệ thống tự ghép từ hồ sơ (xem YEARS_SENTENCE).
 * - Khi điền: câu có biến rỗng → bỏ cả câu.
 */
import { SECTION_KEYS, type CvBlueprint, type JdAnalysis, type SectionKey } from "@/server/ai/schemas";
import { containsTerm, norm } from "./matcher";
import type { DesignTokens, TemplateManifest } from "./types";

export const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

const WHITELIST: RegExp[] = [
  /^profile\.(fullName|targetTitle|city)$/,
  /^derived\.(yearsTotal|yearsTopField|topFieldLabel|fieldsLabel)$/,
  /^derived\.matchedSkills\.[0-4]$/,
  /^derived\.yearsInField\.[a-z0-9-]+$/,
  /^education\.[0-1]\.(school|major|degree)$/,
  /^experience\.[0-1]\.(title|company)$/,
];

export function isAllowedVariable(name: string): boolean {
  return WHITELIST.some((re) => re.test(name));
}

/**
 * Biến số năm chỉ câu của hệ thống được dùng. Đi làm 9 năm trong đó 2 năm làm marketing mà AI tự viết câu thì có vô số
 * cách thành "9 năm kinh nghiệm marketing" (tách bằng dấu ngoặc, ghi lĩnh vực bằng chữ thường, "lĩnh vực này" ở câu
 * sau...), không quy tắc nào kiểm hết được.
 */
const YEARS_VARIABLE = /^derived\.(yearsTotal|yearsTopField|yearsInField\.[a-z0-9-]+)$/;

/** Biến được đưa cho AI và được phép có trong câu AI viết. */
export function isOfferedToAi(name: string): boolean {
  return isAllowedVariable(name) && !YEARS_VARIABLE.test(name);
}

export function listAllowedVariables(availability: Record<string, boolean>): string[] {
  return Object.keys(availability).filter(isOfferedToAi);
}

const ALLOWED_CAPS = new Set(["CV", "AI", "IT", "HR", "KPI", "B2B", "B2C"]);

export type ValidationResult = { ok: true } | { ok: false; reason: string };

/**
 * Số liệu viết bằng chữ ("five years", "ba năm", "gấp đôi", "phần trăm") - cũng là dữ kiện bịa như chữ số.
 * Tiếng Việt chỉ chặn số + đơn vị (vì "một", "ba", "năm" có nghĩa khác); tiếng Anh chặn số từ "two" trở lên.
 */
const EN_NUMBER_WORDS =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|dozens?|decades?|double[ds]?|tripled?|twice|percent|percentage)\b|\bone\s+(year|month|decade)/i;
// Không gồm "một" (= mạo từ "a": "tham gia một dự án") và "tư" ("đầu tư dự án"); "năm tháng" là thành ngữ
// ("qua năm tháng") nên "năm" không đi với "tháng". Số viết bằng chữ khác vẫn bị chặn ("năm năm", "ba dự án").
const VI_NUMBER_PHRASE =
  /(?:^|[^\p{L}])(?:(?:hai|ba|bốn|sáu|bảy|tám|chín|mười|mươi|chục|trăm|nghìn|ngàn|vạn|triệu|tỷ|tỉ)\s+(?:năm|tháng)|(?:hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|mươi|chục|trăm|nghìn|ngàn|vạn|triệu|tỷ|tỉ)\s+(?:năm|tuần|ngày|người|nhân sự|thành viên|dự án|khách hàng|sản phẩm|đối tác|lần|giải|chứng chỉ))(?![\p{L}])|phần trăm|gấp (?:đôi|ba|bốn|nhiều)|hàng (?:chục|trăm|nghìn|ngàn|triệu)/iu;

/** Nói về thời gian đi làm mà không cần con số ("nhiều năm", "lâu năm", "years of experience") - cũng là dữ kiện. */
const DURATION_PHRASE =
  /(?:^|[^\p{L}])(?:thâm niên|thập kỷ|thập niên|lâu năm|(?:nhiều|vài|mấy) năm|năm (?:kinh nghiệm|công tác|gắn bó))(?![\p{L}])|\b(?:years?|months?)\s+(?:of|in)\b|\b(?:many|several)\s+years\b|\bseniority\b|\bdecade/iu;

/** Chữ số (mọi hệ: ٣, ５, Ⅲ, ½), ký hiệu %/@, đường dẫn, số viết bằng chữ ngoài biến. */
function factualTokenIn(free: string): string | null {
  if (/\p{N}/u.test(free)) return "có chữ số ngoài biến";
  if (/[%％‰@＠]|https?:|www\.|\.(com|vn|net|org|io)\b/i.test(free)) return "có ký hiệu/đường dẫn ngoài biến";
  if (EN_NUMBER_WORDS.test(free) || VI_NUMBER_PHRASE.test(free)) return "có số liệu viết bằng chữ ngoài biến";
  if (DURATION_PHRASE.test(free.normalize("NFC"))) return "nói về số năm / thâm niên ngoài biến";
  return null;
}

/**
 * Tên riêng ngoài biến: từ viết hoa không ở đầu câu, từ viết hoa giữa từ ("iPhone", "McKinsey"),
 * hoặc từ viết HOA toàn bộ ("AWS") kể cả ở đầu câu - trừ ALLOWED_CAPS.
 * Tách từ theo mọi ký tự không phải chữ/số để không lách được bằng "tại:Google" hay "và—Google".
 */
function properNounIn(text: string): string | null {
  for (const sentence of text.split(/(?<=[.!?;:…])\s+/)) {
    const words = sentence.match(/[\p{L}\p{M}\p{N}+#]+/gu) ?? [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i].normalize("NFC");
      if (w.length < 2 || ALLOWED_CAPS.has(w)) continue;
      const upperStart = /^\p{Lu}/u.test(w);
      const innerUpper = /\p{Ll}\p{Lu}/u.test(w);
      const allUpper = upperStart && !/\p{Ll}/u.test(w);
      if ((i > 0 && upperStart) || innerUpper || allUpper) return w;
    }
  }
  return null;
}

/** Tiêu đề mục / nhóm kỹ năng do AI đặt: không số liệu, không ký hiệu/đường dẫn, không cú pháp biến. */
export function isSafeHeading(title: string, maxChars = 40): boolean {
  const t = title.trim();
  return Boolean(t) && t.length <= maxChars && !/[{}<>]/.test(t) && factualTokenIn(t) === null;
}

export function validateTemplateString(
  tpl: string,
  opts: { maxChars: number; jdTerms: string[]; available?: Record<string, boolean> },
): ValidationResult {
  if (!tpl.trim()) return { ok: false, reason: "rỗng" };
  if (tpl.length > opts.maxChars) return { ok: false, reason: "quá dài" };
  const vars = [...tpl.matchAll(PLACEHOLDER_RE)].map((m) => m[1]);
  for (const v of vars) {
    if (!isAllowedVariable(v)) return { ok: false, reason: `biến không được phép: ${v}` };
    if (!isOfferedToAi(v)) return { ok: false, reason: `số năm do hệ thống tự ghi: ${v}` };
    if (opts.available && opts.available[v] === false) return { ok: false, reason: `biến không có dữ liệu: ${v}` };
  }
  if (/[{}]/.test(tpl.replace(PLACEHOLDER_RE, ""))) return { ok: false, reason: "cú pháp biến sai" };
  const free = tpl.replace(PLACEHOLDER_RE, " ");
  const factual = factualTokenIn(free);
  if (factual) return { ok: false, reason: factual };
  // Tên riêng viết hoa: biến được thay bằng một từ thường để từ ngay sau biến không bị coi là "đầu câu"
  const proper = properNounIn(tpl.replace(PLACEHOLDER_RE, " bien "));
  if (proper) return { ok: false, reason: `tên riêng ngoài biến: ${proper}` };
  // Từ khoá kỹ năng/công cụ của JD không được viết thẳng
  const freeNorm = norm(free);
  for (const t of opts.jdTerms) {
    if (norm(t).length >= 3 && containsTerm(freeNorm, t)) return { ok: false, reason: `từ khoá JD ngoài biến: ${t}` };
  }
  return { ok: true };
}

const SENTENCE_SPLIT = /(?<=[.!?])\s+/;

/** Điền biến; câu nào có biến rỗng thì bỏ cả câu. */
export function fillTemplateString(tpl: string, values: Record<string, string | number | undefined | null>): string {
  const sentences = tpl.split(SENTENCE_SPLIT);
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

/**
 * Câu nêu số năm, do hệ thống viết và đặt đầu mỗi phương án giới thiệu: theo lĩnh vực đứng đầu nếu kinh nghiệm đã gắn
 * lĩnh vực đó, không thì chỉ nói tổng thời gian đi làm. Con số và lĩnh vực luôn đi đúng cặp.
 */
const YEARS_SENTENCE: Record<"vi" | "en", { field: string; total: string }> = {
  vi: {
    field: "{{derived.yearsTopField}} năm kinh nghiệm {{derived.topFieldLabel}}.",
    total: "{{derived.yearsTotal}} năm kinh nghiệm làm việc.",
  },
  en: {
    field: "{{derived.yearsTopField}} years of experience in {{derived.topFieldLabel}}.",
    total: "{{derived.yearsTotal}} years of work experience.",
  },
};

const DEFAULT_SUMMARIES: Record<"vi" | "en", string[]> = {
  vi: [
    "Thế mạnh {{derived.matchedSkills.0}} và {{derived.matchedSkills.1}}.",
    "Định hướng phát triển ở vị trí {{profile.targetTitle}}, có nền tảng {{education.0.major}}.",
    "{{profile.targetTitle}} với kinh nghiệm {{derived.matchedSkills.0}}, {{derived.matchedSkills.1}} và {{derived.matchedSkills.2}}.",
  ],
  en: [
    "Strong in {{derived.matchedSkills.0}} and {{derived.matchedSkills.1}}.",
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
  if (summaries.length === 0) summaries = DEFAULT_SUMMARIES[lang];
  // Chưa có kinh nghiệm làm việc thì không có câu số năm
  const years = ctx.availability["derived.yearsTopField"]
    ? YEARS_SENTENCE[lang].field
    : ctx.availability["derived.yearsTotal"]
      ? YEARS_SENTENCE[lang].total
      : null;
  if (years) summaries = summaries.map((s) => `${years} ${s}`);

  const titles: Partial<Record<SectionKey, string>> = {};
  for (const [k, v] of Object.entries(bp?.sectionTitles ?? {})) {
    const t = String(v ?? "").trim();
    if (isSafeHeading(t)) titles[k as SectionKey] = t;
    else if (t) rejected.push({ field: `sectionTitles.${k}`, reason: "tiêu đề có số liệu/ký hiệu" });
  }

  const groups = (bp?.skillGroups ?? []).filter((g) => isSafeHeading(g.title)).slice(0, 5);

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
