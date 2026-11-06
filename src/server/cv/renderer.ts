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

export function validateTemplateHtml(html: string): { ok: true } | { ok: false; error: string } {
  try {
    hb.precompile(html);
    if (/\{\{\{|\{\{\s*&/.test(html)) return { ok: false, error: "Không dùng {{{ }}} hoặc {{& }} - dữ liệu phải luôn được escape." };
    if (/<script|javascript:|on\w+\s*=|<iframe|<object|<embed/i.test(html))
      return { ok: false, error: "Template không được chứa script, iframe hoặc thuộc tính sự kiện (on...)." };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.split("\n")[0] : "Cú pháp template lỗi" };
  }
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
