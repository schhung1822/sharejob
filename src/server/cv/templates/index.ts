/**
 * Mẫu CV mặc định - chỉ dùng để seed bảng CvTemplate. Admin sửa trong Admin › Mẫu CV.
 * HTML là Handlebars: dữ liệu luôn được escape; không dùng {{{ }}}.
 * Nhóm: vietnam (file này) · international (international.ts) · industry (industry.ts) · level (levels.ts).
 */
import {
  CONTACT_INLINE,
  CONTACT_LIST,
  CONTACT_PLAIN,
  PAGE_CSS,
  SAFE_PALETTE,
  SANS_FONTS,
  SECTION_BODY,
  sectionBody,
  sidebarBackdrop,
  type TemplateSeedInput,
} from "./shared";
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

/** Cột bên: kỹ năng dạng thẻ cho gọn. */
const SIDE_BODY = sectionBody({ skills: "chips" });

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
    fonts: SANS_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal", "airy"],
    headerStyles: ["classic", "band", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header">
<h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_PLAIN}
</header>
{{#each sections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.55;color:#1e293b}
.cv-header{position:relative;padding-bottom:calc(15px*var(--density));margin-bottom:calc(18px*var(--density))}
.cv-header::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:linear-gradient(90deg,var(--accent) 0,var(--accent) 64px,var(--accent-mid) 64px)}
.name{margin:0;font-size:27pt;line-height:1.08;font-weight:700;letter-spacing:-.02em;color:#0f172a}
.headline{margin-top:6px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:9px;color:#475569;font-size:9.5pt}
.contacts span+span::before{content:"";display:inline-block;width:3px;height:3px;border-radius:50%;background:var(--accent);margin:0 9px 2px 0;vertical-align:middle}
.header-band .cv-header{background:linear-gradient(120deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#000));border-radius:10px;padding:20px 24px}
.header-band .cv-header::after{display:none}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.header-band .contacts span+span::before{background:#fff}
.header-minimal .cv-header::after{height:1px;background:#cbd5e1}
.header-minimal .name{font-weight:600}
.sec{margin-bottom:calc(15px*var(--density))}
h2{display:flex;align-items:center;gap:10px;margin:0 0 calc(10px*var(--density));font-size:9.5pt;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
h2::after{content:"";flex:1;height:1px;background:var(--accent-mid)}
.item-title{font-size:10.5pt}
.item-sub{color:var(--accent);font-weight:600}
.sec-summary .summary{font-size:10.5pt;color:#334155}`,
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
    fonts: ["jakarta", "be-vietnam-pro", "inter", "roboto"],
    defaultFont: "jakarta",
    densities: ["compact", "normal"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_INLINE}</div>
</header>
<div class="cols">
<main class="main">{{#each mainSections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}</main>
<aside class="side">{{#each sideSections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SIDE_BODY}</section>{{/each}}</aside>
</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.8pt;line-height:1.5;color:#1e293b}
.page{padding:0 12mm}
.cv-header{position:relative;overflow:hidden;display:flex;gap:20px;align-items:center;padding:22px 24px;border-radius:16px;background:linear-gradient(125deg,var(--accent),color-mix(in srgb,var(--accent) 66%,#000));color:#fff;margin-bottom:calc(20px*var(--density))}
.cv-header::after{content:"";position:absolute;right:-46px;top:-70px;width:200px;height:200px;border-radius:50%;background:rgba(255,255,255,.09)}
.cv-header>*{position:relative;z-index:1}
.photo{width:88px;height:88px;border-radius:50%;object-fit:cover;flex-shrink:0;border:3px solid rgba(255,255,255,.9)}
.who{min-width:0}
.name{margin:0;font-size:24pt;line-height:1.1;font-weight:700;letter-spacing:-.015em;color:#fff}
.headline{margin-top:4px;font-size:11pt;font-weight:600;color:rgba(255,255,255,.92)}
.contacts{margin-top:10px;font-size:8.8pt;color:rgba(255,255,255,.94)}
.header-classic .cv-header{background:color-mix(in srgb,var(--accent) 7%,#fff);border:1px solid var(--accent-mid);color:#0f172a}
.header-classic .cv-header::after{display:none}
.header-classic .name{color:#0f172a}
.header-classic .headline{color:var(--accent)}
.header-classic .contacts{color:#334155}
.header-classic .photo{border-color:var(--accent)}
.cols{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);gap:24px;align-items:start}
.side{background:color-mix(in srgb,var(--accent) 5%,#f8fafc);border-radius:14px;padding:16px 16px 4px}
.sec{margin-bottom:calc(15px*var(--density))}
h2{display:flex;align-items:center;gap:8px;margin:0 0 calc(10px*var(--density));font-size:9.8pt;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:var(--accent)}
h2::before{content:"";width:18px;height:3px;border-radius:2px;background:var(--accent);flex:none}
.main .sec-experience .item,.main .sec-projects .item,.main .sec-activities .item{position:relative;margin:0 0 0 4px;padding:0 0 calc(12px*var(--density)) 15px;border-left:2px solid var(--accent-mid)}
.main .sec-experience .item::before,.main .sec-projects .item::before,.main .sec-activities .item::before{content:"";position:absolute;left:-6px;top:4px;width:10px;height:10px;border-radius:50%;background:#fff;border:2px solid var(--accent)}
.main .sec-experience .item:last-child,.main .sec-projects .item:last-child,.main .sec-activities .item:last-child{border-left-color:transparent;padding-bottom:0}
.main .sec-experience .item:last-child::before,.main .sec-projects .item:last-child::before,.main .sec-activities .item:last-child::before{left:-6px}
.item-title{font-size:10.3pt}
.item-sub{color:var(--accent);font-weight:600}
.side .item-head{flex-direction:column;gap:0}
.side .item-date{margin-top:1px}
.side .item-sub{color:#475569;font-weight:400}
.side h2{font-size:9pt}`,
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
    fonts: ["playfair", "merriweather"],
    defaultFont: "playfair",
    densities: ["normal", "compact", "airy"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header">
<h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_PLAIN}
</header>
{{#each sections}}<section class="sec sec-{{key}}"><h2><span>{{title}}</span></h2>${SECTION_BODY}</section>{{/each}}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.6;color:#27272a}
.cv-header{text-align:center;padding-bottom:calc(15px*var(--density));margin-bottom:calc(18px*var(--density));border-bottom:3px double var(--accent)}
.name{margin:0;font-size:21pt;line-height:1.2;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#18181b}
.headline{margin-top:7px;font-family:var(--font-body);font-size:9.5pt;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
.contacts{margin-top:9px;font-size:9.2pt;color:#52525b}
.contacts span+span::before{content:"|";margin:0 10px;color:#a1a1aa}
.header-minimal .cv-header{text-align:left;border-bottom:1px solid #a1a1aa}
.header-minimal .name{font-size:19pt}
.sec{margin-bottom:calc(15px*var(--density))}
h2{position:relative;margin:0 0 calc(10px*var(--density));padding-bottom:5px;border-bottom:1px solid #d4d4d8;font-size:10.5pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
h2::after{content:"";position:absolute;left:0;bottom:-1px;width:44px;height:2px;background:var(--accent)}
.item-title{font-family:var(--font-heading);font-size:11pt;color:#18181b}
.item-sub{font-style:italic;color:#52525b}
.item-date{color:#71717a;letter-spacing:.02em}
.sec-summary .summary{font-style:italic;color:#3f3f46;font-size:10.3pt}
.skill-title{font-family:var(--font-heading)}`,
};

// ---------- 4. Thanh lịch (2 cột, cột trái nhấn màu cao suốt trang) ----------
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
    fonts: SANS_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["classic"],
  },
  html: `<div class="page">
<div class="cols">
<aside class="side">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{else}}<div class="mono">{{initials profile.fullName}}</div>{{/if}}
<div class="block"><h2>{{labels.contact}}</h2>${CONTACT_LIST}</div>
{{#each sideSections}}<section class="block sec-{{key}}"><h2>{{title}}</h2>${SIDE_BODY}</section>{{/each}}
</aside>
<main class="main">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}</header>
{{#each mainSections}}<section class="sec sec-{{key}}"><h2>{{title}}</h2>${SECTION_BODY}</section>{{/each}}
</main>
</div>
</div>`,
  css: `${PAGE_CSS}
${sidebarBackdrop("left", 70, "var(--accent)")}
body{font-size:9.8pt;line-height:1.5;color:#1e293b}
.page{padding:0}
.cols{display:grid;grid-template-columns:70mm minmax(0,1fr)}
.side{padding:2mm 7mm 0;color:#fff}
.photo{width:36mm;height:36mm;border-radius:50%;object-fit:cover;display:block;margin:0 auto;border:3px solid rgba(255,255,255,.9)}
.mono{width:30mm;height:30mm;border-radius:50%;margin:0 auto;display:flex;align-items:center;justify-content:center;font-family:var(--font-heading);font-weight:700;font-size:24pt;color:#fff;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.7)}
.block{margin-top:calc(20px*var(--density))}
.side h2{margin:0 0 9px;padding-bottom:5px;border-bottom:1px solid rgba(255,255,255,.35);font-size:8.8pt;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#fff}
.side li,.side .item-title,.side .item-sub,.side .skill-title,.side .skill-items,.side .contact-list{color:#fff}
.side .item-date,.side .item-note,.side .item-loc{color:rgba(255,255,255,.82)}
.side .item-sub{font-weight:400;color:rgba(255,255,255,.92)}
.side li::marker{color:#fff}
.side .item-head{flex-direction:column;gap:0}
.side .chip{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.32);color:#fff}
.side .contact-list{font-size:9pt}
.main{padding:2mm 14mm 0 11mm}
.cv-header{margin-bottom:calc(18px*var(--density));padding-bottom:calc(14px*var(--density));border-bottom:1px solid #e2e8f0}
.name{margin:0;font-size:28pt;line-height:1.05;font-weight:700;letter-spacing:-.02em;color:#0f172a}
.headline{margin-top:7px;font-size:12pt;font-weight:600;color:var(--accent)}
.sec{margin-bottom:calc(15px*var(--density))}
.main h2{display:flex;align-items:center;gap:8px;margin:0 0 calc(10px*var(--density));font-size:9.8pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
.main h2::before{content:"";width:18px;height:3px;border-radius:2px;background:var(--accent);flex:none}
.item-title{font-size:10.3pt}
.main .item-sub{color:var(--accent);font-weight:600}`,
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
