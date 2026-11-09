/**
 * Mẫu CV mặc định - chỉ dùng để seed bảng CvTemplate. Admin sửa trong Admin › Mẫu CV.
 * HTML là Handlebars: dữ liệu luôn được escape; không dùng {{{ }}}.
 * Nhóm: vietnam (file này) · international (international.ts) · industry (industry.ts) · level (levels.ts).
 */
import { PAGE_CSS, SAFE_PALETTE, SECTION_BODY, type TemplateSeedInput } from "./shared";
import { INTERNATIONAL_TEMPLATES } from "./international";
import { INDUSTRY_TEMPLATES } from "./industry";
import { LEVEL_TEMPLATES } from "./levels";

export type { TemplateSeed, TemplateSeedInput } from "./shared";
import { templateManifestSchema } from "../types";
import type { TemplateSeed } from "./shared";

const VN = {
  category: "vietnam" as const,
  region: "VN",
  language: "vi" as const,
};

// ---------- 1. Gọn gàng (1 cột, thân thiện ATS) ----------
const gonGang: TemplateSeedInput = {
  slug: "gon-gang",
  name: "Gọn gàng",
  description: "1 cột · thân thiện ATS · phù hợp đa số ngành",
  order: 1,
  previewAccent: "#1e3a8a",
  manifest: {
    columns: 1,
    sections: [
      { key: "summary", maxItems: 1, maxBullets: 0 },
      { key: "experience", maxItems: 5, maxBullets: 4 },
      { key: "projects", maxItems: 3, maxBullets: 3 },
      { key: "skills", maxItems: 4, maxBullets: 0 },
      { key: "education", maxItems: 2, maxBullets: 0 },
      { key: "certificates", maxItems: 5, maxBullets: 0 },
      { key: "languages", maxItems: 4, maxBullets: 0 },
      { key: "activities", maxItems: 3, maxBullets: 2 },
    ],
    summaryMaxChars: 360,
    supportsPhoto: false,
    atsFriendly: true,
    ...VN,
    tags: ["ATS", "1 cột", "đa ngành"],
    standardNote: "Bố cục 1 cột phổ biến tại Việt Nam, dễ đọc với hệ thống lọc hồ sơ (ATS).",
    recommendedFor: { seniority: ["junior", "middle", "senior"], fields: [] },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#1e3a8a",
    fonts: ["inter", "be-vietnam-pro", "roboto", "merriweather"],
    defaultFont: "inter",
    densities: ["compact", "normal", "airy"],
    headerStyles: ["classic", "band", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header">
<h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
<div class="contacts">{{join contacts " · "}}{{#if links.length}} · {{join links " · "}}{{/if}}</div>
</header>
{{#each sections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.5pt;line-height:1.5}
.cv-header{padding-bottom:calc(12px*var(--density));margin-bottom:calc(14px*var(--density));border-bottom:3px solid var(--accent)}
.name{margin:0;font-size:24pt;line-height:1.15;color:#111827;letter-spacing:-.01em}
.headline{margin-top:4px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:6px;color:#4b5563;font-size:9.5pt}
.header-band .cv-header{background:var(--accent);color:#fff;border:0;border-radius:6px;padding:14px 18px}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.header-minimal .cv-header{border-bottom:1px solid #d1d5db}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:10pt;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);border-bottom:1px solid var(--accent-mid);padding-bottom:3px}`,
};

// ---------- 2. Hiện đại (2 cột, có ảnh) ----------
const hienDai: TemplateSeedInput = {
  slug: "hien-dai",
  name: "Hiện đại",
  description: "2 cột · có ảnh · hợp ngành sáng tạo, marketing",
  order: 2,
  previewAccent: "#0f766e",
  manifest: {
    columns: 2,
    sections: [
      { key: "summary", maxItems: 1, maxBullets: 0 },
      { key: "experience", maxItems: 4, maxBullets: 4 },
      { key: "projects", maxItems: 3, maxBullets: 3 },
      { key: "activities", maxItems: 2, maxBullets: 2 },
      { key: "skills", maxItems: 4, maxBullets: 0 },
      { key: "education", maxItems: 2, maxBullets: 0 },
      { key: "languages", maxItems: 4, maxBullets: 0 },
      { key: "certificates", maxItems: 4, maxBullets: 0 },
    ],
    summaryMaxChars: 320,
    supportsPhoto: true,
    atsFriendly: false,
    ...VN,
    tags: ["2 cột", "có ảnh", "sáng tạo"],
    standardNote: "Bố cục 2 cột có ảnh, thường dùng khi ứng tuyển trực tiếp tại doanh nghiệp Việt Nam.",
    recommendedFor: { seniority: ["fresher", "junior", "middle"], fields: ["marketing", "design", "content"] },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#0f766e",
    fonts: ["be-vietnam-pro", "inter", "roboto"],
    defaultFont: "be-vietnam-pro",
    densities: ["compact", "normal"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
<div class="contacts">{{#each contacts}}<span>{{this}}</span>{{/each}}{{#each links}}<span>{{this}}</span>{{/each}}</div></div>
</header>
<div class="cols">
<main class="main">{{#each mainSections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}</main>
<aside class="side">{{#each sideSections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}</aside>
</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.5}
.cv-header{display:flex;gap:18px;align-items:center;padding:16px 18px;border-radius:10px;background:var(--accent-soft);margin-bottom:calc(16px*var(--density))}
.header-band .cv-header{background:var(--accent);color:#fff}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.photo{width:82px;height:82px;border-radius:999px;object-fit:cover;flex-shrink:0;border:3px solid #fff}
.name{margin:0;font-size:22pt;line-height:1.15;color:#111827}
.headline{margin-top:3px;font-size:11.5pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:6px;display:flex;flex-wrap:wrap;gap:4px 14px;font-size:9pt;color:#374151}
.cols{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:22px}
.side{border-left:2px solid var(--accent-soft);padding-left:16px}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11pt;color:var(--accent);display:flex;align-items:center;gap:8px}
h2::before{content:"";width:14px;height:3px;border-radius:2px;background:var(--accent)}
.side .skill-group{display:block}
.side .item-head{flex-direction:column;gap:0}`,
};

// ---------- 3. Cổ điển (serif, trang trọng) ----------
const coDien: TemplateSeedInput = {
  slug: "co-dien",
  name: "Cổ điển",
  description: "1 cột · tiêu đề serif · trang trọng cho tài chính, luật, hành chính",
  order: 3,
  previewAccent: "#27272a",
  manifest: {
    columns: 1,
    sections: [
      { key: "summary", maxItems: 1, maxBullets: 0 },
      { key: "experience", maxItems: 5, maxBullets: 4 },
      { key: "education", maxItems: 3, maxBullets: 0 },
      { key: "skills", maxItems: 4, maxBullets: 0 },
      { key: "certificates", maxItems: 5, maxBullets: 0 },
      { key: "languages", maxItems: 4, maxBullets: 0 },
      { key: "projects", maxItems: 2, maxBullets: 3 },
      { key: "activities", maxItems: 2, maxBullets: 2 },
    ],
    summaryMaxChars: 400,
    supportsPhoto: false,
    atsFriendly: true,
    ...VN,
    tags: ["trang trọng", "serif", "1 cột"],
    standardNote: "Phong cách trang trọng cho ngân hàng, tài chính, luật, hành chính.",
    recommendedFor: { seniority: ["middle", "senior", "manager"], fields: ["finance", "operations"] },
  },
  designTokens: {
    palette: ["#27272a", "#1e3a8a", "#9f1239", "#166534", "#6b21a8"],
    defaultAccent: "#27272a",
    fonts: ["merriweather", "inter"],
    defaultFont: "merriweather",
    densities: ["normal", "compact", "airy"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header">
<h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
<div class="contacts">{{join contacts " | "}}{{#if links.length}} | {{join links " | "}}{{/if}}</div>
</header>
{{#each sections}}<section class="sec sec-{{key}}"><h2><span>{{title}}</span></h2>${SECTION_BODY}</section>{{/each}}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.5pt;line-height:1.55}
.cv-header{text-align:center;margin-bottom:calc(14px*var(--density))}
.name{margin:0;font-size:22pt;font-weight:700;color:#111;letter-spacing:.02em}
.headline{margin-top:4px;font-style:italic;color:var(--accent);font-size:11.5pt}
.contacts{margin-top:6px;color:#444;font-size:9.5pt}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11.5pt;color:var(--accent);text-transform:uppercase;letter-spacing:.08em;border-top:1.5px solid var(--accent);border-bottom:.5px solid var(--accent);padding:3px 0;text-align:center}
.item-title{font-family:var(--font-heading)}`,
};

// ---------- 4. Thanh lịch (2 cột, cột trái nhấn màu) ----------
const thanhLich: TemplateSeedInput = {
  slug: "thanh-lich",
  name: "Thanh lịch",
  description: "2 cột · cột trái nhấn màu · có ảnh",
  order: 4,
  previewAccent: "#6b21a8",
  manifest: {
    columns: 2,
    sections: [
      { key: "summary", maxItems: 1, maxBullets: 0 },
      { key: "experience", maxItems: 4, maxBullets: 4 },
      { key: "projects", maxItems: 3, maxBullets: 3 },
      { key: "activities", maxItems: 2, maxBullets: 2 },
      { key: "education", maxItems: 2, maxBullets: 0 },
      { key: "skills", maxItems: 4, maxBullets: 0 },
      { key: "languages", maxItems: 4, maxBullets: 0 },
      { key: "certificates", maxItems: 4, maxBullets: 0 },
    ],
    summaryMaxChars: 320,
    supportsPhoto: true,
    atsFriendly: false,
    ...VN,
    tags: ["2 cột", "có ảnh", "nhấn màu"],
    standardNote: "Cột trái nhấn màu chứa liên hệ và kỹ năng, nội dung chính bên phải.",
    recommendedFor: { seniority: ["junior", "middle"], fields: ["sales", "hr", "customer-service"] },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#6b21a8",
    fonts: ["inter", "be-vietnam-pro", "roboto", "merriweather"],
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["classic"],
  },
  html: `<div class="page">
<div class="cols">
<aside class="side">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{else}}<div class="mono">{{initials profile.fullName}}</div>{{/if}}
<h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
<div class="block"><h2>{{labels.contact}}</h2><ul class="plain">{{#each contacts}}<li>{{this}}</li>{{/each}}{{#each links}}<li class="link">{{this}}</li>{{/each}}</ul></div>
{{#each sideSections}}<section class="block sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}
</aside>
<main class="main">{{#each mainSections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}</main>
</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.5}
.cols{display:grid;grid-template-columns:62mm minmax(0,1fr);gap:20px}
.side{background:var(--accent-soft);border-radius:10px;padding:16px 14px;align-self:start}
.photo{width:96px;height:96px;border-radius:999px;object-fit:cover;display:block;margin:0 auto 10px;border:3px solid #fff}
.mono{width:72px;height:72px;border-radius:999px;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20pt;margin:0 auto 10px}
.name{margin:0;text-align:center;font-size:17pt;line-height:1.2;color:#111827}
.headline{text-align:center;color:var(--accent);font-weight:600;margin-top:4px;font-size:10.5pt}
.block{margin-top:calc(14px*var(--density))}
.side h2{font-size:9.5pt;text-transform:uppercase;letter-spacing:.1em;color:var(--accent);margin:0 0 6px}
.side .item-head{flex-direction:column;gap:0}
.side li.link{word-break:break-all}
.main .sec{margin-bottom:calc(12px*var(--density))}
.main h2{margin:0 0 calc(8px*var(--density));font-size:12pt;color:var(--accent);border-bottom:2px solid var(--accent-soft);padding-bottom:4px}`,
};

const ALL: TemplateSeedInput[] = [
  gonGang,
  hienDai,
  coDien,
  thanhLich,
  ...INTERNATIONAL_TEMPLATES,
  ...INDUSTRY_TEMPLATES,
  ...LEVEL_TEMPLATES,
];

/** Toàn bộ mẫu hệ thống, manifest đã chuẩn hoá qua Zod. */
export const DEFAULT_TEMPLATES: TemplateSeed[] = ALL.map((t) => ({
  ...t,
  manifest: templateManifestSchema.parse(t.manifest),
}));
