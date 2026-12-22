import "server-only";
import Handlebars from "handlebars";
import type { FONT_PAIRINGS } from "@/server/ai/schemas";
import type { CvContent, CvDesignState } from "./types";

export type FontPairing = (typeof FONT_PAIRINGS)[number];

/**
 * Ghép CvContent vào template (Handlebars - tự escape HTML) → HTML hoàn chỉnh.
 * Template chỉ nhận dữ liệu đã ghép; không có helper nào truy cập ngoài context.
 * Mục rỗng không được đưa vào `sections` nên template không hiển thị.
 */

const hb = Handlebars.create();
hb.registerHelper("eq", (a: unknown, b: unknown) => a === b);
hb.registerHelper("or", (...args: unknown[]) => args.slice(0, -1).some(Boolean));
hb.registerHelper("and", (...args: unknown[]) => args.slice(0, -1).every(Boolean));
hb.registerHelper("join", (arr: unknown, sep: unknown) =>
  Array.isArray(arr) ? arr.filter(Boolean).join(typeof sep === "string" ? sep : ", ") : "",
);
/** Bỏ "https://" và "www." phía trước đường dẫn để dòng liên hệ gọn hơn (chỉ để hiển thị). */
hb.registerHelper("bare", (url: unknown) =>
  String(url ?? "")
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, "")
    .replace(/\/$/, ""),
);
hb.registerHelper("initials", (name: unknown) =>
  String(name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase(),
);

const compiled = new Map<string, HandlebarsTemplateDelegate>();
function compile(html: string) {
  let fn = compiled.get(html);
  if (!fn) {
    fn = hb.compile(html, { strict: false, noEscape: false, knownHelpersOnly: false });
    if (compiled.size > 200) compiled.clear();
    compiled.set(html, fn);
  }
  return fn;
}

/** Giải mã thực thể HTML dạng số / vài thực thể tên hay dùng để lách bộ lọc (VD `jav&#97;script:`). */
function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);?/gi, (_m, h: string) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);?/g, (_m, d: string) => safeChar(Number(d)))
    .replace(/&(colon|tab|newline|lpar|rpar|sol|period);/gi, (_m, n: string) => NAMED_ENTITIES[n.toLowerCase()] ?? "");
}
const NAMED_ENTITIES: Record<string, string> = {
  colon: ":",
  tab: "\t",
  newline: "\n",
  lpar: "(",
  rpar: ")",
  sol: "/",
  period: ".",
};
function safeChar(code: number): string {
  return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}

/** Giải mã escape CSS (`\72` → `r`, `\(` → `(`) để không lách được bằng `u\72l(` hay `\@import`. */
function decodeCssEscapes(s: string): string {
  return s
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_m, h: string) => safeChar(parseInt(h, 16)))
    .replace(/\\([^\n0-9a-f])/gi, "$1");
}

/** Bỏ khoảng trắng/ký tự điều khiển mà trình duyệt bỏ qua trong scheme URL (`java\tscript:`). */
const squash = (s: string) => s.replace(/[\s\p{Cc}]+/gu, "");

const BLOCKED_TAGS = /<\s*\/?\s*(script|iframe|object|embed|frame|frameset|portal|applet|base|meta|link|form|style)\b/i;
const BLOCKED_SCHEMES = /(javascript|vbscript|livescript):|data:text\/html|data:image\/svg/i;
/** Tải tài nguyên ngoài (http, //host, file:) qua thuộc tính HTML. */
const REMOTE_ATTR =
  /\b(src|srcset|poster|background|href|action|formaction|xlink:href|data)\s*=\s*["']?\s*(https?:|\/\/|\\\\|file:|ftp:)/i;
/** `url(...)` không phải data: (CSS nội tuyến hoặc CSS mẫu). */
const NON_DATA_URL = /url\(\s*["']?\s*(?!data:(image\/(png|jpe?g|webp|gif)|font\/))/i;

export function validateTemplateHtml(html: string): { ok: true } | { ok: false; error: string } {
  try {
    hb.precompile(html);
    if (/\{\{\{|\{\{\s*&/.test(html))
      return { ok: false, error: "Không dùng {{{ }}} hoặc {{& }} - dữ liệu phải luôn được escape." };
    const decoded = decodeHtmlEntities(html);
    if (
      BLOCKED_TAGS.test(decoded) ||
      /<script|on\w+\s*=|\bsrcdoc\s*=/i.test(decoded) ||
      BLOCKED_SCHEMES.test(squash(decoded))
    )
      return {
        ok: false,
        error:
          "Template không được chứa script, iframe, form, meta/base/link/style, thuộc tính sự kiện (on...) hoặc liên kết javascript:.",
      };
    if (REMOTE_ATTR.test(decoded) || NON_DATA_URL.test(decodeCssEscapes(decoded)))
      return {
        ok: false,
        error: "Template không được tải tài nguyên từ bên ngoài (http, //, file:). Dùng ảnh data: nếu cần.",
      };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.split("\n")[0] : "Cú pháp template lỗi" };
  }
}

/** CSS của mẫu: không tải tài nguyên ngoài, không thoát khỏi thẻ <style>, không biểu thức cũ của IE/Firefox. */
export function validateTemplateCss(css: string): { ok: true } | { ok: false; error: string } {
  if (/<\/?\s*style|<\s*script|<!--/i.test(css))
    return { ok: false, error: "CSS không được chứa </style>, <script> hoặc <!--." };
  const decoded = decodeCssEscapes(css);
  if (/@import|expression\s*\(|-moz-binding|behavior\s*:/i.test(decoded) || NON_DATA_URL.test(decoded))
    return { ok: false, error: "CSS không được tải tài nguyên từ bên ngoài (@import, url(...) không phải data:)." };
  if (/<\/?\s*style|<\s*script/i.test(decoded))
    return { ok: false, error: "CSS không được chứa </style> hoặc <script>." };
  return { ok: true };
}

const LABELS = {
  vi: { contact: "Liên hệ", present: "nay", gpa: "GPA" },
  en: { contact: "Contact", present: "Present", gpa: "GPA" },
};

const DENSITY = { compact: 0.82, normal: 1, airy: 1.18 } as const;

function soften(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export type RenderInput = {
  template: { html: string; css: string; leadSections?: readonly string[] };
  content: CvContent;
  design: CvDesignState;
  summaryIndex: number;
  fontCss?: string;
  fonts: { heading: string; body: string };
  title?: string;
};

export function buildContext(content: CvContent, design: CvDesignState, summaryIndex: number) {
  const summary = content.summaries[summaryIndex] ?? content.summaries[0] ?? "";
  const data: Record<string, unknown[]> = {
    experience: content.experience,
    projects: content.projects,
    education: content.education,
    skills: content.skillGroups.filter((g) => g.items.length),
    languages: content.languages,
    certificates: content.certificates,
    activities: content.activities,
  };
  const sections = content.sectionOrder
    .filter((k) => (k === "summary" ? Boolean(summary) : (data[k]?.length ?? 0) > 0))
    .map((key) => ({ key, title: content.sectionTitles[key] ?? key, items: key === "summary" ? [] : data[key] }));
  const contacts = [content.profile.workEmail, content.profile.phone, content.profile.city].filter(Boolean);
  const links = [content.profile.links.linkedin, content.profile.links.portfolio, content.profile.links.github].filter(
    Boolean,
  );
  return {
    lang: content.lang,
    labels: LABELS[content.lang],
    profile: content.profile,
    showPhoto: design.showPhoto && Boolean(content.profile.avatar),
    headline: content.headline,
    summary,
    contacts,
    links,
    sections,
    mainSections: sections.filter((s) => ["summary", "experience", "projects", "activities"].includes(s.key)),
    sideSections: sections.filter((s) => !["summary", "experience", "projects", "activities"].includes(s.key)),
    ...data,
    design: { ...design, headerClass: `header-${design.headerStyle}`, densityClass: `density-${design.density}` },
  };
}

/** Đưa các mục `lead` lên đầu (giữ thứ tự của chúng), phần còn lại giữ thứ tự gốc. */
export function applyLeadSections<T extends string>(order: T[], lead: readonly string[] = []): T[] {
  const first = lead.filter((k): k is T => order.includes(k as T));
  return [...first, ...order.filter((k) => !first.includes(k))];
}

export function renderCvHtml(input: RenderInput): string {
  const content = input.template.leadSections?.length
    ? { ...input.content, sectionOrder: applyLeadSections(input.content.sectionOrder, input.template.leadSections) }
    : input.content;
  const ctx = buildContext(content, input.design, input.summaryIndex);
  const body = compile(input.template.html)(ctx);
  const d = input.design;
  const vars = `:root{--accent:${d.accentColor};--accent-soft:${soften(d.accentColor, 0.1)};--accent-mid:${soften(
    d.accentColor,
    0.35,
  )};--font-heading:'${input.fonts.heading}',system-ui,sans-serif;--font-body:'${input.fonts.body}',system-ui,sans-serif;--density:${DENSITY[d.density]};}`;
  const base = `*{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:var(--font-body);color:#1c1c22;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1,h2,h3{font-family:var(--font-heading)}img{max-width:100%}`;
  return `<!doctype html><html lang="${input.content.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${hb.escapeExpression(
    input.title ?? input.content.profile.fullName,
  )}</title><meta name="generator" content="AI-CV by noti.vn"><style>${input.fontCss ?? ""}\n${vars}\n${base}\n${input.template.css}</style></head><body class="${ctx.design.headerClass} ${ctx.design.densityClass}">${body}</body></html>`;
}
