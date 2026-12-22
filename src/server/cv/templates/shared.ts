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
/** Cặp chữ không chân - hợp mẫu hiện đại (Plus Jakarta Sans: tiêu đề và thân cùng một họ, nét tròn trẻ trung). */
export const SANS_FONTS: DesignTokens["fonts"] = ["inter", "be-vietnam-pro", "jakarta", "roboto"];
/** Cặp chữ có chân tiêu đề - hợp mẫu trang trọng (Playfair Display + Inter, hoặc Merriweather toàn bài). */
export const SERIF_FONTS: DesignTokens["fonts"] = ["playfair", "merriweather"];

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

const ic = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** Biểu tượng nét 2px (SVG nội tuyến, tô bằng màu chữ hiện tại) cho dòng liên hệ. */
export const ICON = {
  mail: ic("M3 6h18v12H3z M3 7l9 6.5L21 7"),
  phone: ic(
    "M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 5.1 5.1l1.4-2.3L19 14.5V18a1 1 0 0 1-1 1A14 14 0 0 1 4 5a1 1 0 0 1 1-1z",
  ),
  pin: ic("M12 21s7-6 7-11.2A7 7 0 0 0 5 9.8C5 15 12 21 12 21z M12 12.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8z"),
  link: ic("M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"),
};

function contactItems(wrap: (icon: string, text: string) => string): string {
  return [
    `{{#if profile.workEmail}}${wrap(ICON.mail, "{{profile.workEmail}}")}{{/if}}`,
    `{{#if profile.phone}}${wrap(ICON.phone, "{{profile.phone}}")}{{/if}}`,
    `{{#if profile.city}}${wrap(ICON.pin, "{{profile.city}}")}{{/if}}`,
    `{{#if profile.links.linkedin}}${wrap(ICON.link, "{{bare profile.links.linkedin}}")}{{/if}}`,
    `{{#if profile.links.portfolio}}${wrap(ICON.link, "{{bare profile.links.portfolio}}")}{{/if}}`,
    `{{#if profile.links.github}}${wrap(ICON.link, "{{bare profile.links.github}}")}{{/if}}`,
  ].join("\n");
}

/** Hàng liên hệ nằm ngang có biểu tượng (đầu trang). Class: .contacts.contacts-icons > .ct */
export const CONTACT_INLINE = `<div class="contacts contacts-icons">${contactItems((i, t) => `<span class="ct">${i}<span>${t}</span></span>`)}</div>`;

/** Danh sách liên hệ dọc có biểu tượng (cột bên). Class: ul.contact-list */
export const CONTACT_LIST = `<ul class="contact-list">${contactItems((i, t) => `<li>${i}<span>${t}</span></li>`)}</ul>`;

/** Dòng liên hệ thuần chữ (thân thiện ATS), mỗi mục một span cách nhau khoảng trắng. */
export const CONTACT_PLAIN = `<div class="contacts">{{#each contacts}}<span>{{this}}</span> {{/each}}{{#each links}}<span>{{bare this}}</span> {{/each}}</div>`;

/**
 * Nền cột bên cao suốt trang, tràn sát mép giấy ở MỌI trang: vẽ bằng nền của <body>. Lề trang do PAGE_CSS tạo
 * bằng padding của body (`box-decoration-break:clone` lặp lại lề ở từng trang) chứ không dùng @page margin, nên
 * nền không bị cắt ở vùng lề; trên màn hình body rộng đúng 210mm nên khớp tờ giấy.
 * Cột bên rộng đúng `widthMm` và template phải đặt .page{padding:0}.
 */
export function sidebarBackdrop(side: "left" | "right", widthMm: number, color: string): string {
  const dir = side === "left" ? "90deg" : "270deg";
  return `body{background:linear-gradient(${dir},${color} 0,${color} ${widthMm}mm,#fff ${widthMm}mm)}`;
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

export const PAGE_CSS = `@page{size:A4;margin:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{padding:12mm 0 14mm;-webkit-box-decoration-break:clone;box-decoration-break:clone}
@media screen{html{background:#fff}body{width:210mm;min-height:297mm;margin:0 auto;background:#fff}}
.page{padding:0 14mm}
ul{margin:calc(4px*var(--density)) 0 0;padding-left:15px}
li{margin:calc(2px*var(--density)) 0;color:#1f2937;orphans:2;widows:2}
li::marker{color:var(--accent)}
ul.plain{list-style:none;padding:0;margin:0}
ul.plain li{margin:calc(3px*var(--density)) 0}
.item{break-inside:avoid;margin-bottom:calc(11px*var(--density))}
.item-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.item-main{min-width:0}
.item-title{font-weight:700;color:#0f172a}
.item-sub{color:#475569}
.item-date,.item-loc{color:#64748b;white-space:nowrap;font-size:.88em;font-variant-numeric:tabular-nums}
.item-date{font-weight:600}
.item-note,.item-link{color:#64748b;font-size:.9em;margin-top:2px;word-break:break-word}
.skill-group{margin-bottom:calc(5px*var(--density))}
.skill-title{font-weight:700;color:#0f172a}
.summary{margin:0;color:#334155;line-height:1.6}
.chips{display:flex;flex-wrap:wrap;gap:5px 6px;margin-top:3px}
.chip{display:inline-block;padding:2px 9px;border-radius:6px;background:color-mix(in srgb,var(--accent) 8%,#fff);border:1px solid color-mix(in srgb,var(--accent) 22%,#fff);color:#1e293b;font-size:.88em;line-height:1.35}
.row{display:grid;grid-template-columns:var(--when,30mm) minmax(0,1fr);gap:10px;align-items:baseline}
.row .when{color:#64748b;font-size:.9em;font-weight:600;font-variant-numeric:tabular-nums}
.kv .row{margin-bottom:calc(3px*var(--density))}
.cols-list{columns:3;column-gap:14px;padding-left:15px}
.cols-list li{break-inside:avoid}
.contacts,.links{word-break:break-word}
.ic{width:1.05em;height:1.05em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.contacts-icons{display:flex;flex-wrap:wrap;align-items:center;gap:3px 15px}
.ct{display:inline-flex;align-items:center;gap:5px;min-width:0}
.ct>span{overflow-wrap:anywhere}
.contact-list{list-style:none;margin:0;padding:0}
.contact-list li{display:flex;align-items:flex-start;gap:8px;margin:calc(6px*var(--density)) 0;overflow-wrap:anywhere;color:inherit}
.contact-list .ic{margin-top:.2em}
section{break-inside:auto}
h2{break-after:avoid}`;
