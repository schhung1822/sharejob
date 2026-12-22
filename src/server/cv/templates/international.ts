/**
 * Mẫu theo CẤU TRÚC chuẩn công khai của các nước/khu vực.
 * Không phải mẫu chính thức của tổ chức nào; không dùng logo hay nhận diện thương hiệu của họ.
 * Không có trường dữ liệu nhạy cảm (quốc tịch, giới tính, hôn nhân, ngày sinh...).
 */
import {
  CONTACT_INLINE,
  CONTACT_LIST,
  CONTACT_PLAIN,
  FORMAL_PALETTE,
  PAGE_CSS,
  SAFE_PALETTE,
  SANS_FONTS,
  sectionBody,
  sectionsLoop,
  standardSections,
  type TemplateSeedInput,
} from "./shared";

const INTL = { category: "international" as const, language: "en" as const };

// ---------- Europass (EU) ----------
const europass: TemplateSeedInput = {
  slug: "europass",
  name: "Châu Âu · Europass",
  description: "Dải tiêu đề màu · cột thời gian bên trái · hợp hồ sơ du học, việc làm tại EU",
  order: 10,
  previewAccent: "#1d4ed8",
  manifest: {
    ...INTL,
    region: "EU",
    columns: 1,
    sections: standardSections(
      ["summary", "experience", "education", "languages", "skills", "certificates", "projects", "activities"],
      {
        experience: { maxItems: 4, maxBullets: 4 },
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
${CONTACT_LIST}</div></div>
</header>
${sectionsLoop(sectionBody({ dates: "left", skills: "table" }), { titleWrap: true })}
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.8pt;line-height:1.5;color:#1e293b;--when:36mm}
.doc-title{margin:-12mm -14mm calc(20px*var(--density));padding:4mm 14mm;background:var(--accent);color:#fff;font-size:8.4pt;font-weight:600;line-height:1.4;letter-spacing:.32em;text-transform:uppercase;box-shadow:inset 0 -3px 0 rgba(0,0,0,.16)}
.top{display:flex;gap:20px;align-items:center}
.photo{width:29mm;height:36mm;object-fit:cover;border-radius:4px;flex-shrink:0;border:1px solid #cbd5e1}
.who{min-width:0}
.name{margin:0;font-size:26pt;line-height:1.1;font-weight:700;letter-spacing:-.02em;color:var(--accent);overflow-wrap:anywhere}
.headline{margin-top:5px;font-size:11.5pt;font-weight:500;color:#334155}
.contact-list{display:grid;grid-template-columns:repeat(2,auto);justify-content:start;gap:2px 26px;margin-top:11px;font-size:9.2pt;color:#334155}
.contact-list li{margin:0}
.contact-list .ic{color:var(--accent)}
.cv-header{margin-bottom:calc(18px*var(--density))}
.sec{margin-bottom:calc(15px*var(--density))}
h2{display:flex;margin:0 0 calc(11px*var(--density));border-bottom:1.5px solid var(--accent);font-size:8.8pt;font-weight:700;line-height:1.3;letter-spacing:.14em;text-transform:uppercase}
h2 span{display:inline-block;padding:3px 13px 3px 10px;border-radius:3px 3px 0 0;background:var(--accent);color:#fff}
.item-title{font-size:10.3pt;line-height:1.5}
.item-sub{color:#475569;font-weight:500}
.item.row{gap:0 13px;margin:0;align-items:stretch}
.item.row .when{position:relative;padding:0 15px calc(12px*var(--density)) 0;border-right:1.5px solid var(--accent-mid);text-align:right;color:var(--accent);font-size:8.8pt;font-weight:600;line-height:15.4pt}
.item.row .when::after{content:"";position:absolute;right:-5.5px;top:6px;width:9px;height:9px;border-radius:50%;background:#fff;border:2px solid var(--accent)}
.item.row .what{padding-bottom:calc(12px*var(--density))}
.item.row:last-child .when,.item.row:last-child .what{padding-bottom:0}
.item.row:last-child .when{border-right-color:transparent}
.kv .row{gap:0 13px;margin:0;align-items:stretch}
.kv .row .when{padding:0 15px calc(5px*var(--density)) 0;border-right:1.5px solid var(--accent-soft);text-align:right;color:#0f172a;font-size:9.2pt;font-weight:600}
.kv .row .what{padding-bottom:calc(5px*var(--density))}
.kv .row:last-child .when,.kv .row:last-child .what{padding-bottom:0}
.sec-summary .summary{margin-left:calc(var(--when) + 13px);font-size:10.2pt}
.header-minimal .doc-title{margin:0 0 calc(12px*var(--density));padding:0;background:none;color:var(--accent);box-shadow:none}
.header-minimal .doc-title::before{content:"";display:inline-block;width:24px;height:3px;margin:0 11px 3px 0;border-radius:2px;background:var(--accent);vertical-align:middle}
.header-minimal h2{border-bottom-width:1px;border-bottom-color:var(--accent-mid)}
.header-minimal h2 span{padding-left:0;background:none;color:var(--accent)}`,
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
    leadSections: ["summary", "education"],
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
    fonts: ["merriweather", "playfair"],
    defaultFont: "merriweather",
    densities: ["compact", "normal"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_PLAIN}</header>
${sectionsLoop(harvardBody)}
</div>`,
  css: `${PAGE_CSS}
body{font-family:var(--font-heading);font-size:9.5pt;line-height:1.5;color:#18181b}
.cv-header{margin-bottom:calc(14px*var(--density));text-align:center}
.name{margin:0;font-size:19pt;line-height:1.2;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#000;overflow-wrap:anywhere}
.headline{margin-top:4px;font-size:10pt;font-style:italic;color:#27272a}
.contacts{margin-top:6px;font-size:9pt;color:#27272a}
.contacts span+span::before{content:"•";margin:0 8px;color:var(--accent)}
.header-minimal .cv-header{text-align:left}
.header-minimal .name{font-size:17pt;letter-spacing:.03em}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(7px*var(--density));padding-bottom:2px;border-bottom:1px solid var(--accent);font-size:9.6pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
.item{margin-bottom:calc(8px*var(--density))}
.item-head+.item-head{margin-top:1px}
.item-title{font-size:10.1pt;color:#000}
.item-sub{font-style:italic;color:#18181b}
.item-date,.item-loc{color:#18181b;font-size:.92em;font-weight:400}
.item-note{color:#3f3f46}
ul{padding-left:17px}
li{color:#18181b}
.skill-title{color:#000}
.sec-summary .summary{color:#27272a}`,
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
${CONTACT_PLAIN}</header>
${sectionsLoop(sectionBody())}
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.8pt;line-height:1.48;color:#18181b}
.cv-header{margin-bottom:calc(14px*var(--density))}
.name{margin:0;font-size:22pt;line-height:1.1;font-weight:700;letter-spacing:-.015em;color:#000;overflow-wrap:anywhere}
.headline{margin-top:4px;font-size:11pt;font-weight:500;color:#3f3f46}
.contacts{margin-top:7px;font-size:9.2pt;color:#3f3f46}
.contacts span+span::before{content:"|";margin:0 9px;color:#a1a1aa}
.header-classic .cv-header{padding-bottom:calc(10px*var(--density));border-bottom:2px solid var(--accent)}
.sec{margin-bottom:calc(11px*var(--density))}
h2{margin:0 0 calc(6px*var(--density));padding-bottom:3px;border-bottom:1px solid #d4d4d8;font-size:9.6pt;font-weight:700;letter-spacing:.11em;text-transform:uppercase;color:var(--accent)}
.item{margin-bottom:calc(8px*var(--density))}
.item-title{font-size:10pt;color:#000}
.item-sub{color:#3f3f46}
.item-date{color:#3f3f46;font-weight:500}
.item-loc{color:#3f3f46}
li{color:#27272a}
.skill-title{color:#000}
ul.plain li{margin:calc(2px*var(--density)) 0}`,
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
        experience: { maxItems: 5, maxBullets: 4 },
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
    fonts: SANS_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal", "airy"],
    headerStyles: ["classic", "band", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><div class="who"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}</div>
${CONTACT_LIST}</header>
${sectionsLoop(sectionBody({ skills: "table" }))}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.55;color:#1e293b;--when:31mm}
.cv-header{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:9mm;align-items:center;padding-bottom:calc(15px*var(--density));margin-bottom:calc(18px*var(--density));border-bottom:2px solid var(--accent)}
.name{margin:0;font-size:27pt;line-height:1.08;font-weight:700;letter-spacing:-.02em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:6px;font-size:12pt;font-weight:600;color:var(--accent)}
.contact-list{max-width:64mm;padding-left:16px;border-left:1px solid var(--accent-mid);font-size:9pt;color:#334155}
.contact-list li{margin:calc(3px*var(--density)) 0}
.contact-list .ic{color:var(--accent)}
.header-band .cv-header{padding:20px 24px;border:0;border-radius:12px;background:linear-gradient(120deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#000));color:#fff}
.header-band .name,.header-band .headline{color:#fff}
.header-band .headline{font-size:11pt}
.header-band .contact-list{border-left-color:rgba(255,255,255,.4);color:#fff}
.header-band .contact-list .ic{color:#fff}
.header-minimal .cv-header{grid-template-columns:minmax(0,1fr);gap:9px;border-bottom:1px solid #cbd5e1}
.header-minimal .contact-list{display:flex;flex-wrap:wrap;gap:2px 18px;max-width:none;padding-left:0;border-left:0}
.sec{margin-bottom:calc(14px*var(--density))}
h2{display:flex;align-items:center;gap:9px;margin:0 0 calc(10px*var(--density));font-size:12pt;font-weight:700;line-height:1.3;color:#0f172a}
h2::before{content:"";flex:none;width:4px;height:1.1em;border-radius:2px;background:var(--accent)}
h2::after{content:"";flex:1;height:1px;background:#e2e8f0}
.sec-summary .summary{padding:12px 16px 12px 18px;border-left:3px solid var(--accent);border-radius:0 8px 8px 0;background:color-mix(in srgb,var(--accent) 6%,#fff);font-size:10.4pt;line-height:1.62;color:#1e293b}
.item{margin-bottom:calc(12px*var(--density))}
.item-head{align-items:flex-start}
.item-title{font-size:10.5pt}
.item-sub{color:var(--accent);font-weight:600}
.item-date{margin-top:1px;padding:1px 10px;border-radius:99px;background:color-mix(in srgb,var(--accent) 8%,#fff);color:#334155;font-size:8.4pt}
.kv .row{margin:0;padding:calc(5px*var(--density)) 0;border-bottom:1px solid #eef2f6}
.kv .row:first-child{padding-top:0}
.kv .row:last-child{padding-bottom:0;border-bottom:0}
.kv .row .when{color:#0f172a;font-size:9.4pt;font-weight:700}
ul.plain li::before{content:"";display:inline-block;width:5px;height:5px;margin:0 9px 2px 0;border-radius:50%;background:var(--accent);vertical-align:middle}`,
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
    leadSections: ["summary", "skills"],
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
${CONTACT_INLINE}</header>
${sectionsLoop(sectionBody({ skills: "columns" }))}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.55;color:#1e293b}
.cv-header{position:relative;overflow:hidden;margin-bottom:calc(20px*var(--density));padding:20px 26px 16px 30px;border:1px solid var(--accent-soft);border-radius:12px;background:color-mix(in srgb,var(--accent) 8%,#fff)}
.cv-header::before{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--accent)}
.name{margin:0;font-size:25pt;line-height:1.1;font-weight:700;letter-spacing:-.02em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:5px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:12px;padding-top:10px;border-top:1px solid var(--accent-mid);font-size:9.2pt;color:#334155}
.contacts .ic{color:var(--accent)}
.header-classic .cv-header{overflow:visible;padding:0 0 calc(13px*var(--density));border:0;border-bottom:2px solid var(--accent);border-radius:0;background:none}
.header-classic .cv-header::before{display:none}
.header-classic .contacts{margin-top:9px;padding-top:0;border-top:0}
.sec{margin-bottom:calc(15px*var(--density))}
h2{display:flex;align-items:center;gap:10px;margin:0 0 calc(10px*var(--density));font-size:10pt;font-weight:700;line-height:1.3;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
h2::before{content:"";flex:none;width:8px;height:8px;border-radius:2px;background:var(--accent);transform:rotate(45deg)}
h2::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--accent-mid),transparent)}
.sec-summary .summary{font-size:10.4pt;color:#334155}
.sec-skills .sec-body{padding:11px 16px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc}
.cols-list{columns:3;column-gap:20px;column-rule:1px solid var(--accent-soft);margin:0;font-size:9.6pt}
.cols-list li{margin:0 0 calc(4px*var(--density));color:#1e293b}
.item-title{font-size:10.5pt}
.item-sub{color:var(--accent);font-weight:600}
.item-date{color:#475569}`,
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
    leadSections: ["summary", "skills"],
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
    fonts: SANS_FONTS,
    defaultFont: "inter",
    densities: ["compact", "normal"],
    headerStyles: ["classic", "minimal"],
  },
  html: `<div class="page">
<header class="cv-header"><h1 class="name">{{profile.fullName}}</h1>
{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}
${CONTACT_INLINE}</header>
${sectionsLoop(sectionBody())}
</div>`,
  css: `${PAGE_CSS}
body{font-size:10pt;line-height:1.55;color:#1e293b}
.cv-header{margin-bottom:calc(18px*var(--density));text-align:center}
.name{margin:0;font-size:26pt;line-height:1.1;font-weight:700;letter-spacing:-.015em;color:#0f172a;overflow-wrap:anywhere}
.name::after{content:"";display:block;width:56px;height:4px;margin:10px auto 0;border-radius:2px;background:var(--accent)}
.headline{margin-top:9px;font-size:11.5pt;font-weight:600;color:#334155}
.contacts{justify-content:center;margin-top:8px;font-size:9.2pt;color:#475569}
.contacts .ic{color:var(--accent)}
.header-minimal .cv-header{text-align:left}
.header-minimal .name::after{display:none}
.header-minimal .contacts{justify-content:flex-start}
.sec{margin-bottom:calc(15px*var(--density))}
h2{position:relative;display:flex;align-items:baseline;margin:0 0 calc(10px*var(--density));padding-bottom:5px;border-bottom:1.5px solid var(--accent-mid);font-size:11.5pt;font-weight:700;line-height:1.3;color:var(--accent)}
h2::after{content:"";position:absolute;left:0;bottom:-1.5px;width:40px;height:3px;border-radius:2px;background:var(--accent)}
.sec-summary,.sec-skills{padding:13px 18px;border:1px solid var(--accent-mid);border-radius:10px;background:color-mix(in srgb,var(--accent) 6%,#fff)}
.sec-summary:has(+ .sec-skills){margin-bottom:0;padding-bottom:9px;border-bottom:0;border-radius:10px 10px 0 0}
.sec-summary+.sec-skills{padding-top:11px;border-top:1px dashed var(--accent-mid);border-radius:0 0 10px 10px}
.sec-summary h2,.sec-skills h2{margin-bottom:calc(7px*var(--density));padding-bottom:0;border-bottom:0;font-size:9.6pt;letter-spacing:.14em;text-transform:uppercase}
.sec-summary h2::after,.sec-skills h2::after{display:none}
.sec-summary .summary{font-size:10.3pt;color:#1e293b}
.skill-title{color:#0f172a}
.item-title{font-size:10.5pt}
.item-sub{color:#334155;font-weight:600}
.item-date{color:var(--accent)}`,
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
        experience: { maxItems: 5, maxBullets: 3 },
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
${CONTACT_LIST}</div>
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}</header>
${sectionsLoop(sectionBody({ dates: "left", skills: "table" }))}
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.8pt;line-height:1.5;color:#1e293b;--when:36mm}
.cv-header{position:relative;display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-bottom:calc(18px*var(--density));padding-bottom:calc(16px*var(--density));border-bottom:1px solid #cbd5e1}
.cv-header::after{content:"";position:absolute;left:0;bottom:-1px;width:var(--when);height:3px;background:var(--accent)}
.who{min-width:0}
.name{margin:0;font-size:25pt;line-height:1.1;font-weight:600;letter-spacing:-.015em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:5px;font-size:11.5pt;font-weight:500;color:#475569}
.contact-list{display:grid;grid-template-columns:repeat(2,auto);justify-content:start;gap:2px 24px;margin-top:12px;font-size:9.2pt;color:#334155}
.contact-list li{margin:0}
.contact-list .ic{color:var(--accent)}
.photo{width:31mm;height:40mm;flex-shrink:0;object-fit:cover;border:1px solid #cbd5e1;border-radius:2px;box-shadow:0 0 0 3px #fff,0 0 0 4px #e2e8f0}
.sec{margin-bottom:calc(15px*var(--density))}
h2{position:relative;margin:0 0 calc(10px*var(--density));padding-bottom:5px;border-bottom:1px solid #cbd5e1;font-size:9.6pt;font-weight:700;line-height:1.3;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
h2::after{content:"";position:absolute;left:0;bottom:-1px;width:var(--when);height:2px;background:var(--accent)}
.item.row{gap:0 10px;margin-bottom:calc(11px*var(--density))}
.row .when{color:#0f172a;font-size:9.2pt;font-weight:600}
.item-title{font-size:10.3pt}
.item-sub{color:#475569;font-weight:500}
.kv .row{margin-bottom:calc(5px*var(--density))}
.sec-summary .summary{padding-left:calc(var(--when) + 10px);color:#334155}
.header-minimal .cv-header::after{display:none}
.header-minimal .name{font-weight:500}
.header-minimal h2::after{height:1px;background:var(--accent-mid)}`,
};

// ---------- Nhật Bản - Shokumu keirekisho ----------
const jpBody = `{{#if (eq key "summary")}}<div class="box"><p class="summary">{{@root.summary}}</p></div>{{/if}}
{{#if (or (eq key "experience") (eq key "projects") (eq key "activities"))}}{{#each items}}<div class="job"><div class="j-head{{#unless period}} solo{{/unless}}">{{#if period}}<div class="j-when">{{period}}</div>{{/if}}<div class="j-org">{{#if company}}{{company}}{{else}}{{name}}{{/if}}{{#if location}} · {{location}}{{/if}}</div></div>
<div class="j-body"><div class="j-title">{{#if company}}{{title}}{{else}}{{role}}{{/if}}</div>{{#if bullets.length}}<ul>{{#each bullets}}<li>{{this}}</li>{{/each}}</ul>{{/if}}{{#if link}}<div class="item-link">{{link}}</div>{{/if}}</div></div>{{/each}}{{/if}}
{{#if (eq key "education")}}<div class="grid">{{#each items}}<div class="g-row"><div class="g-k">{{period}}</div><div class="g-v">{{school}}{{#if (or degree major)}} · {{degree}}{{#if (and degree major)}} · {{/if}}{{major}}{{/if}}{{#if honors}} · {{honors}}{{/if}}</div></div>{{/each}}</div>{{/if}}
{{#if (eq key "skills")}}<div class="grid">{{#each items}}<div class="g-row"><div class="g-k">{{title}}</div><div class="g-v">{{join items ", "}}</div></div>{{/each}}</div>{{/if}}
{{#if (eq key "languages")}}<div class="grid">{{#each items}}<div class="g-row"><div class="g-k">{{name}}</div><div class="g-v">{{level}}</div></div>{{/each}}</div>{{/if}}
{{#if (eq key "certificates")}}<div class="grid">{{#each items}}<div class="g-row"><div class="g-k">{{year}}</div><div class="g-v">{{name}}{{#if issuer}} · {{issuer}}{{/if}}</div></div>{{/each}}</div>{{/if}}`;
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
        experience: { maxItems: 5, maxBullets: 4 },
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
<div class="who"><div class="id"><h1 class="name">{{profile.fullName}}</h1>{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}</div>
${CONTACT_PLAIN}</div></header>
${sectionsLoop(jpBody)}
</div>`,
  css: `${PAGE_CSS}
body{font-size:9.6pt;line-height:1.5;color:#1e293b}
.cv-header{margin-bottom:calc(18px*var(--density))}
.doc-title{padding:0 0 calc(10px*var(--density)) .5em;border-bottom:4px double var(--accent);text-align:center;font-size:20pt;font-weight:700;line-height:1.3;letter-spacing:.5em;color:#0f172a}
.who{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:calc(12px*var(--density))}
.id{min-width:0}
.name{margin:0;font-size:16pt;line-height:1.15;font-weight:700;letter-spacing:-.01em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:3px;font-size:10pt;color:#475569}
.contacts{flex:none;max-width:70mm;text-align:right;font-size:9pt;color:#475569}
.contacts span{display:block}
.header-minimal .doc-title{padding:0 0 calc(6px*var(--density));border-bottom:1px solid var(--accent);text-align:left;font-size:13pt;letter-spacing:.3em}
.sec{margin-bottom:calc(15px*var(--density))}
h2{display:flex;align-items:center;gap:9px;margin:0 0 calc(8px*var(--density));padding-bottom:4px;border-bottom:1px solid #94a3b8;font-size:11pt;font-weight:700;line-height:1.3;color:#0f172a}
h2::before{content:"";flex:none;width:5px;height:1.1em;background:var(--accent)}
.box{padding:10px 14px;border:1px solid #94a3b8;border-radius:3px}
.job{margin-bottom:calc(9px*var(--density));border:1px solid #94a3b8;border-radius:3px;overflow:hidden;break-inside:avoid}
.j-head{display:grid;grid-template-columns:38mm minmax(0,1fr)}
.j-head.solo{grid-template-columns:minmax(0,1fr)}
.j-when{padding:5px 10px;background:var(--accent);color:#fff;font-size:9pt;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.4;overflow-wrap:anywhere}
.j-org{padding:5px 12px;background:color-mix(in srgb,var(--accent) 8%,#fff);font-weight:700;color:#0f172a;line-height:1.4;overflow-wrap:anywhere}
.j-body{padding:8px 12px 9px;border-top:1px solid #94a3b8}
.j-title{font-weight:700;color:var(--accent)}
.grid{border:1px solid #94a3b8;border-radius:3px;overflow:hidden;break-inside:avoid}
.g-row{display:grid;grid-template-columns:38mm minmax(0,1fr);break-inside:avoid}
.g-row+.g-row{border-top:1px solid #cbd5e1}
.g-k{padding:5px 10px;border-right:1px solid #94a3b8;background:#f8fafc;font-weight:600;color:#334155;font-variant-numeric:tabular-nums}
.g-v{padding:5px 12px;overflow-wrap:anywhere}`,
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
