/**
 * Phần dùng chung cho mẫu CV (Handlebars). Dữ liệu luôn được escape - không dùng {{{ }}}.
 * Context: profile, headline, summary, contacts[], links[], sections[{key,title,items}],
 * mainSections, sideSections, showPhoto, labels. Mục rỗng không có trong `sections`.
 */
import type { DesignTokens, TemplateManifest, TemplateManifestInput } from "../types";

/** Kiểu khi soạn mẫu (manifest dạng input, có giá trị mặc định). */
export type TemplateSeedInput = {
  slug: string;
  name: string;
  description: string;
  order: number;
  previewAccent: string;
  manifest: TemplateManifestInput;
  designTokens: DesignTokens;
  html: string;
  css: string;
};

/** Mẫu đã chuẩn hoá manifest. */
export type TemplateSeed = Omit<TemplateSeedInput, "manifest"> & { manifest: TemplateManifest };

export const SAFE_PALETTE = ["#1e3a8a", "#0f766e", "#6b21a8", "#27272a", "#9a3412", "#9f1239", "#166534", "#1d4ed8"];
export const FORMAL_PALETTE = ["#111827", "#1e3a8a", "#7f1d1d", "#14532d", "#3f3f46"];
export const ALL_FONTS: DesignTokens["fonts"] = ["inter", "be-vietnam-pro", "roboto", "merriweather"];

/** 8 mục chuẩn với giới hạn mặc định. */
export function standardSections(
  order: Array<
    "summary" | "experience" | "projects" | "education" | "skills" | "certificates" | "languages" | "activities"
  >,
  overrides: Partial<Record<string, { maxItems?: number; maxBullets?: number }>> = {},
): TemplateManifestInput["sections"] {
  const defaults: Record<string, { maxItems: number; maxBullets: number }> = {
    summary: { maxItems: 1, maxBullets: 0 },
    experience: { maxItems: 5, maxBullets: 4 },
    projects: { maxItems: 3, maxBullets: 3 },
    education: { maxItems: 3, maxBullets: 0 },
    skills: { maxItems: 4, maxBullets: 0 },
    certificates: { maxItems: 5, maxBullets: 0 },
    languages: { maxItems: 4, maxBullets: 0 },
    activities: { maxItems: 3, maxBullets: 2 },
  };
  return order.map((key) => ({ key, ...defaults[key], ...(overrides[key] ?? {}) }));
}

type BodyOpts = {
  /** right: ngày bên phải tiêu đề · left: cột ngày bên trái (Europass, Lebenslauf, học thuật) · top: ngày phía trên tiêu đề */
  dates?: "right" | "left" | "top";
  /** inline: "Nhóm: a, b" · chips: thẻ · table: bảng 2 cột · columns: danh sách nhiều cột */
  skills?: "inline" | "chips" | "table" | "columns";
  /** company-first: tên công ty đậm, chức danh nghiêng (kiểu resume Mỹ) */
  org?: "title-first" | "company-first";
};

const bullets = `{{#if bullets.length}}<ul>{{#each bullets}}<li>{{this}}</li>{{/each}}</ul>{{/if}}`;
const link = `{{#if link}}<div class="item-link">{{link}}</div>{{/if}}`;
const titleOrName = `{{#if title}}{{title}}{{else}}{{name}}{{/if}}`;
const sub = `{{#if company}}{{company}}{{/if}}{{#if role}}{{role}}{{/if}}{{#if location}} · {{location}}{{/if}}`;

function workItem(o: BodyOpts) {
  if (o.dates === "left") {
    return `<div class="item row"><div class="when">{{period}}</div><div class="what">
<div class="item-title">${titleOrName}</div><div class="item-sub">${sub}</div>${bullets}${link}</div></div>`;
  }
  if (o.dates === "top") {
    return `<div class="item">{{#if period}}<div class="item-date">{{period}}</div>{{/if}}
<div class="item-title">${titleOrName}</div><div class="item-sub">${sub}</div>${bullets}${link}</div>`;
  }
  if (o.org === "company-first") {
    return `<div class="item"><div class="item-head"><div class="item-title">{{#if company}}{{company}}{{else}}{{name}}{{/if}}</div>
<div class="item-loc">{{location}}</div></div>
<div class="item-head"><div class="item-sub">{{#if company}}{{title}}{{else}}{{role}}{{/if}}</div>{{#if period}}<div class="item-date">{{period}}</div>{{/if}}</div>
${bullets}${link}</div>`;
  }
  return `<div class="item"><div class="item-head"><div class="item-main"><div class="item-title">${titleOrName}</div>
<div class="item-sub">${sub}</div></div>{{#if period}}<div class="item-date">{{period}}</div>{{/if}}</div>${bullets}${link}</div>`;
}

function eduItem(o: BodyOpts) {
  const note = `{{#if (or gpa honors)}}<div class="item-note">{{#if gpa}}{{@root.labels.gpa}} {{gpa}}{{/if}}{{#if (and gpa honors)}} · {{/if}}{{honors}}</div>{{/if}}`;
  const degree = `{{degree}}{{#if (and degree major)}} · {{/if}}{{major}}`;
  if (o.dates === "left") {
    return `<div class="item row"><div class="when">{{period}}</div><div class="what"><div class="item-title">{{school}}</div>
<div class="item-sub">${degree}</div>${note}</div></div>`;
  }
  if (o.dates === "top") {
    return `<div class="item">{{#if period}}<div class="item-date">{{period}}</div>{{/if}}<div class="item-title">{{school}}</div>
<div class="item-sub">${degree}</div>${note}</div>`;
  }
  return `<div class="item"><div class="item-head"><div class="item-main"><div class="item-title">{{school}}</div>
<div class="item-sub">${degree}</div></div>{{#if period}}<div class="item-date">{{period}}</div>{{/if}}</div>${note}</div>`;
}

function skillsBody(o: BodyOpts) {
  switch (o.skills) {
    case "chips":
      return `{{#each items}}<div class="skill-group">{{#if title}}<div class="skill-title">{{title}}</div>{{/if}}<div class="chips">{{#each items}}<span class="chip">{{this}}</span>{{/each}}</div></div>{{/each}}`;
    case "table":
      return `<div class="kv">{{#each items}}<div class="row"><div class="when">{{title}}</div><div class="what">{{join items ", "}}</div></div>{{/each}}</div>`;
    case "columns":
      return `<ul class="cols-list">{{#each items}}{{#each items}}<li>{{this}}</li>{{/each}}{{/each}}</ul>`;
    default:
      return `{{#each items}}<div class="skill-group">{{#if title}}<span class="skill-title">{{title}}:</span> {{/if}}<span class="skill-items">{{join items ", "}}</span></div>{{/each}}`;
  }
}

function simpleLists(o: BodyOpts) {
  if (o.dates === "left") {
    return `{{#if (eq key "languages")}}<div class="kv">{{#each items}}<div class="row"><div class="when">{{name}}</div><div class="what">{{level}}</div></div>{{/each}}</div>{{/if}}
{{#if (eq key "certificates")}}<div class="kv">{{#each items}}<div class="row"><div class="when">{{year}}</div><div class="what">{{name}}{{#if issuer}} · {{issuer}}{{/if}}</div></div>{{/each}}</div>{{/if}}`;
  }
  return `{{#if (eq key "languages")}}<ul class="plain">{{#each items}}<li>{{name}}{{#if level}} - {{level}}{{/if}}</li>{{/each}}</ul>{{/if}}
{{#if (eq key "certificates")}}<ul class="plain">{{#each items}}<li>{{name}}{{#if issuer}} · {{issuer}}{{/if}}{{#if year}} · {{year}}{{/if}}</li>{{/each}}</ul>{{/if}}`;
}

/** Thân một mục (dùng trong {{#each sections}}). */
export function sectionBody(o: BodyOpts = {}): string {
  return `{{#if (eq key "summary")}}<p class="summary">{{@root.summary}}</p>{{/if}}
{{#if (or (eq key "experience") (eq key "projects") (eq key "activities"))}}{{#each items}}${workItem(o)}{{/each}}{{/if}}
{{#if (eq key "education")}}{{#each items}}${eduItem(o)}{{/each}}{{/if}}
{{#if (eq key "skills")}}${skillsBody(o)}{{/if}}
${simpleLists(o)}`;
}

/** Thân mục mặc định (giữ tương thích 4 mẫu đầu). */
export const SECTION_BODY = sectionBody();

/** Vòng lặp các mục theo thứ tự nội dung. */
export function sectionsLoop(
  body: string,
  opts: { list?: "sections" | "mainSections" | "sideSections"; titleWrap?: boolean } = {},
) {
  const list = opts.list ?? "sections";
  const h2 = opts.titleWrap ? `<h2><span>{{title}}</span></h2>` : `<h2>{{title}}</h2>`;
  return `{{#each ${list}}}<section class="sec sec-{{key}}">${h2}<div class="sec-body">${body}</div></section>{{/each}}`;
}

export const PAGE_CSS = `@page{size:A4;margin:12mm 0 14mm}
@media screen{body{width:210mm;min-height:297mm;margin:0 auto;background:#fff;padding-top:12mm;padding-bottom:14mm}}
.page{padding:0 14mm}
ul{margin:calc(4px*var(--density)) 0 0;padding-left:16px}
li{margin:calc(2px*var(--density)) 0}
ul.plain{list-style:none;padding:0;margin:0}
.item{break-inside:avoid;margin-bottom:calc(10px*var(--density))}
.item-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.item-main{min-width:0}
.item-title{font-weight:600;color:#111827}
.item-sub{color:#374151}
.item-date,.item-loc{color:#4b5563;white-space:nowrap;font-size:.92em}
.item-note,.item-link{color:#4b5563;font-size:.92em;margin-top:2px;word-break:break-word}
.skill-group{margin-bottom:calc(4px*var(--density))}
.skill-title{font-weight:600}
.summary{margin:0}
.chips{display:flex;flex-wrap:wrap;gap:4px 6px;margin-top:2px}
.chip{display:inline-block;padding:1px 8px;border-radius:999px;background:var(--accent-soft);color:#1f2937;font-size:.9em}
.row{display:grid;grid-template-columns:var(--when,30mm) minmax(0,1fr);gap:10px;align-items:baseline}
.row .when{color:#4b5563;font-size:.92em}
.kv .row{margin-bottom:calc(3px*var(--density))}
.cols-list{columns:3;column-gap:14px;padding-left:16px}
.cols-list li{break-inside:avoid}
.contacts,.links{word-break:break-word}
section{break-inside:auto}
h2{break-after:avoid}`;
