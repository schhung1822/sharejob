/**
 * Mẫu theo ngành / cấp độ / phong cách. Mỗi mẫu có một cá tính riêng (kỹ sư: sắc nét · học thuật: trang nhã ·
 * sinh viên: tươi sáng · cấp cao: điềm đạm · sáng tạo: táo bạo · kinh doanh: năng động · dòng thời gian: mốc rõ ·
 * tối giản: tiết chế). Mẫu 1 cột giữ thứ tự đọc tuyến tính (ATS đọc được); mẫu 2 cột đặt `atsFriendly: false`.
 */
import {
  CONTACT_INLINE,
  CONTACT_PLAIN,
  FORMAL_PALETTE,
  PAGE_CSS,
  SAFE_PALETTE,
  SANS_FONTS,
  SERIF_FONTS,
  sectionBody,
  sectionsLoop,
  sidebarBackdrop,
  standardSections,
  type TemplateSeedInput,
} from "./shared";

const IND = { category: "industry" as const, region: "VN", language: "vi" as const };

// ---------- Kỹ sư phần mềm ----------
const softwareEngineer: TemplateSeedInput = {
  slug: "ky-su-phan-mem",
  name: "Kỹ sư phần mềm",
  description: "Gọn, sắc nét · kỹ năng kỹ thuật và dự án lên đầu · bảng kỹ năng dễ quét",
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
${CONTACT_INLINE}</header>
<div class="stack">${sectionsLoop(sectionBody({ skills: "table" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.6pt;line-height:1.42;color:#1e293b;--when:29mm;--ink:color-mix(in srgb,var(--accent) 78%,#000)}
.page{padding:0 13mm}
.cv-header{position:relative;padding-bottom:calc(10px*var(--density));margin-bottom:calc(13px*var(--density));border-bottom:2px solid #0f172a}
.cv-header::after{content:"";position:absolute;left:0;bottom:-2px;width:48px;height:2px;background:var(--accent)}
.name{margin:0;overflow-wrap:anywhere;font-size:25pt;line-height:1.08;font-weight:700;letter-spacing:-.025em;color:#0b1220}
.headline{margin-top:4px;font-size:11.5pt;font-weight:500;color:var(--accent)}
.contacts{margin-top:8px;gap:2px 16px;font-size:8.8pt;color:#334155}
.contacts .ic{color:var(--accent)}
.header-minimal .cv-header{border-bottom:1px solid #cbd5e1}
.header-minimal .cv-header::after{display:none}
.header-minimal .name{font-size:22pt;font-weight:600}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(10px*var(--density))}
h2{margin:0 0 calc(6px*var(--density));padding:3px 9px;font-size:8.4pt;line-height:1.3;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:var(--ink);background:var(--accent-soft);border-left:3px solid var(--accent)}
.header-minimal h2{padding:0 0 3px;background:none;border-left:0;border-bottom:1px solid var(--accent-mid);color:var(--accent)}
.item{margin-bottom:calc(7px*var(--density))}
.item-title{font-size:10pt;color:#0b1220}
.item-sub{color:var(--ink);font-weight:500}
.item-date{color:#475569}
li{margin:calc(1.5px*var(--density)) 0}
.sec-summary .summary{color:#334155}
.sec-projects .item-sub{display:inline-block;margin-top:1px;padding:0 7px;border-radius:4px;background:var(--accent-soft);font-size:.9em;font-weight:600}
.kv .row{margin:0;padding:calc(2.5px*var(--density)) 0;border-bottom:1px solid #e8edf3;break-inside:avoid}
.kv .row:last-child{border-bottom:0}
.row .when{color:#0b1220;font-size:1em;font-weight:700}
.row .what{color:#334155}
.sec-languages ul.plain,.sec-certificates ul.plain{columns:2;column-gap:22px}
.sec-languages ul.plain li,.sec-certificates ul.plain li{position:relative;break-inside:avoid;margin:0;padding:calc(2px*var(--density)) 0 calc(2px*var(--density)) 12px}
.sec-languages ul.plain li::before,.sec-certificates ul.plain li::before{content:"";position:absolute;left:0;top:calc(.56em + 2px*var(--density));width:4px;height:4px;background:var(--accent)}`,
};

// ---------- Học thuật / Nghiên cứu ----------
const academic: TemplateSeedInput = {
  slug: "hoc-thuat",
  name: "Học thuật · Nghiên cứu",
  description: "Academic CV · chữ có chân trang nhã · học vấn và nghiên cứu lên đầu · cột thời gian bên trái",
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
    fonts: ["merriweather"],
    defaultFont: "merriweather",
    densities: ["normal", "airy", "compact"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_PLAIN}</header>
<div class="stack">${sectionsLoop(sectionBody({ dates: "left" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-family:var(--font-heading);font-size:9.3pt;line-height:1.62;color:#1f2937;--when:31mm;--ink:color-mix(in srgb,var(--accent) 85%,#000)}
.page{padding:0 16mm}
.cv-header{position:relative;text-align:center;padding-bottom:calc(18px*var(--density));margin-bottom:calc(18px*var(--density))}
.cv-header::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:var(--accent-mid)}
.cv-header::before{content:"";position:absolute;left:50%;bottom:-4px;z-index:1;width:8px;height:8px;background:var(--accent);box-shadow:0 0 0 5px #fff;transform:translateX(-50%) rotate(45deg)}
.name{margin:0;overflow-wrap:anywhere;font-size:22pt;line-height:1.2;font-weight:400;letter-spacing:.015em;color:#111827}
.headline{margin-top:5px;font-size:10pt;font-style:italic;color:var(--ink)}
.contacts{margin-top:9px;font-size:8.6pt;color:#475569}
.contacts span+span::before{content:"";display:inline-block;width:3px;height:3px;margin:0 9px 2px 4px;background:var(--accent);transform:rotate(45deg);vertical-align:middle}
.header-minimal .cv-header{text-align:left;padding-bottom:12px}
.header-minimal .cv-header::before{display:none}
.header-minimal .cv-header::after{background:#cbd5e1}
.header-minimal .name{font-size:21pt}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(14px*var(--density))}
h2{display:flex;align-items:center;gap:12px;margin:0 0 calc(9px*var(--density));font-size:9.4pt;line-height:1.3;font-weight:700;letter-spacing:.17em;text-transform:uppercase;color:var(--accent)}
h2::after{content:"";flex:1;height:3px;border-top:.6pt solid var(--accent-mid);border-bottom:.6pt solid var(--accent-mid)}
.item{margin-bottom:calc(10px*var(--density))}
.row{align-items:start;gap:16px}
.row .when{padding-top:.12em;text-align:right;font-size:8.5pt;font-weight:400;color:#64748b}
.item.row .when{white-space:nowrap}
.item-title{font-size:10pt;color:#111827}
.item-sub{font-style:italic;color:#475569}
.item-note{font-style:italic}
li{margin:calc(2px*var(--density)) 0}
.sec-summary .summary{font-size:9.5pt;line-height:1.7;color:#27272a}
.sec-education .item-title{font-size:10.4pt}
.kv .row{margin-bottom:calc(3px*var(--density))}
.kv .row{break-inside:avoid}
.kv .when{font-size:9pt;font-weight:700;color:#1f2937}
.sec-certificates .kv .when{font-weight:400;color:#64748b;font-size:8.5pt}
.skill-title{font-weight:700;color:#111827}`,
};

// ---------- Sinh viên / Fresher ----------
const fresher: TemplateSeedInput = {
  slug: "sinh-vien",
  name: "Sinh viên · Fresher",
  description: "Tươi sáng · thẻ học vấn và dự án nổi bật · kỹ năng dạng thẻ bo tròn",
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
    fonts: ["be-vietnam-pro", "jakarta", "inter"],
    defaultFont: "be-vietnam-pro",
    densities: ["normal", "compact", "airy"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header">{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_INLINE}</div></header>
<div class="stack">${sectionsLoop(sectionBody({ skills: "chips" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.9pt;line-height:1.48;color:#1e293b;--ink:color-mix(in srgb,var(--accent) 80%,#000)}
.page{padding:0 13mm}
.cv-header{position:relative;overflow:hidden;display:flex;gap:18px;align-items:center;padding:20px 24px;border-radius:18px;color:#fff;background:linear-gradient(125deg,var(--accent),color-mix(in srgb,var(--accent) 68%,#000));margin-bottom:calc(18px*var(--density))}
.cv-header::before{content:"";position:absolute;right:-38px;top:-62px;width:190px;height:190px;border-radius:50%;background:rgba(255,255,255,.09)}
.cv-header::after{content:"";position:absolute;right:70px;bottom:-72px;width:120px;height:120px;border-radius:50%;background:rgba(255,255,255,.06)}
.cv-header>*{position:relative;z-index:1}
.photo{width:26mm;height:26mm;flex:none;border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:0 0 0 3px rgba(255,255,255,.28)}
.who{min-width:0}
.name{margin:0;overflow-wrap:anywhere;font-size:25pt;line-height:1.08;font-weight:700;letter-spacing:-.02em;color:#fff}
.headline{margin-top:4px;font-size:11.5pt;font-weight:600;color:rgba(255,255,255,.94)}
.contacts{margin-top:10px;gap:5px 7px;font-size:8.6pt}
.contacts .ct{padding:2px 10px 2px 8px;border-radius:999px;background:rgba(255,255,255,.17);color:#fff}
.header-classic .cv-header{background:color-mix(in srgb,var(--accent) 7%,#fff);border:1px solid color-mix(in srgb,var(--accent) 22%,#fff);color:#0f172a}
.header-classic .cv-header::before{background:color-mix(in srgb,var(--accent) 9%,transparent)}
.header-classic .cv-header::after{background:color-mix(in srgb,var(--accent) 6%,transparent)}
.header-classic .name{color:#0f172a}
.header-classic .headline{color:var(--ink)}
.header-classic .contacts .ct{background:#fff;border:1px solid color-mix(in srgb,var(--accent) 22%,#fff);color:#334155}
.header-classic .contacts .ic{color:var(--accent)}
.header-classic .photo{border-color:#fff;box-shadow:0 0 0 3px var(--accent-mid)}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(14px*var(--density))}
h2{display:flex;align-items:center;gap:9px;margin:0 0 calc(9px*var(--density));font-size:12pt;line-height:1.3;font-weight:700;color:#0f172a}
h2::before{content:"";flex:none;width:5px;height:16px;border-radius:3px;background:var(--accent)}
h2::after{content:"";flex:1;height:1px;background:color-mix(in srgb,var(--accent) 16%,#fff)}
.item-title{font-size:10.4pt}
.item-sub{color:var(--ink);font-weight:600}
.item-date{padding:1px 9px;border-radius:999px;background:var(--accent-soft);color:var(--ink);font-size:8pt;font-weight:700}
.sec-summary .summary{font-size:10.2pt}
.sec-education .item{padding:10px 14px;border-radius:12px;background:color-mix(in srgb,var(--accent) 6%,#fff);border:1px solid color-mix(in srgb,var(--accent) 16%,#fff)}
.sec-education .item-title{font-size:11pt}
.sec-education .item-date{background:#fff;border:1px solid var(--accent-mid)}
.sec-projects .item,.sec-activities .item{padding:8px 12px 8px 15px;border-radius:10px;border:1px solid #e2e8f0;box-shadow:inset 3px 0 0 var(--accent)}
.sec-projects .item-title{font-size:10.8pt}
.skill-title{margin-top:3px;font-size:8.4pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#475569}
.chip{padding:2px 11px;border-radius:999px;font-weight:500}
.skill-group{break-inside:avoid}
.skill-title{break-after:avoid}`,
};

// ---------- Quản lý cấp cao ----------
const executive: TemplateSeedInput = {
  slug: "quan-ly-cap-cao",
  name: "Quản lý cấp cao",
  description: "Điềm đạm, sang trọng · nhiều khoảng trắng · năng lực cốt lõi 3 cột",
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
    fonts: SERIF_FONTS,
    defaultFont: "playfair",
    densities: ["normal", "airy", "compact"],
    headerStyles: ["classic", "band", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_PLAIN}</header>
<div class="stack">${sectionsLoop(sectionBody({ skills: "columns" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.6;color:#27272a;--ink:color-mix(in srgb,var(--accent) 88%,#000)}
.page{padding:0 17mm}
.cv-header{margin-bottom:calc(20px*var(--density))}
.name{margin:0;overflow-wrap:anywhere;font-size:29pt;line-height:1.1;font-weight:600;letter-spacing:-.01em;color:#18181b}
.headline{margin-top:9px;font-family:var(--font-body);font-size:9pt;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:var(--accent)}
.contacts{margin-top:11px;font-size:9pt;color:#475569}
.contacts span+span::before{content:"";display:inline-block;width:1px;height:.9em;margin:0 10px 0 6px;background:#cbd5e1;vertical-align:-1px}
.header-band .cv-header{padding:22px 26px;border-radius:3px;background:var(--accent)}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.header-band .contacts span+span::before{background:rgba(255,255,255,.5)}
.header-minimal .name{font-size:22pt}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(17px*var(--density))}
h2{position:relative;margin:0 0 calc(10px*var(--density));padding-top:calc(11px*var(--density));border-top:1px solid #d6dbe3;font-size:12.5pt;line-height:1.3;font-weight:600;letter-spacing:.005em;color:#18181b}
h2::before{content:"";position:absolute;left:0;top:-1px;width:38px;height:2px;background:var(--accent)}
.sec-summary .summary{font-size:10.8pt;line-height:1.72;color:#27272a}
.item{margin-bottom:calc(14px*var(--density))}
.item-title{font-family:var(--font-heading);font-size:11.5pt;font-weight:600;font-variant-numeric:lining-nums;color:#18181b}
.item-sub{margin-top:1px;font-size:8.7pt;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--accent)}
.item-date{font-size:9pt;font-weight:500;color:#64748b;letter-spacing:.01em}
li{margin:calc(2.5px*var(--density)) 0}
.sec-skills .sec-body{padding:calc(13px*var(--density)) 20px calc(8px*var(--density));border-radius:3px;background:color-mix(in srgb,var(--accent) 5%,#fff)}
.cols-list{columns:3;column-gap:24px;margin:0;padding:0;list-style:none}
.cols-list li{position:relative;margin:0 0 calc(5px*var(--density));padding-left:14px;font-weight:500}
.cols-list li::before{content:"";position:absolute;left:1px;top:.6em;width:5px;height:5px;background:var(--accent);transform:rotate(45deg)}
.sec-languages ul.plain,.sec-certificates ul.plain{columns:2;column-gap:28px}
.sec-languages ul.plain li,.sec-certificates ul.plain li{break-inside:avoid}`,
};

// ---------- Sáng tạo / Thiết kế ----------
const creative: TemplateSeedInput = {
  slug: "sang-tao",
  name: "Sáng tạo · Thiết kế",
  description: "Dải màu tràn mép · số thứ tự mục · thẻ dự án nổi bật · vẫn đọc được bởi ATS",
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
    fonts: ["jakarta", "be-vietnam-pro", "playfair"],
    defaultFont: "jakarta",
    densities: ["normal", "compact", "airy"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header"><div class="who"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_INLINE}</div>
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}</header>
<div class="body">${sectionsLoop(sectionBody({ skills: "chips", dates: "top" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.9pt;line-height:1.5;color:#1e293b;counter-reset:sec;--ink:color-mix(in srgb,var(--accent) 82%,#000)}
.cv-header{position:relative;display:flex;gap:22px;align-items:center;justify-content:space-between;margin:-12mm -14mm calc(10px*var(--density) - 3mm);padding:14mm 14mm 17mm;color:#fff;background:linear-gradient(115deg,var(--accent),color-mix(in srgb,var(--accent) 64%,#000));clip-path:polygon(0 0,100% 0,100% calc(100% - 9mm),0 100%)}
.cv-header::before{content:"";position:absolute;right:26mm;top:-24mm;width:72mm;height:72mm;border-radius:50%;background:rgba(255,255,255,.08)}
.cv-header>*{position:relative;z-index:1}
.who{min-width:0}
.photo{flex:none;width:33mm;height:33mm;margin-right:3mm;border-radius:22px;object-fit:cover;border:3px solid #fff;box-shadow:6px 6px 0 rgba(255,255,255,.26);transform:rotate(3deg)}
.name{margin:0;overflow-wrap:anywhere;font-size:30pt;line-height:1.04;font-weight:700;letter-spacing:-.03em;color:#fff}
.headline{margin-top:7px;font-size:12.5pt;font-weight:600;color:rgba(255,255,255,.95)}
.contacts{margin-top:13px;gap:4px 15px;font-size:8.8pt;color:#fff}
.header-classic .cv-header{margin:0 0 calc(20px*var(--density));padding:0 0 calc(17px*var(--density));color:#0f172a;background:none;clip-path:none}
.header-classic .cv-header::before{right:auto;top:auto;left:0;bottom:0;width:34mm;height:5px;border-radius:3px;background:var(--accent)}
.header-classic .name{color:var(--accent)}
.header-classic .headline{color:#0f172a}
.header-classic .contacts{color:#475569}
.header-classic .contacts .ic{color:var(--accent)}
.header-classic .photo{border-color:var(--accent);box-shadow:6px 6px 0 var(--accent-mid)}

.sec{margin-bottom:calc(14px*var(--density))}
h2{counter-increment:sec;display:flex;align-items:baseline;gap:11px;margin:0 0 calc(9px*var(--density));font-size:10.8pt;line-height:1.2;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#0f172a}
h2::before{content:counter(sec,decimal-leading-zero);font-size:21pt;font-weight:700;font-variant-numeric:lining-nums;letter-spacing:-.04em;line-height:1;color:var(--accent)}
h2::after{content:"";flex:1;align-self:center;height:2px;border-radius:2px;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 38%,#fff),#fff)}
.item-date{display:inline-block;margin-bottom:3px;padding:1px 9px;border-radius:999px;background:var(--accent);color:#fff;font-size:7.8pt;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.item-title{font-size:10.7pt}
.item-sub{color:var(--ink);font-weight:600}
.sec-projects .item{margin:0 4px calc(12px*var(--density)) 0;padding:10px 14px 9px;border:1.5px solid var(--accent);border-radius:14px;box-shadow:3px 3px 0 var(--accent-mid)}
.sec-projects .item-title{font-size:11.3pt}
.skill-title{margin-top:4px;font-size:8.4pt;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--ink)}
.chip{padding:2px 11px;border:0;border-radius:999px;background:var(--accent);color:#fff;font-weight:600}
.skill-group{break-inside:avoid}
.skill-title{break-after:avoid}`,
};

// ---------- Marketing / Kinh doanh ----------
const marketingSales: TemplateSeedInput = {
  slug: "marketing-kinh-doanh",
  name: "Marketing · Kinh doanh",
  description: "2 cột · đầu trang màu tràn mép · cột bên nhạt cao suốt trang · nhãn mục và ngày nổi bật",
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
    fonts: SANS_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["band", "classic"],
  },
  html: `<div class="page">
<header class="cv-header"><div class="who"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_INLINE}</div>
<div class="portrait">{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{else}}<div class="mono">{{initials profile.fullName}}</div>{{/if}}</div></header>
<div class="cols"><main class="main">${sectionsLoop(sectionBody(), { list: "mainSections" })}</main>
<aside class="side">${sectionsLoop(sectionBody({ skills: "chips", dates: "top" }), { list: "sideSections" })}</aside></div>
</div>`,
  css: `${PAGE_CSS}
${sidebarBackdrop("right", 66, "color-mix(in srgb,var(--accent) 7%,#f8fafc)")}
body{font-size:9.8pt;line-height:1.5;color:#1e293b;--ink:color-mix(in srgb,var(--accent) 80%,#000)}
.page{padding:0}
.cv-header{display:grid;grid-template-columns:minmax(0,1fr) 66mm;align-items:center;margin-top:-12mm;padding:12mm 0 7mm;color:#fff;background:linear-gradient(115deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#000))}
.who{min-width:0;padding:2mm 8mm 0 14mm}
.name{margin:0;overflow-wrap:anywhere;font-size:27pt;line-height:1.05;font-weight:700;letter-spacing:-.025em;color:#fff}
.headline{margin-top:6px;font-size:12pt;font-weight:600;color:rgba(255,255,255,.95)}
.contacts{margin-top:11px;gap:4px 14px;font-size:8.8pt;color:#fff}
.portrait{display:flex;justify-content:center;padding:2mm 7mm 0}
.photo{width:36mm;height:36mm;border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:0 0 0 4px rgba(255,255,255,.25)}
.mono{display:flex;align-items:center;justify-content:center;width:30mm;height:30mm;border-radius:50%;border:2px solid rgba(255,255,255,.75);background:rgba(255,255,255,.14);font-family:var(--font-heading);font-size:25pt;font-weight:700;color:#fff}
.header-classic .cv-header{margin-top:0;padding:0 0 6mm;color:inherit;background:none;border-bottom:4px solid var(--accent)}
.header-classic .name{color:#0f172a}
.header-classic .headline{color:var(--ink)}
.header-classic .contacts{color:#334155}
.header-classic .contacts .ic{color:var(--accent)}
.header-classic .photo{border-color:var(--accent);box-shadow:none}
.header-classic .mono{border:0;background:var(--accent)}

.cols{display:grid;grid-template-columns:minmax(0,1fr) 66mm}
.main{min-width:0;padding:6mm 8mm 0 14mm}
.side{min-width:0;padding:6mm 8mm 0 7mm}
.sec{margin-bottom:calc(15px*var(--density))}
.main h2{display:inline-block;margin:0 0 calc(9px*var(--density));padding:3px 17px 3px 10px;font-size:8.8pt;line-height:1.3;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:var(--accent);clip-path:polygon(0 0,100% 0,calc(100% - 9px) 100%,0 100%)}
.sec-summary .summary{padding:9px 14px;border-left:4px solid var(--accent);border-radius:0 10px 10px 0;background:var(--accent-soft);font-size:10.4pt;font-weight:500;line-height:1.55;color:#0f172a}
.main .item{margin-bottom:calc(11px*var(--density))}
.main .item-title{font-size:10.4pt}
.main .item-sub{color:var(--ink);font-weight:700}
.main .item-date{padding:1px 9px;border-radius:999px;background:var(--accent);color:#fff;font-size:7.8pt;font-weight:700;letter-spacing:.02em}
.main ul{padding-left:0;list-style:none}
.main li{position:relative;padding-left:14px}
.main li::before{content:"";position:absolute;left:1px;top:.5em;width:0;height:0;border-top:3.5px solid transparent;border-bottom:3.5px solid transparent;border-left:5px solid var(--accent)}
.side h2{margin:0 0 calc(8px*var(--density));padding-bottom:4px;border-bottom:2px solid var(--accent);font-size:8.8pt;line-height:1.3;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:var(--ink)}
.side .item{margin-bottom:calc(9px*var(--density))}
.side .item-date{display:block;margin-bottom:1px;font-size:7.8pt;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink)}
.side .item-title{font-size:9.8pt}
.side .item-sub{color:#475569}
.side .skill-title{margin-bottom:1px;font-size:8.6pt;font-weight:700;color:#0f172a}
.side .skill-group{break-inside:avoid}
.side .chip{background:#fff;border-color:var(--accent-mid);font-weight:500}
.side ul.plain li{margin:0;padding:4px 0;border-bottom:1px solid color-mix(in srgb,var(--accent) 14%,#fff)}
.side ul.plain li:last-child{border-bottom:0}`,
};

// ---------- Dòng thời gian ----------
const timeline: TemplateSeedInput = {
  slug: "dong-thoi-gian",
  name: "Dòng thời gian",
  description: "Đường thời gian dọc có mốc · cột ngày tháng bên trái · thấy rõ lộ trình sự nghiệp",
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
    fonts: SANS_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal", "airy"],
    headerStyles: ["classic", "band", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_INLINE}</header>
<div class="stack">${sectionsLoop(sectionBody({ dates: "left", skills: "chips" }))}</div>
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.9pt;line-height:1.5;color:#1e293b;--when:32mm;--ink:color-mix(in srgb,var(--accent) 82%,#000)}
.page{padding:0 14mm}
.cv-header{margin-bottom:calc(18px*var(--density));padding:2px 0 2px 15px;border-left:5px solid var(--accent)}
.name{margin:0;overflow-wrap:anywhere;font-size:26pt;line-height:1.08;font-weight:700;letter-spacing:-.025em;color:#0f172a}
.headline{margin-top:5px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:9px;gap:3px 15px;font-size:8.8pt;color:#475569}
.contacts .ic{color:var(--accent)}
.header-band .cv-header{padding:18px 22px;border:0;border-radius:10px;background:linear-gradient(120deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#000))}
.header-band .name,.header-band .headline,.header-band .contacts,.header-band .contacts .ic{color:#fff}
.header-band .headline{color:rgba(255,255,255,.95)}
.header-minimal .cv-header{padding-left:0;border-left:0}
.header-minimal .name{font-size:23pt}
.stack{display:flex;flex-direction:column}

.sec{margin-bottom:calc(14px*var(--density))}
h2{display:inline-block;margin:0 0 calc(10px*var(--density));padding:2px 13px;border-radius:999px;font-size:8.6pt;line-height:1.35;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:var(--accent)}
.sec-summary .summary{font-size:10.2pt}
.row{align-items:start;gap:0 18px}
.row .when{padding-top:.14em;text-align:right;font-size:9pt;font-weight:700;color:var(--ink)}
.item.row .when{white-space:nowrap}
.item-title{font-size:10.5pt}
.item-sub{color:#475569}
.sec-experience .item.row,.sec-education .item.row,.sec-projects .item.row,.sec-activities .item.row{margin-bottom:0}
.sec-experience .what,.sec-education .what,.sec-projects .what,.sec-activities .what{position:relative;padding:0 0 calc(14px*var(--density)) 20px;border-left:2px solid var(--accent-mid)}
.sec-experience .what::before,.sec-education .what::before,.sec-projects .what::before,.sec-activities .what::before{content:"";position:absolute;left:-8px;top:3px;width:14px;height:14px;border-radius:50%;border:3.5px solid var(--accent);background:#fff}
.sec-experience .item:first-child .what::before,.sec-education .item:first-child .what::before,.sec-projects .item:first-child .what::before,.sec-activities .item:first-child .what::before{background:var(--accent)}
.sec-experience .item:last-child .what,.sec-education .item:last-child .what,.sec-projects .item:last-child .what,.sec-activities .item:last-child .what{padding-bottom:0;border-left-color:transparent}
.kv .row{margin-bottom:calc(3px*var(--density));break-inside:avoid}
.kv .when{color:#0f172a}
.sec-certificates .kv .when{color:var(--ink)}
.skill-title{margin-top:3px;font-size:8.4pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#475569}
.chip{padding:2px 11px;border-radius:999px}
.skill-group{break-inside:avoid}
.skill-title{break-after:avoid}`,
};

// ---------- Tối giản ----------
const minimal: TemplateSeedInput = {
  slug: "toi-gian",
  name: "Tối giản",
  description: "Tiêu đề mục ở lề trái · nhiều khoảng trắng · gần như một màu",
  order: 27,
  previewAccent: "#27272a",
  manifest: {
    ...IND,
    columns: 1,
    sections: standardSections(
      ["summary", "experience", "education", "skills", "projects", "certificates", "languages", "activities"],
      { experience: { maxItems: 4, maxBullets: 4 }, projects: { maxItems: 2 } },
    ),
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
    fonts: SANS_FONTS,
    defaultFont: "inter",
    densities: ["normal", "airy", "compact"],
    headerStyles: ["minimal", "classic"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_PLAIN}</header>
${sectionsLoop(sectionBody({ skills: "table" }))}
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.7pt;line-height:1.6;color:#27272a}
.page{padding:0 15mm}
.cv-header{display:grid;grid-template-columns:38mm minmax(0,1fr);grid-template-areas:"n n" ". h" ". c";column-gap:14px;margin-bottom:calc(28px*var(--density))}
.name{grid-area:n;margin:0;overflow-wrap:anywhere;font-size:29pt;line-height:1.1;font-weight:600;letter-spacing:-.03em;color:#111}
.headline{grid-area:h;margin-top:6px;font-size:10.5pt;font-weight:400;color:#475569}
.contacts{grid-area:c;display:flex;flex-wrap:wrap;gap:1px 18px;margin-top:10px;font-size:8.8pt;color:#64748b}
.contacts span{overflow-wrap:anywhere}
.header-classic .cv-header{padding-bottom:calc(20px*var(--density));margin-bottom:0}
.sec{display:grid;grid-template-columns:38mm minmax(0,1fr);column-gap:14px;margin-bottom:calc(17px*var(--density))}
.header-classic .sec{margin-bottom:0;padding:calc(13px*var(--density)) 0;border-top:1px solid #e4e7ec}
h2{margin:0;padding-top:2px;font-size:8pt;line-height:1.5;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--accent)}
.item{margin-bottom:calc(11px*var(--density))}
.sec-body>.item:last-child,.sec-body>.skill-group:last-child{margin-bottom:0}
.item-title{font-weight:600;color:#111}
.item-sub{color:#52525b}
.item-date,.item-loc{font-size:.86em;font-weight:400;color:#64748b}
.sec-summary .summary{color:#27272a}
ul{padding-left:0;list-style:none}
li{position:relative;padding-left:14px;color:#27272a}
li::before{content:"\\2013";position:absolute;left:0;color:var(--accent)}
.kv{--when:26mm}
.kv .row{margin-bottom:calc(3px*var(--density));break-inside:avoid}
.row .when{color:#475569;font-weight:600}`,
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
