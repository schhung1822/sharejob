/**
 * Mẫu theo ngành / cấp độ / phong cách. Thứ tự đọc trong HTML luôn tuyến tính (ATS đọc được).
 */
import {
  ALL_FONTS,
  FORMAL_PALETTE,
  PAGE_CSS,
  SAFE_PALETTE,
  sectionBody,
  sectionsLoop,
  standardSections,
  type TemplateSeedInput,
} from "./shared";

const IND = { category: "industry" as const, region: "VN", language: "vi" as const };

const contactsInline = (sep: string) =>
  `<div class="contacts">{{join contacts "${sep}"}}{{#if links.length}}${sep}{{join links "${sep}"}}{{/if}}</div>`;

// ---------- Kỹ sư phần mềm ----------
const softwareEngineer: TemplateSeedInput = {
  slug: "ky-su-phan-mem",
  name: "Kỹ sư phần mềm",
  description: "Dày đặc thông tin · kỹ năng kỹ thuật và dự án lên đầu",
  order: 20,
  previewAccent: "#1d4ed8",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections(
      ["summary", "skills", "experience", "projects", "education", "certificates", "languages", "activities"],
      {
        skills: { maxItems: 6 },
        experience: { maxItems: 5, maxBullets: 5 },
        projects: { maxItems: 4, maxBullets: 3 },
      },
    ),
    summaryMaxChars: 260,
    leadSections: ["summary", "skills"],
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["IT", "developer", "dự án", "ATS"],
    standardNote:
      "Theo cấu trúc resume kỹ sư phổ biến: kỹ năng kỹ thuật, kinh nghiệm, dự án, học vấn - gọn trong 1 trang.",
    recommendedFor: {
      seniority: ["fresher", "junior", "middle", "senior", "lead"],
      fields: ["it", "data", "ai-agent", "automation"],
    },
  },
  designTokens: {
    palette: ["#1d4ed8", "#0f766e", "#27272a", "#6b21a8", "#166534"],
    defaultAccent: "#1d4ed8",
    fonts: ["roboto", "inter"],
    defaultFont: "roboto",
    densities: ["compact", "normal"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><div class="who"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}</div>
<ul class="contact-list">{{#each contacts}}<li>{{this}}</li>{{/each}}{{#each links}}<li>{{this}}</li>{{/each}}</ul></header>
<div class="stack">${sectionsLoop(sectionBody({ skills: "table" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.8pt;line-height:1.42;--when:30mm}
.cv-header{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:end;border-bottom:2px solid var(--accent);padding-bottom:8px;margin-bottom:calc(10px*var(--density))}
.name{margin:0;font-size:20pt;color:#0b1220}
.headline{color:var(--accent);font-weight:500;margin-top:2px}
.contact-list{list-style:none;margin:0;padding:0;text-align:right;font-size:9pt;color:#374151}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(9px*var(--density))}
h2{margin:0 0 calc(5px*var(--density));font-size:10pt;text-transform:uppercase;letter-spacing:.12em;color:var(--accent)}
.row .when{font-weight:600;color:#111827}
.item{margin-bottom:calc(7px*var(--density))}
.item-date{font-variant-numeric:tabular-nums}`,
};

// ---------- Học thuật / Nghiên cứu ----------
const academic: TemplateSeedInput = {
  slug: "hoc-thuat",
  name: "Học thuật · Nghiên cứu",
  description: "Academic CV · học vấn và nghiên cứu lên đầu · cột thời gian",
  order: 21,
  previewAccent: "#7f1d1d",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections(
      ["summary", "education", "projects", "experience", "certificates", "skills", "languages", "activities"],
      {
        education: { maxItems: 5 },
        projects: { maxItems: 6, maxBullets: 3 },
        certificates: { maxItems: 10 },
      },
    ),
    summaryMaxChars: 400,
    leadSections: ["summary", "education"],
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["học thuật", "nghiên cứu", "học bổng", "giảng dạy"],
    standardNote:
      "Theo cấu trúc Academic CV quốc tế: học vấn, nghiên cứu/dự án, giảng dạy, giải thưởng - không giới hạn 1 trang.",
    recommendedFor: { seniority: ["fresher", "junior", "middle", "senior"], fields: ["education", "data"] },
  },
  designTokens: {
    palette: FORMAL_PALETTE,
    defaultAccent: "#7f1d1d",
    fonts: ["merriweather", "inter"],
    defaultFont: "merriweather",
    densities: ["normal", "airy", "compact"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" · ")}</header>
<div class="stack">${sectionsLoop(sectionBody({ dates: "left" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.5;--when:28mm}
.cv-header{text-align:center;margin-bottom:calc(12px*var(--density))}
.name{margin:0;font-size:20pt;font-weight:700;color:#111}
.headline{font-style:italic;margin-top:3px;color:#374151}
.contacts{margin-top:5px;font-size:9.5pt;color:#4b5563}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(14px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11pt;font-variant:small-caps;letter-spacing:.06em;color:var(--accent);border-bottom:.5px solid var(--accent-mid);padding-bottom:2px}
.item-title{font-family:var(--font-heading)}
.row .when{text-align:right;padding-right:8px}`,
};

// ---------- Sinh viên / Fresher ----------
const fresher: TemplateSeedInput = {
  slug: "sinh-vien",
  name: "Sinh viên · Fresher",
  description: "Học vấn, dự án, hoạt động lên trước · kỹ năng dạng thẻ",
  order: 22,
  previewAccent: "#0f766e",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections(
      ["summary", "education", "projects", "activities", "experience", "skills", "certificates", "languages"],
      {
        activities: { maxItems: 4, maxBullets: 2 },
        projects: { maxItems: 4, maxBullets: 3 },
      },
    ),
    summaryMaxChars: 300,
    leadSections: ["summary", "education", "projects", "activities"],
    supportsPhoto: true,
    atsFriendly: true,
    tags: ["sinh viên", "thực tập", "fresher", "ít kinh nghiệm"],
    standardNote: "Ưu tiên học vấn, dự án và hoạt động - phù hợp khi kinh nghiệm làm việc còn ít.",
    recommendedFor: { seniority: ["intern", "fresher"], fields: [] },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#0f766e",
    fonts: ["be-vietnam-pro", "inter", "roboto"],
    defaultFont: "be-vietnam-pro",
    densities: ["normal", "compact", "airy"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header">{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" · ")}</div></header>
<div class="stack">${sectionsLoop(sectionBody({ skills: "chips" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.45}
.cv-header{display:flex;gap:16px;align-items:center;padding:12px 16px;border-radius:12px;background:var(--accent);margin-bottom:calc(12px*var(--density))}
.cv-header,.name,.headline,.contacts{color:#fff}
.header-classic .cv-header{background:var(--accent-soft)}
.header-classic .name{color:#111827}.header-classic .headline{color:var(--accent)}.header-classic .contacts{color:#374151}
.photo{width:76px;height:76px;border-radius:999px;object-fit:cover;border:3px solid #fff;flex-shrink:0}
.name{margin:0;font-size:21pt}
.headline{font-weight:600;margin-top:2px}
.contacts{font-size:9.5pt;margin-top:4px;opacity:.95}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(7px*var(--density));font-size:11.5pt;color:var(--accent);display:flex;align-items:center;gap:8px}
h2::after{content:"";flex:1;height:2px;border-radius:2px;background:var(--accent-soft)}
.skill-title{font-size:.9em;color:#374151;margin-bottom:2px}`,
};

// ---------- Quản lý cấp cao ----------
const executive: TemplateSeedInput = {
  slug: "quan-ly-cap-cao",
  name: "Quản lý cấp cao",
  description: "Executive · tóm tắt nổi bật · năng lực cốt lõi 3 cột",
  order: 23,
  previewAccent: "#27272a",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections(
      ["summary", "skills", "experience", "education", "certificates", "languages", "projects", "activities"],
      {
        experience: { maxItems: 6, maxBullets: 5 },
        skills: { maxItems: 4 },
      },
    ),
    summaryMaxChars: 480,
    leadSections: ["summary", "skills"],
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["quản lý", "giám đốc", "senior", "trang trọng"],
    standardNote:
      "Theo cấu trúc executive resume: tóm tắt lãnh đạo, năng lực cốt lõi, rồi kinh nghiệm quản lý chi tiết.",
    recommendedFor: { seniority: ["senior", "lead", "manager"], fields: [] },
  },
  designTokens: {
    palette: ["#27272a", "#1e3a8a", "#7f1d1d", "#14532d", "#9a3412"],
    defaultAccent: "#27272a",
    fonts: ["merriweather", "inter", "be-vietnam-pro"],
    defaultFont: "merriweather",
    densities: ["normal", "airy", "compact"],
    headerStyles: ["classic", "band", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline("   ·   ")}</header>
<div class="stack">${sectionsLoop(sectionBody({ skills: "columns" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.5}
.cv-header{padding-bottom:10px;margin-bottom:calc(12px*var(--density));border-bottom:3px double var(--accent)}
.header-band .cv-header{background:var(--accent);padding:16px 20px;border:0;border-radius:4px}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.name{margin:0;font-size:24pt;font-weight:700;color:#111;letter-spacing:.01em}
.headline{margin-top:6px;font-size:10.5pt;text-transform:uppercase;letter-spacing:.18em;color:var(--accent);font-weight:600}
.contacts{margin-top:8px;font-size:9.5pt;color:#4b5563}
.stack{display:flex;flex-direction:column}

.sec-summary .summary{font-size:11pt;line-height:1.55;color:#1f2937;font-style:italic}
.sec{margin-bottom:calc(11px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11.5pt;font-weight:700;color:#111;letter-spacing:.04em;text-transform:uppercase}
h2::after{content:"";display:block;width:36px;height:2px;background:var(--accent);margin-top:4px}
.cols-list{columns:3;font-weight:500}`,
};

// ---------- Sáng tạo / Thiết kế ----------
const creative: TemplateSeedInput = {
  slug: "sang-tao",
  name: "Sáng tạo · Thiết kế",
  description: "Dải màu bên trái · số thứ tự mục · vẫn đọc được bởi ATS",
  order: 24,
  previewAccent: "#9a3412",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections(
      ["summary", "projects", "experience", "skills", "education", "certificates", "languages", "activities"],
      {
        projects: { maxItems: 5, maxBullets: 3 },
      },
    ),
    summaryMaxChars: 320,
    supportsPhoto: true,
    atsFriendly: true,
    tags: ["thiết kế", "sáng tạo", "portfolio", "có ảnh"],
    standardNote: "Phong cách nổi bật cho ngành sáng tạo nhưng giữ thứ tự đọc tuyến tính để hệ thống ATS vẫn đọc được.",
    recommendedFor: {
      seniority: ["fresher", "junior", "middle", "senior"],
      fields: ["design", "content", "marketing"],
    },
  },
  designTokens: {
    palette: ["#9a3412", "#9f1239", "#6b21a8", "#0f766e", "#1d4ed8", "#27272a"],
    defaultAccent: "#9a3412",
    fonts: ["be-vietnam-pro", "inter", "roboto"],
    defaultFont: "be-vietnam-pro",
    densities: ["normal", "compact", "airy"],
    headerStyles: ["classic", "band"],
  },
  html: `<div class="page">
<header class="cv-header">{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" / ")}</div></header>
<div class="body">${sectionsLoop(sectionBody({ skills: "chips", dates: "top" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.45;counter-reset:sec}
.page{border-left:7mm solid var(--accent);padding-left:12mm}
.cv-header{display:flex;gap:18px;align-items:center;margin-bottom:calc(14px*var(--density))}
.header-band .cv-header{background:var(--accent-soft);padding:14px;border-radius:10px}
.photo{width:84px;height:84px;object-fit:cover;border-radius:18px;flex-shrink:0}
.name{margin:0;font-size:25pt;line-height:1.05;font-weight:700;color:var(--accent);letter-spacing:-.02em}
.headline{margin-top:4px;font-size:12pt;font-weight:600;color:#111827}
.contacts{margin-top:6px;font-size:9.5pt;color:#4b5563}
.sec{margin-bottom:calc(14px*var(--density))}
h2{counter-increment:sec;margin:0 0 calc(8px*var(--density));font-size:13pt;color:#111827;display:flex;align-items:baseline;gap:10px}
h2::before{content:counter(sec,decimal-leading-zero);font-size:10pt;color:var(--accent);font-weight:700}
.item-date{color:var(--accent);font-weight:600;font-size:.88em;text-transform:uppercase;letter-spacing:.06em}
.chip{background:transparent;border:1px solid var(--accent-mid)}`,
};

// ---------- Marketing / Kinh doanh ----------
const marketingSales: TemplateSeedInput = {
  slug: "marketing-kinh-doanh",
  name: "Marketing · Kinh doanh",
  description: "2 cột · đầu trang màu · kỹ năng dạng thẻ bên phải",
  order: 25,
  previewAccent: "#9f1239",
  manifest: {
    ...IND,
    columns: 2,
    sections: standardSections([
      "summary",
      "experience",
      "projects",
      "activities",
      "skills",
      "education",
      "languages",
      "certificates",
    ]),
    summaryMaxChars: 320,
    supportsPhoto: true,
    atsFriendly: false,
    tags: ["marketing", "sales", "2 cột", "có ảnh"],
    standardNote:
      "Bố cục 2 cột cho marketing, bán hàng, truyền thông: kết quả công việc bên trái, kỹ năng và học vấn bên phải.",
    recommendedFor: {
      seniority: ["junior", "middle", "senior"],
      fields: ["marketing", "digital-marketing", "sales", "ecommerce"],
    },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#9f1239",
    fonts: ALL_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header">{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
<div class="contacts">{{#each contacts}}<span>{{this}}</span>{{/each}}{{#each links}}<span>{{this}}</span>{{/each}}</div></div></header>
<div class="cols"><main>${sectionsLoop(sectionBody(), { list: "mainSections" })}</main>
<aside>${sectionsLoop(sectionBody({ skills: "chips", dates: "top" }), { list: "sideSections" })}</aside></div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.5}
.cv-header{display:flex;gap:16px;align-items:center;background:var(--accent);color:#fff;border-radius:10px;padding:16px 18px;margin-bottom:calc(16px*var(--density))}
.header-classic .cv-header{background:none;color:inherit;padding:0 0 12px;border-bottom:3px solid var(--accent);border-radius:0}
.photo{width:78px;height:78px;border-radius:999px;object-fit:cover;border:3px solid #fff;flex-shrink:0}
.name{margin:0;font-size:22pt;line-height:1.1}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.headline{margin-top:3px;font-weight:600;font-size:11pt;color:var(--accent)}
.contacts{display:flex;flex-wrap:wrap;gap:3px 14px;margin-top:6px;font-size:9pt;color:#374151}
.cols{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:20px}
aside{background:#f9fafb;border-radius:10px;padding:12px 14px;align-self:start}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(7px*var(--density));font-size:11pt;color:var(--accent);text-transform:uppercase;letter-spacing:.08em}
aside h2{font-size:10pt}`,
};

// ---------- Dòng thời gian ----------
const timeline: TemplateSeedInput = {
  slug: "dong-thoi-gian",
  name: "Dòng thời gian",
  description: "Đường thời gian dọc có mốc · thấy rõ lộ trình sự nghiệp",
  order: 26,
  previewAccent: "#1e3a8a",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections([
      "summary",
      "experience",
      "education",
      "projects",
      "skills",
      "certificates",
      "languages",
      "activities",
    ]),
    summaryMaxChars: 340,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["timeline", "lộ trình", "1 cột"],
    standardNote: "Nhấn mạnh tiến trình nghề nghiệp bằng đường thời gian dọc - hợp khi có nhiều bước thăng tiến.",
    recommendedFor: { seniority: ["middle", "senior", "lead", "manager"], fields: [] },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#1e3a8a",
    fonts: ALL_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal", "airy"],
    headerStyles: ["classic", "band", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" · ")}</header>
${sectionsLoop(sectionBody({ dates: "top" }))}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.3pt;line-height:1.5}
.cv-header{margin-bottom:calc(16px*var(--density))}
.header-band .cv-header{background:var(--accent);padding:14px 18px;border-radius:8px}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.name{margin:0;font-size:24pt;color:#111827}
.headline{margin-top:3px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:5px;font-size:9.5pt;color:#4b5563}
.sec{margin-bottom:calc(14px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11.5pt;color:var(--accent);text-transform:uppercase;letter-spacing:.08em}
.sec-experience .sec-body,.sec-education .sec-body,.sec-projects .sec-body,.sec-activities .sec-body{border-left:2px solid var(--accent-mid);margin-left:6px;padding-left:18px}
.sec-experience .item,.sec-education .item,.sec-projects .item,.sec-activities .item{position:relative}
.sec-experience .item::before,.sec-education .item::before,.sec-projects .item::before,.sec-activities .item::before{content:"";position:absolute;left:-24.5px;top:4px;width:9px;height:9px;border-radius:999px;background:#fff;border:2.5px solid var(--accent)}
.item-date{color:var(--accent);font-weight:600;font-size:.88em}`,
};

// ---------- Tối giản ----------
const minimal: TemplateSeedInput = {
  slug: "toi-gian",
  name: "Tối giản",
  description: "Tiêu đề mục ở lề trái · nhiều khoảng trắng · thanh lịch",
  order: 27,
  previewAccent: "#27272a",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections([
      "summary",
      "experience",
      "education",
      "skills",
      "projects",
      "certificates",
      "languages",
      "activities",
    ], { experience: { maxItems: 4, maxBullets: 4 }, projects: { maxItems: 2 } }),
    summaryMaxChars: 340,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["tối giản", "thanh lịch", "1 cột"],
    standardNote: "Phong cách tối giản kiểu Thuỵ Sĩ: tiêu đề mục ở lề trái, nội dung bên phải, ít màu.",
    recommendedFor: { seniority: ["junior", "middle", "senior"], fields: ["design", "it", "finance"] },
  },
  designTokens: {
    palette: ["#27272a", "#1e3a8a", "#0f766e", "#9a3412", "#6b21a8"],
    defaultAccent: "#27272a",
    fonts: ALL_FONTS,
    defaultFont: "inter",
    densities: ["normal", "airy", "compact"],
    headerStyles: ["minimal", "classic"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline("   ")}</header>
${sectionsLoop(sectionBody())}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.6;color:#27272a}
.cv-header{margin-bottom:calc(22px*var(--density))}
.name{margin:0;font-size:26pt;font-weight:300;letter-spacing:-.01em;color:#111}
.headline{margin-top:4px;color:var(--accent);font-weight:500}
.contacts{margin-top:8px;font-size:9pt;color:#6b7280;white-space:pre-wrap}
.header-classic .cv-header{border-bottom:1px solid #e5e7eb;padding-bottom:12px}
.sec{display:grid;grid-template-columns:34mm minmax(0,1fr);gap:14px;margin-bottom:calc(16px*var(--density))}
h2{margin:0;font-size:8.5pt;font-weight:600;text-transform:uppercase;letter-spacing:.16em;color:var(--accent);padding-top:2px}
.item-title{font-weight:600}`,
};

export const INDUSTRY_TEMPLATES: TemplateSeedInput[] = [
  softwareEngineer,
  academic,
  fresher,
  executive,
  creative,
  marketingSales,
  timeline,
  minimal,
];
