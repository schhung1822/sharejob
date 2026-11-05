/**
 * Mẫu theo CẤU TRÚC chuẩn công khai của các nước/khu vực.
 * Không phải mẫu chính thức của tổ chức nào; không dùng logo hay nhận diện thương hiệu của họ.
 * Không có trường dữ liệu nhạy cảm (quốc tịch, giới tính, hôn nhân, ngày sinh...).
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

const INTL = { category: "international" as const, language: "en" as const };

const contactsInline = (sep: string) =>
  `<div class="contacts">{{join contacts "${sep}"}}{{#if links.length}}${sep}{{join links "${sep}"}}{{/if}}</div>`;

// ---------- Europass (EU) ----------
const europass: TemplateSeedInput = {
  slug: "europass",
  name: "Châu Âu · Europass",
  description: "Cột thời gian bên trái · hợp hồ sơ du học, việc làm tại EU",
  order: 10,
  previewAccent: "#1d4ed8",
  manifest: {
    ...INTL,
    region: "EU",
    columns: 1,
    sections: standardSections(
      ["summary", "experience", "education", "languages", "skills", "certificates", "projects", "activities"],
      {
        experience: { maxItems: 6, maxBullets: 5 },
        education: { maxItems: 4 },
      },
    ),
    summaryMaxChars: 420,
    supportsPhoto: true,
    atsFriendly: true,
    tags: ["EU", "du học", "cột thời gian", "ngoại ngữ"],
    standardNote: "Theo cấu trúc CV Europass của Liên minh châu Âu (không phải bản do Ủy ban châu Âu phát hành).",
    recommendedFor: { seniority: ["fresher", "junior", "middle", "senior"], fields: ["education", "it", "data"] },
  },
  designTokens: {
    palette: ["#1d4ed8", "#1e3a8a", "#0f766e", "#27272a", "#6b21a8"],
    defaultAccent: "#1d4ed8",
    fonts: ["inter", "roboto", "be-vietnam-pro"],
    defaultFont: "inter",
    densities: ["normal", "compact", "airy"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header">
<div class="doc-title">Curriculum Vitae</div>
<div class="top">{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
<ul class="contact-list">{{#each contacts}}<li>{{this}}</li>{{/each}}{{#each links}}<li>{{this}}</li>{{/each}}</ul></div></div>
</header>
${sectionsLoop(sectionBody({ dates: "left" }), { titleWrap: true })}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.5;--when:34mm}
.doc-title{font-size:9pt;letter-spacing:.16em;text-transform:uppercase;color:var(--accent);font-weight:600;margin-bottom:8px}
.top{display:flex;gap:16px;align-items:flex-start}
.photo{width:30mm;height:36mm;object-fit:cover;border-radius:4px;flex-shrink:0}
.name{margin:0;font-size:22pt;line-height:1.15;color:#111827}
.headline{margin-top:3px;font-size:11.5pt;color:#374151}
.contact-list{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:2px 16px;font-size:9.5pt;color:#374151}
.cv-header{margin-bottom:calc(16px*var(--density));padding-bottom:calc(12px*var(--density));border-bottom:1px solid #d1d5db}
.sec{margin-bottom:calc(14px*var(--density))}
h2{display:flex;align-items:center;gap:10px;margin:0 0 calc(8px*var(--density));font-size:10pt;text-transform:uppercase;letter-spacing:.1em;color:var(--accent)}
h2::after{content:"";flex:1;height:1px;background:var(--accent-mid)}
.row .when{text-align:right;padding-right:6px;border-right:2px solid var(--accent-soft)}
.sec-summary .summary,.sec-skills .skill-group{margin-left:calc(var(--when) + 10px)}
.header-minimal .doc-title{display:none}`,
};

// ---------- Kiểu Harvard (Mỹ) ----------
const harvardBody = sectionBody({ org: "company-first" });
const harvard: TemplateSeedInput = {
  slug: "harvard",
  name: "Kiểu Harvard (Mỹ)",
  description: "1 trang · serif · học vấn đặt đầu · chuẩn resume đại học Mỹ",
  order: 11,
  previewAccent: "#111827",
  manifest: {
    ...INTL,
    region: "US",
    columns: 1,
    sections: standardSections(
      ["summary", "education", "experience", "activities", "skills", "languages", "certificates", "projects"],
      {
        experience: { maxItems: 4, maxBullets: 4 },
        education: { maxItems: 2 },
        activities: { maxItems: 3, maxBullets: 2 },
      },
    ),
    summaryMaxChars: 280,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["US", "1 trang", "serif", "sinh viên", "du học"],
    standardNote:
      "Theo cấu trúc hướng dẫn resume phổ biến của các trung tâm hướng nghiệp đại học Mỹ (kiểu Harvard) - không phải mẫu chính thức của trường.",
    recommendedFor: { seniority: ["intern", "fresher", "junior"], fields: ["finance", "data", "education"] },
  },
  designTokens: {
    palette: FORMAL_PALETTE,
    defaultAccent: "#111827",
    fonts: ["merriweather", "inter"],
    defaultFont: "merriweather",
    densities: ["compact", "normal"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" • ")}</header>
<div class="stack">${sectionsLoop(harvardBody)}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.5pt;line-height:1.4;font-family:var(--font-heading)}
.cv-header{text-align:center;margin-bottom:calc(10px*var(--density))}
.name{margin:0;font-size:18pt;font-weight:700;color:#000}
.headline{font-style:italic;color:#333;margin-top:2px}
.contacts{margin-top:4px;font-size:9.5pt;color:#222}
.stack{display:flex;flex-direction:column}
.sec-summary{order:-2}.sec-education{order:-1}
.sec{margin-bottom:calc(10px*var(--density))}
h2{margin:0 0 calc(6px*var(--density));font-size:10.5pt;text-transform:uppercase;letter-spacing:.06em;color:var(--accent);border-bottom:1px solid #000;padding-bottom:2px;text-align:center}
.item-title{font-weight:700;color:#000;font-family:var(--font-heading)}
.item-sub{font-style:italic;color:#111}
.item-date,.item-loc{color:#111;font-size:.95em}
.item{margin-bottom:calc(8px*var(--density))}
ul{padding-left:18px}`,
};

// ---------- Mỹ - ATS 1 trang ----------
const usAts: TemplateSeedInput = {
  slug: "us-ats",
  name: "Mỹ · ATS 1 trang",
  description: "Tối giản tuyệt đối, chữ đen trắng · lọt mọi hệ thống ATS",
  order: 12,
  previewAccent: "#27272a",
  manifest: {
    ...INTL,
    region: "US",
    columns: 1,
    sections: standardSections(
      ["summary", "skills", "experience", "projects", "education", "certificates", "languages", "activities"],
      {
        experience: { maxItems: 4, maxBullets: 4 },
        projects: { maxItems: 2, maxBullets: 2 },
      },
    ),
    summaryMaxChars: 300,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["US", "ATS", "1 trang", "không ảnh"],
    standardNote: "Theo khuyến nghị resume ATS phổ biến tại Mỹ: 1 cột, không ảnh, không bảng, tiêu đề mục chuẩn.",
    recommendedFor: { seniority: ["junior", "middle", "senior"], fields: [] },
  },
  designTokens: {
    palette: ["#27272a", "#1e3a8a", "#14532d", "#7f1d1d"],
    defaultAccent: "#27272a",
    fonts: ["roboto", "inter"],
    defaultFont: "roboto",
    densities: ["compact", "normal"],
    headerStyles: ["minimal", "classic"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" | ")}</header>
${sectionsLoop(sectionBody())}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.5pt;line-height:1.4;color:#111}
.cv-header{margin-bottom:calc(10px*var(--density))}
.name{margin:0;font-size:20pt;font-weight:700;color:#000}
.headline{font-weight:500;margin-top:2px}
.contacts{margin-top:3px;font-size:9.5pt}
.header-classic .cv-header{border-bottom:2px solid var(--accent);padding-bottom:6px}
.sec{margin-bottom:calc(9px*var(--density))}
h2{margin:0 0 calc(5px*var(--density));font-size:11pt;font-weight:700;text-transform:uppercase;color:var(--accent);border-bottom:1px solid #9ca3af}
.item{margin-bottom:calc(7px*var(--density))}
.item-title{color:#000}`,
};

// ---------- Anh Quốc - UK CV ----------
const ukCv: TemplateSeedInput = {
  slug: "uk-cv",
  name: "Anh Quốc · UK CV",
  description: "Personal statement nổi bật · 2 trang · tiêu đề có vạch màu",
  order: 13,
  previewAccent: "#1e3a8a",
  manifest: {
    ...INTL,
    region: "UK",
    columns: 1,
    sections: standardSections(
      ["summary", "experience", "education", "skills", "certificates", "languages", "projects", "activities"],
      {
        experience: { maxItems: 6, maxBullets: 5 },
      },
    ),
    summaryMaxChars: 460,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["UK", "2 trang", "personal statement"],
    standardNote: "Theo cấu trúc CV phổ biến tại Anh Quốc: mở đầu bằng personal statement, không ảnh, tối đa 2 trang.",
    recommendedFor: { seniority: ["junior", "middle", "senior"], fields: [] },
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
<header class="cv-header"><div class="who"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}</div>
<ul class="contact-list">{{#each contacts}}<li>{{this}}</li>{{/each}}{{#each links}}<li>{{this}}</li>{{/each}}</ul></header>
${sectionsLoop(sectionBody())}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.5pt;line-height:1.5}
.cv-header{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:end;padding-bottom:calc(12px*var(--density));margin-bottom:calc(14px*var(--density));border-bottom:1px solid #e5e7eb}
.name{margin:0;font-size:24pt;line-height:1.1;color:#111827}
.headline{margin-top:4px;font-size:12pt;color:var(--accent);font-weight:600}
.contact-list{list-style:none;margin:0;padding:0;text-align:right;font-size:9.5pt;color:#374151}
.header-band .cv-header{background:var(--accent);border:0;border-radius:6px;padding:14px 18px}
.header-band .name,.header-band .headline,.header-band .contact-list{color:#fff}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:12pt;color:#111827;padding-left:10px;border-left:4px solid var(--accent)}
.sec-summary .summary{font-size:11pt;color:#1f2937}`,
};

// ---------- Úc - Resume ----------
const auResume: TemplateSeedInput = {
  slug: "au-resume",
  name: "Úc · Resume",
  description: "Kỹ năng chính đặt ngay sau tóm tắt · đầu trang màu nhạt",
  order: 14,
  previewAccent: "#0f766e",
  manifest: {
    ...INTL,
    region: "AU",
    columns: 1,
    sections: standardSections(
      ["summary", "skills", "experience", "education", "certificates", "languages", "projects", "activities"],
      {
        experience: { maxItems: 6, maxBullets: 5 },
      },
    ),
    summaryMaxChars: 400,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["AU", "key skills", "2-3 trang"],
    standardNote:
      "Theo cấu trúc resume phổ biến tại Úc: career summary, key skills, rồi kinh nghiệm theo thứ tự thời gian đảo ngược.",
    recommendedFor: { seniority: ["junior", "middle", "senior"], fields: [] },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#0f766e",
    fonts: ["inter", "be-vietnam-pro", "roboto"],
    defaultFont: "inter",
    densities: ["compact", "normal", "airy"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline("  ·  ")}</header>
<div class="stack">${sectionsLoop(sectionBody({ skills: "columns" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.5pt;line-height:1.5}
.cv-header{background:var(--accent-soft);border-radius:8px;padding:14px 18px;margin-bottom:calc(14px*var(--density))}
.header-classic .cv-header{background:none;padding:0 0 10px;border-bottom:2px solid var(--accent);border-radius:0}
.name{margin:0;font-size:22pt;color:#111827}
.headline{margin-top:3px;font-weight:600;color:var(--accent)}
.contacts{margin-top:5px;font-size:9.5pt;color:#374151}
.stack{display:flex;flex-direction:column}
.sec-summary{order:-2}.sec-skills{order:-1}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(7px*var(--density));font-size:11pt;color:var(--accent);text-transform:uppercase;letter-spacing:.08em}
.cols-list{columns:3}`,
};

// ---------- Canada - Resume ----------
const caResume: TemplateSeedInput = {
  slug: "ca-resume",
  name: "Canada · Resume",
  description: "Khối tóm tắt năng lực nổi bật · tiêu đề gạch ngắn màu",
  order: 15,
  previewAccent: "#9f1239",
  manifest: {
    ...INTL,
    region: "CA",
    columns: 1,
    sections: standardSections(
      ["summary", "skills", "experience", "education", "certificates", "languages", "projects", "activities"],
      {
        experience: { maxItems: 5, maxBullets: 4 },
      },
    ),
    summaryMaxChars: 380,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["CA", "summary of qualifications", "không ảnh"],
    standardNote:
      "Theo cấu trúc resume phổ biến tại Canada: summary of qualifications đầu trang, không ảnh, 1-2 trang.",
    recommendedFor: { seniority: ["junior", "middle", "senior"], fields: [] },
  },
  designTokens: {
    palette: SAFE_PALETTE,
    defaultAccent: "#9f1239",
    fonts: ALL_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" · ")}</header>
<div class="stack">${sectionsLoop(sectionBody())}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10.5pt;line-height:1.5}
.cv-header{margin-bottom:calc(14px*var(--density))}
.name{margin:0;font-size:23pt;color:#111827;letter-spacing:.01em}
.name::after{content:"";display:block;width:48px;height:4px;border-radius:2px;background:var(--accent);margin-top:8px}
.header-minimal .name::after{display:none}
.headline{margin-top:6px;font-weight:600;color:#1f2937}
.contacts{margin-top:4px;font-size:9.5pt;color:#4b5563}
.stack{display:flex;flex-direction:column}
.sec-summary{order:-2}.sec-skills{order:-1}
.sec-summary,.sec-skills{background:var(--accent-soft);border-radius:6px;padding:10px 14px}
.sec-summary{border-bottom-left-radius:0;border-bottom-right-radius:0;margin-bottom:0!important}
.sec-skills{border-top-left-radius:0;border-top-right-radius:0}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(6px*var(--density));font-size:11pt;color:var(--accent);font-weight:700}`,
};

// ---------- Đức - Lebenslauf ----------
const deLebenslauf: TemplateSeedInput = {
  slug: "de-lebenslauf",
  name: "Đức · Lebenslauf",
  description: "Dạng bảng thời gian · ảnh góc phải · gọn và chính xác",
  order: 16,
  previewAccent: "#27272a",
  manifest: {
    ...INTL,
    region: "DE",
    columns: 1,
    sections: standardSections(
      ["summary", "experience", "education", "skills", "languages", "certificates", "projects", "activities"],
      {
        experience: { maxItems: 6, maxBullets: 4 },
        education: { maxItems: 4 },
      },
    ),
    summaryMaxChars: 320,
    supportsPhoto: true,
    atsFriendly: true,
    tags: ["DE", "tabellarisch", "có ảnh", "Đức/Áo/Thuỵ Sĩ"],
    standardNote:
      "Theo cấu trúc tabellarischer Lebenslauf phổ biến tại Đức: mốc thời gian bên trái, nội dung bên phải.",
    recommendedFor: { seniority: ["fresher", "junior", "middle", "senior"], fields: ["it", "operations"] },
  },
  designTokens: {
    palette: ["#27272a", "#1e3a8a", "#0f766e", "#7f1d1d"],
    defaultAccent: "#27272a",
    fonts: ["inter", "roboto", "merriweather"],
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><div class="who"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
<ul class="contact-list">{{#each contacts}}<li>{{this}}</li>{{/each}}{{#each links}}<li>{{this}}</li>{{/each}}</ul></div>
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}</header>
${sectionsLoop(sectionBody({ dates: "left", skills: "table" }))}
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.8pt;line-height:1.45;--when:36mm}
.cv-header{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;margin-bottom:calc(12px*var(--density))}
.name{margin:0;font-size:22pt;font-weight:600;color:#111}
.headline{margin-top:4px;color:#374151;font-size:11pt}
.contact-list{list-style:none;margin:10px 0 0;padding:0;font-size:9.5pt;color:#374151}
.photo{width:30mm;height:38mm;object-fit:cover;border-radius:2px;flex-shrink:0}
.sec{margin-bottom:calc(14px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:12pt;font-weight:600;color:var(--accent);border-bottom:1px solid #9ca3af;padding-bottom:3px}
.row .when{color:#111;font-weight:500}
.sec-summary .summary{padding-left:calc(var(--when) + 10px)}`,
};

// ---------- Nhật Bản - Shokumu keirekisho ----------
const jpBody = `{{#if (eq key "summary")}}<div class="box"><p class="summary">{{@root.summary}}</p></div>{{/if}}
{{#if (or (eq key "experience") (eq key "projects") (eq key "activities"))}}{{#each items}}<table class="job"><thead><tr><th class="j-when">{{period}}</th><th class="j-org">{{#if company}}{{company}}{{else}}{{name}}{{/if}}{{#if location}} · {{location}}{{/if}}</th></tr></thead>
<tbody><tr><td colspan="2"><div class="j-title">{{#if company}}{{title}}{{else}}{{role}}{{/if}}</div>{{#if bullets.length}}<ul>{{#each bullets}}<li>{{this}}</li>{{/each}}</ul>{{/if}}{{#if link}}<div class="item-link">{{link}}</div>{{/if}}</td></tr></tbody></table>{{/each}}{{/if}}
{{#if (eq key "education")}}<table class="grid">{{#each items}}<tr><td class="g-k">{{period}}</td><td>{{school}}{{#if (or degree major)}} · {{degree}}{{#if (and degree major)}} · {{/if}}{{major}}{{/if}}{{#if honors}} · {{honors}}{{/if}}</td></tr>{{/each}}</table>{{/if}}
{{#if (eq key "skills")}}<table class="grid">{{#each items}}<tr><td class="g-k">{{title}}</td><td>{{join items ", "}}</td></tr>{{/each}}</table>{{/if}}
{{#if (eq key "languages")}}<table class="grid">{{#each items}}<tr><td class="g-k">{{name}}</td><td>{{level}}</td></tr>{{/each}}</table>{{/if}}
{{#if (eq key "certificates")}}<table class="grid">{{#each items}}<tr><td class="g-k">{{year}}</td><td>{{name}}{{#if issuer}} · {{issuer}}{{/if}}</td></tr>{{/each}}</table>{{/if}}`;
const jpShokumu: TemplateSeedInput = {
  slug: "jp-shokumu",
  name: "Nhật Bản · Shokumu keirekisho",
  description: "Tóm tắt kinh nghiệm trong khung · mỗi công ty một bảng",
  order: 17,
  previewAccent: "#1e3a8a",
  manifest: {
    ...INTL,
    region: "JP",
    columns: 1,
    sections: standardSections(
      ["summary", "experience", "skills", "certificates", "languages", "education", "projects", "activities"],
      {
        experience: { maxItems: 6, maxBullets: 5 },
      },
    ),
    summaryMaxChars: 420,
    supportsPhoto: false,
    atsFriendly: true,
    tags: ["JP", "職務経歴書", "dạng bảng"],
    standardNote:
      "Theo cấu trúc 職務経歴書 (shokumu keirekisho) phổ biến tại Nhật: tóm tắt kinh nghiệm, rồi chi tiết từng công ty.",
    recommendedFor: { seniority: ["junior", "middle", "senior"], fields: ["it", "operations"] },
  },
  designTokens: {
    palette: ["#1e3a8a", "#27272a", "#14532d", "#7f1d1d"],
    defaultAccent: "#1e3a8a",
    fonts: ["inter", "roboto", "be-vietnam-pro"],
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><div class="doc-title">職務経歴書</div>
<div class="who"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${contactsInline(" / ")}</div></header>
${sectionsLoop(jpBody)}
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.6pt;line-height:1.45}
.cv-header{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:2px solid var(--accent);padding-bottom:8px;margin-bottom:calc(14px*var(--density))}
.doc-title{font-size:18pt;font-weight:700;letter-spacing:.2em;color:#111}
.header-minimal .doc-title{display:none}
.who{text-align:right}
.name{margin:0;font-size:15pt;color:#111}
.headline{font-size:10pt;color:#374151}
.contacts{font-size:9pt;color:#4b5563;margin-top:2px}
.sec{margin-bottom:calc(14px*var(--density))}
h2{margin:0 0 calc(6px*var(--density));font-size:11pt;color:#fff;background:var(--accent);padding:3px 10px}
.box{border:1px solid #9ca3af;padding:8px 12px}
table{width:100%;border-collapse:collapse;break-inside:avoid;margin-bottom:calc(6px*var(--density))}
.job th{background:var(--accent-soft);border:1px solid #9ca3af;padding:4px 8px;text-align:left;font-weight:600}
.job .j-when{width:32mm;white-space:nowrap;font-weight:500}
.job td{border:1px solid #9ca3af;border-top:0;padding:4px 10px}
.j-title{font-weight:600}
.grid td{border:1px solid #9ca3af;padding:4px 8px;vertical-align:top}
.grid .g-k{width:32mm;background:#f9fafb;font-weight:500}`,
};

export const INTERNATIONAL_TEMPLATES: TemplateSeedInput[] = [
  europass,
  harvard,
  usAts,
  ukCv,
  auResume,
  caResume,
  deLebenslauf,
  jpShokumu,
];
