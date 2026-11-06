/**
 * 50 mẫu theo CẤP BẬC: Intern · Junior · Senior · Leader · Manager · Chuyên gia.
 *
 * Mỗi mẫu = một BỐ CỤC (10 kiểu, khác nhau về cấu trúc HTML/CSS) × một CẤP BẬC (thứ tự mục, giới hạn
 * số mục/dòng, độ dài tóm tắt, bảng màu khác nhau theo đúng điều nhà tuyển dụng cần thấy ở cấp đó).
 * VD Intern đưa Học vấn + Dự án lên đầu; Manager có tóm tắt điều hành dài hơn và 6 vị trí kinh nghiệm.
 *
 * Dữ liệu luôn được escape (không dùng {{{ }}}); thứ tự đọc HTML tuyến tính để ATS đọc đúng.
 */
import type { TemplateLevel } from "../types";
import { ALL_FONTS, PAGE_CSS, sectionBody, sectionsLoop, standardSections, type TemplateSeedInput } from "./shared";

type SectionKey =
  "summary" | "experience" | "projects" | "education" | "skills" | "certificates" | "languages" | "activities";

const contactsInline = (sep: string) =>
  `<div class="contacts">{{join contacts "${sep}"}}{{#if links.length}}${sep}{{join links "${sep}"}}{{/if}}</div>`;
const headline = `{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}`;
const name = `<h1 class="name">{{profile.fullName}}</h1>`;

// ============================================================ Bố cục

type Layout = {
  key: string;
  name: string;
  desc: string;
  columns: 1 | 2;
  photo: boolean;
  ats: boolean;
  font: TemplateSeedInput["designTokens"]["defaultFont"];
  headerStyles: TemplateSeedInput["designTokens"]["headerStyles"];
  html: string;
  css: string;
};

const LAYOUTS: Record<string, Layout> = {
  // A. Tinh gọn - 1 cột, tiêu đề mục gạch chân màu nhấn
  line: {
    key: "tinh-gon",
    name: "Tinh gọn",
    desc: "1 cột · tiêu đề gạch chân · thân thiện ATS",
    columns: 1,
    photo: false,
    ats: true,
    font: "inter",
    headerStyles: ["classic", "minimal", "band"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${contactsInline(" · ")}</header>
${sectionsLoop(sectionBody({ skills: "inline" }))}</div>`,
    css: `body{font-size:10.5pt;line-height:1.5}
.cv-header{margin-bottom:calc(14px*var(--density))}
.name{margin:0;font-size:23pt;line-height:1.15;color:#111827;letter-spacing:-.01em}
.headline{margin-top:3px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:6px;color:#4b5563;font-size:9.5pt}
.header-band .cv-header{background:var(--accent);border-radius:6px;padding:14px 18px}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(7px*var(--density));font-size:10pt;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);border-bottom:1.5px solid var(--accent);padding-bottom:3px}
.header-minimal h2{border-bottom:1px solid #d1d5db}`,
  },

  // B. Trang trọng - đầu trang căn giữa, tiêu đề mục có đường kẻ hai bên
  formal: {
    key: "trang-trong",
    name: "Trang trọng",
    desc: "1 cột · căn giữa · tiêu đề serif, kẻ hai bên",
    columns: 1,
    photo: false,
    ats: true,
    font: "merriweather",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${contactsInline(" | ")}</header>
${sectionsLoop(sectionBody({ skills: "inline" }), { titleWrap: true })}</div>`,
    css: `body{font-size:10.5pt;line-height:1.55}
.cv-header{text-align:center;margin-bottom:calc(14px*var(--density));padding-bottom:calc(10px*var(--density));border-bottom:2px solid var(--accent)}
.name{margin:0;font-size:22pt;color:#111;letter-spacing:.03em}
.headline{margin-top:4px;font-style:italic;color:var(--accent);font-size:11.5pt}
.contacts{margin-top:6px;color:#444;font-size:9.5pt}
.header-minimal .cv-header{border-bottom:.5px solid #9ca3af}
.sec{margin-bottom:calc(12px*var(--density))}
h2{display:flex;align-items:center;gap:10px;margin:0 0 calc(8px*var(--density));font-size:10.5pt;text-transform:uppercase;letter-spacing:.14em;color:var(--accent)}
h2::before,h2::after{content:"";flex:1;height:1px;background:var(--accent-mid)}
.item-title{font-family:var(--font-heading)}`,
  },

  // C. Dải màu - dải màu đầu trang, tiêu đề mục có vạch trái
  band: {
    key: "dai-mau",
    name: "Dải màu",
    desc: "1 cột · dải màu đầu trang · vạch nhấn tiêu đề",
    columns: 1,
    photo: true,
    ats: true,
    font: "be-vietnam-pro",
    headerStyles: ["band", "classic"],
    html: `<div class="page"><header class="cv-header">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who">${name}${headline}${contactsInline(" · ")}</div></header>
${sectionsLoop(sectionBody({ skills: "chips" }))}</div>`,
    css: `body{font-size:10.3pt;line-height:1.5}
.cv-header{display:flex;gap:16px;align-items:center;padding:16px 18px;border-radius:8px;background:var(--accent-soft);margin-bottom:calc(16px*var(--density))}
.header-band .cv-header{background:var(--accent)}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.photo{width:76px;height:76px;border-radius:999px;object-fit:cover;flex-shrink:0;border:3px solid #fff}
.name{margin:0;font-size:22pt;line-height:1.15;color:#111827}
.headline{margin-top:3px;font-size:11.5pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:6px;color:#374151;font-size:9.3pt}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11.5pt;color:#111827;border-left:4px solid var(--accent);padding-left:8px;line-height:1.2}`,
  },

  // D. Cột trái - 2 cột, cột trái nền nhạt chứa liên hệ/kỹ năng, có ảnh
  sideLeft: {
    key: "cot-trai",
    name: "Cột trái",
    desc: "2 cột · cột trái nền nhạt · có ảnh",
    columns: 2,
    photo: true,
    ats: false,
    font: "inter",
    headerStyles: ["classic"],
    html: `<div class="page"><div class="cols"><aside class="side">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{else}}<div class="mono">{{initials profile.fullName}}</div>{{/if}}
${name}${headline}
<div class="block"><h2>{{labels.contact}}</h2><ul class="plain">{{#each contacts}}<li>{{this}}</li>{{/each}}{{#each links}}<li class="link">{{this}}</li>{{/each}}</ul></div>
${sectionsLoop(sectionBody({ skills: "inline" }), { list: "sideSections" })}
</aside><main class="main">${sectionsLoop(sectionBody({}), { list: "mainSections" })}</main></div></div>`,
    css: `body{font-size:10pt;line-height:1.5}
.cols{display:grid;grid-template-columns:60mm minmax(0,1fr);gap:20px}
.side{background:var(--accent-soft);border-radius:10px;padding:16px 14px;align-self:start}
.photo{width:92px;height:92px;border-radius:999px;object-fit:cover;display:block;margin:0 auto 10px;border:3px solid #fff}
.mono{width:68px;height:68px;border-radius:999px;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:19pt;margin:0 auto 10px}
.name{margin:0;text-align:center;font-size:16.5pt;line-height:1.2;color:#111827}
.headline{text-align:center;color:var(--accent);font-weight:600;margin-top:4px;font-size:10.3pt}
.block,.side .sec{margin-top:calc(14px*var(--density))}
.side h2{font-size:9.3pt;text-transform:uppercase;letter-spacing:.1em;color:var(--accent);margin:0 0 6px}
.side .item-head{flex-direction:column;gap:0}
.side li.link{word-break:break-all}
.main .sec{margin-bottom:calc(12px*var(--density))}
.main h2{margin:0 0 calc(8px*var(--density));font-size:12pt;color:var(--accent);border-bottom:2px solid var(--accent-soft);padding-bottom:4px}`,
  },

  // E. Cột phải - đầu trang rộng, nội dung chính bên trái, cột phụ bên phải kẻ mảnh
  sideRight: {
    key: "cot-phai",
    name: "Cột phải",
    desc: "2 cột · nội dung chính bên trái · cột phụ kẻ mảnh",
    columns: 2,
    photo: false,
    ats: false,
    font: "roboto",
    headerStyles: ["classic", "band"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${contactsInline(" · ")}</header>
<div class="cols"><main class="main">${sectionsLoop(sectionBody({}), { list: "mainSections" })}</main>
<aside class="side">${sectionsLoop(sectionBody({ skills: "chips" }), { list: "sideSections" })}</aside></div></div>`,
    css: `body{font-size:10pt;line-height:1.5}
.cv-header{margin-bottom:calc(14px*var(--density));padding-bottom:calc(10px*var(--density));border-bottom:1px solid #e5e7eb}
.header-band .cv-header{background:var(--accent);border:0;border-radius:8px;padding:14px 18px}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.name{margin:0;font-size:24pt;line-height:1.1;color:#111827;font-weight:700}
.headline{margin-top:4px;font-size:12pt;color:var(--accent);font-weight:500}
.contacts{margin-top:6px;color:#4b5563;font-size:9.3pt}
.cols{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(0,1fr);gap:22px}
.side{border-left:1px solid #e5e7eb;padding-left:16px}
.side .item-head{flex-direction:column;gap:0}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:10pt;text-transform:uppercase;letter-spacing:.1em;color:var(--accent)}`,
  },

  // F. Dòng thời gian - cột ngày bên trái, đường kẻ dọc
  timeline: {
    key: "dong-thoi-gian",
    name: "Dòng thời gian",
    desc: "1 cột · cột ngày bên trái · đường thời gian",
    columns: 1,
    photo: false,
    ats: true,
    font: "inter",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${contactsInline(" · ")}</header>
${sectionsLoop(sectionBody({ dates: "left", skills: "table" }))}</div>`,
    css: `body{font-size:10.2pt;line-height:1.5;--when:28mm}
.cv-header{margin-bottom:calc(14px*var(--density));padding-left:calc(var(--when) + 10px)}
.name{margin:0;font-size:22pt;line-height:1.15;color:#111827}
.headline{margin-top:3px;font-size:11.5pt;color:var(--accent);font-weight:600}
.contacts{margin-top:5px;color:#4b5563;font-size:9.3pt}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:10.5pt;text-transform:uppercase;letter-spacing:.1em;color:var(--accent);padding-left:calc(var(--when) + 10px)}
.row .what{border-left:2px solid var(--accent-mid);padding-left:12px}
.row .when{text-align:right;font-weight:500}
.sec-summary .summary,.sec-skills .skill-group,.sec-languages ul,.sec-certificates ul{padding-left:calc(var(--when) + 10px)}
.header-minimal .row .what{border-left-color:#e5e7eb}`,
  },

  // G. Lề tiêu đề - tiêu đề mục nằm ở lề trái, nội dung bên phải
  gutter: {
    key: "le-tieu-de",
    name: "Lề tiêu đề",
    desc: "1 cột · tiêu đề mục ở lề trái · nhiều khoảng trắng",
    columns: 1,
    photo: false,
    ats: true,
    font: "be-vietnam-pro",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${contactsInline(" · ")}</header>
${sectionsLoop(sectionBody({ skills: "inline" }))}</div>`,
    css: `body{font-size:10.2pt;line-height:1.5}
.cv-header{margin-bottom:calc(16px*var(--density));padding-bottom:calc(10px*var(--density));border-bottom:3px solid var(--accent)}
.header-minimal .cv-header{border-bottom-width:1px}
.name{margin:0;font-size:23pt;line-height:1.1;color:#111827}
.headline{margin-top:3px;font-size:11.5pt;color:var(--accent);font-weight:600}
.contacts{margin-top:6px;color:#4b5563;font-size:9.3pt}
.sec{display:grid;grid-template-columns:34mm minmax(0,1fr);gap:14px;margin-bottom:calc(12px*var(--density))}
h2{margin:0;font-size:9.5pt;text-transform:uppercase;letter-spacing:.1em;color:var(--accent);line-height:1.4;padding-top:1px}`,
  },

  // H. Thẻ mềm - mỗi mục là một khối nền nhạt, kỹ năng dạng thẻ
  card: {
    key: "the-mem",
    name: "Thẻ mềm",
    desc: "1 cột · mục dạng khối nền nhạt · kỹ năng dạng thẻ",
    columns: 1,
    photo: true,
    ats: true,
    font: "be-vietnam-pro",
    headerStyles: ["classic", "band"],
    html: `<div class="page"><header class="cv-header">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who">${name}${headline}${contactsInline(" · ")}</div></header>
${sectionsLoop(sectionBody({ skills: "chips" }))}</div>`,
    css: `body{font-size:10.2pt;line-height:1.5}
.cv-header{display:flex;gap:16px;align-items:center;margin-bottom:calc(12px*var(--density))}
.header-band .cv-header{background:var(--accent);border-radius:10px;padding:14px 16px}
.header-band .name,.header-band .headline,.header-band .contacts{color:#fff}
.photo{width:72px;height:72px;border-radius:14px;object-fit:cover;flex-shrink:0}
.name{margin:0;font-size:22pt;line-height:1.15;color:#111827}
.headline{margin-top:3px;font-size:11.5pt;color:var(--accent);font-weight:600}
.contacts{margin-top:5px;color:#4b5563;font-size:9.3pt}
.sec{background:#f8f8fa;border:1px solid #ececf1;border-radius:10px;padding:calc(10px*var(--density)) 14px;margin-bottom:calc(10px*var(--density));break-inside:auto}
h2{margin:0 0 calc(6px*var(--density));font-size:10.5pt;color:var(--accent);display:flex;align-items:center;gap:7px}
h2::before{content:"";width:8px;height:8px;border-radius:2px;background:var(--accent)}
.chip{background:#fff;border:1px solid var(--accent-mid)}`,
  },

  // I. Điều hành - tên serif lớn, tóm tắt trong khung, công ty đứng trước
  executive: {
    key: "dieu-hanh",
    name: "Điều hành",
    desc: "1 cột · tên serif lớn · tóm tắt trong khung · công ty đứng trước",
    columns: 1,
    photo: false,
    ats: true,
    font: "merriweather",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${contactsInline("  ·  ")}</header>
${sectionsLoop(sectionBody({ org: "company-first", skills: "columns" }))}</div>`,
    css: `body{font-size:10.5pt;line-height:1.55}
.cv-header{border-top:5px solid var(--accent);padding-top:calc(12px*var(--density));margin-bottom:calc(14px*var(--density))}
.header-minimal .cv-header{border-top-width:1px}
.name{margin:0;font-size:25pt;line-height:1.1;color:#111;font-weight:700;letter-spacing:.01em}
.headline{margin-top:5px;font-size:11.5pt;color:var(--accent);font-variant:small-caps;letter-spacing:.05em}
.contacts{margin-top:7px;color:#444;font-size:9.5pt}
.sec{margin-bottom:calc(13px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11pt;color:#111;font-variant:small-caps;letter-spacing:.08em;border-bottom:1px solid #111;padding-bottom:2px}
.sec-summary .summary{background:var(--accent-soft);border-left:3px solid var(--accent);padding:8px 12px;border-radius:0 6px 6px 0}
.item-title{font-family:var(--font-heading)}
.item-sub{font-style:italic}`,
  },

  // J. Hai khối - tên bên trái, liên hệ xếp dọc bên phải; ngày nằm trên tiêu đề
  split: {
    key: "hai-khoi",
    name: "Hai khối",
    desc: "1 cột · tên trái, liên hệ phải · ngày phía trên vị trí",
    columns: 1,
    photo: false,
    ats: true,
    font: "roboto",
    headerStyles: ["classic", "band"],
    html: `<div class="page"><header class="cv-header"><div class="who">${name}${headline}</div>
<ul class="plain contact-list">{{#each contacts}}<li>{{this}}</li>{{/each}}{{#each links}}<li>{{this}}</li>{{/each}}</ul></header>
${sectionsLoop(sectionBody({ dates: "top", skills: "inline" }))}</div>`,
    css: `body{font-size:10.2pt;line-height:1.5}
.cv-header{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:18px;align-items:end;padding-bottom:calc(10px*var(--density));margin-bottom:calc(14px*var(--density));border-bottom:2px solid #111827}
.header-band .cv-header{background:var(--accent);border:0;border-radius:8px;padding:14px 18px}
.header-band .name,.header-band .headline,.header-band .contact-list{color:#fff}
.name{margin:0;font-size:24pt;line-height:1.05;color:#111827;font-weight:800;letter-spacing:-.02em}
.headline{margin-top:4px;font-size:11.5pt;color:var(--accent);font-weight:600}
.contact-list{text-align:right;font-size:9pt;color:#374151;word-break:break-word;max-width:72mm}
.sec{margin-bottom:calc(12px*var(--density))}
h2{margin:0 0 calc(8px*var(--density));font-size:11pt;color:#111827;display:flex;align-items:center;gap:8px}
h2::after{content:"";flex:1;height:2px;background:var(--accent-soft)}
.item-date{color:var(--accent);font-weight:600;font-size:.85em;letter-spacing:.03em}`,
  },
};

// ============================================================ Cấp bậc

type LevelCfg = {
  label: string;
  slug: string;
  seniority: string[];
  order: SectionKey[];
  lead: SectionKey[];
  limits: Partial<Record<SectionKey, { maxItems?: number; maxBullets?: number }>>;
  summary: number;
  palette: string[];
  note: string;
  tags: string[];
  layouts: Array<keyof typeof LAYOUTS>;
};

const LEVELS: Record<TemplateLevel, LevelCfg> = {
  intern: {
    label: "Intern",
    slug: "intern",
    seniority: ["intern", "fresher"],
    order: ["summary", "education", "projects", "activities", "skills", "experience", "certificates", "languages"],
    lead: ["summary", "education", "projects"],
    limits: {
      education: { maxItems: 2 },
      projects: { maxItems: 4, maxBullets: 3 },
      activities: { maxItems: 4, maxBullets: 2 },
      experience: { maxItems: 2, maxBullets: 3 },
    },
    summary: 240,
    palette: ["#0f766e", "#1d4ed8", "#6b21a8", "#166534", "#0e7490", "#9f1239"],
    note: "Cho sinh viên, thực tập sinh: Học vấn, dự án môn học và hoạt động ngoại khoá đặt lên trước để nhà tuyển dụng thấy tiềm năng khi chưa có nhiều kinh nghiệm.",
    tags: ["intern", "sinh viên", "thực tập"],
    layouts: ["line", "formal", "band", "sideLeft", "sideRight", "timeline", "gutter", "card", "split"],
  },
  junior: {
    label: "Junior",
    slug: "junior",
    seniority: ["fresher", "junior", "middle"],
    order: ["summary", "skills", "experience", "projects", "education", "certificates", "languages", "activities"],
    lead: ["summary", "skills"],
    limits: { experience: { maxItems: 3, maxBullets: 4 }, projects: { maxItems: 3, maxBullets: 3 } },
    summary: 300,
    palette: ["#1d4ed8", "#0f766e", "#4338ca", "#0e7490", "#166534", "#9a3412"],
    note: "Cho 1-3 năm kinh nghiệm: kỹ năng và kết quả ở công việc đầu tiên đặt lên trước, dự án minh hoạ năng lực thực tế.",
    tags: ["junior", "1-3 năm"],
    layouts: ["line", "formal", "band", "sideLeft", "sideRight", "timeline", "gutter", "card", "split"],
  },
  senior: {
    label: "Senior",
    slug: "senior",
    seniority: ["middle", "senior"],
    order: ["summary", "experience", "skills", "projects", "certificates", "education", "languages", "activities"],
    lead: ["summary", "experience"],
    limits: {
      experience: { maxItems: 5, maxBullets: 5 },
      projects: { maxItems: 2, maxBullets: 3 },
      skills: { maxItems: 5 },
    },
    summary: 380,
    palette: ["#1e3a8a", "#334155", "#065f46", "#4338ca", "#7f1d1d", "#27272a"],
    note: "Cho người nhiều năm kinh nghiệm: thành tích đo được ở từng vị trí là trọng tâm, kỹ năng chuyên môn đi kèm ngay sau.",
    tags: ["senior", "chuyên sâu"],
    layouts: ["line", "formal", "band", "sideRight", "timeline", "gutter", "executive", "split"],
  },
  lead: {
    label: "Leader",
    slug: "leader",
    seniority: ["senior", "lead"],
    order: ["summary", "experience", "projects", "skills", "certificates", "education", "languages", "activities"],
    lead: ["summary", "experience", "projects"],
    limits: { experience: { maxItems: 5, maxBullets: 5 }, projects: { maxItems: 3, maxBullets: 3 } },
    summary: 400,
    palette: ["#4338ca", "#0f766e", "#7f1d1d", "#1e3a8a", "#86198f", "#334155"],
    note: "Cho trưởng nhóm: nhấn quy mô nhóm, dự án đã dẫn dắt và kết quả của cả đội ngay sau phần kinh nghiệm.",
    tags: ["leader", "trưởng nhóm"],
    layouts: ["line", "formal", "band", "sideLeft", "timeline", "gutter", "executive", "split"],
  },
  manager: {
    label: "Manager",
    slug: "manager",
    seniority: ["lead", "manager"],
    order: ["summary", "experience", "skills", "certificates", "education", "languages", "projects", "activities"],
    lead: ["summary", "experience"],
    limits: { experience: { maxItems: 6, maxBullets: 5 }, certificates: { maxItems: 6 }, projects: { maxItems: 2 } },
    summary: 450,
    palette: ["#111827", "#1e3a8a", "#7f1d1d", "#14532d", "#3f3f46", "#4338ca"],
    note: "Cho quản lý: tóm tắt điều hành, phạm vi quản lý (nhân sự, ngân sách, chỉ số) và kết quả kinh doanh ở từng vị trí.",
    tags: ["manager", "quản lý"],
    layouts: ["line", "formal", "band", "sideRight", "timeline", "gutter", "card", "executive"],
  },
  expert: {
    label: "Chuyên gia",
    slug: "chuyen-gia",
    seniority: ["senior", "lead", "manager"],
    order: ["summary", "experience", "projects", "certificates", "activities", "education", "skills", "languages"],
    lead: ["summary", "experience"],
    limits: {
      experience: { maxItems: 5, maxBullets: 5 },
      projects: { maxItems: 4, maxBullets: 3 },
      certificates: { maxItems: 8 },
      activities: { maxItems: 4, maxBullets: 2 },
    },
    summary: 420,
    palette: ["#27272a", "#065f46", "#1e3a8a", "#86198f", "#7c2d12", "#0e7490"],
    note: "Cho chuyên gia: chiều sâu chuyên môn, dự án tiêu biểu, chứng chỉ và hoạt động trong cộng đồng chuyên môn (diễn giả, bài viết, cố vấn).",
    tags: ["chuyên gia", "expert"],
    layouts: ["line", "formal", "sideLeft", "sideRight", "timeline", "gutter", "executive", "split"],
  },
};

// ============================================================ Ghép

function build(): TemplateSeedInput[] {
  const out: TemplateSeedInput[] = [];
  let order = 100;
  for (const [level, cfg] of Object.entries(LEVELS) as Array<[TemplateLevel, LevelCfg]>) {
    cfg.layouts.forEach((lk, i) => {
      const l = LAYOUTS[lk]!;
      const accent = cfg.palette[i % cfg.palette.length]!;
      const palette = [accent, ...cfg.palette.filter((c) => c !== accent)];
      out.push({
        slug: `${cfg.slug}-${l.key}`,
        name: `${cfg.label} · ${l.name}`,
        description: `${l.desc} · cho ${cfg.label}`,
        order: order++,
        previewAccent: accent,
        manifest: {
          category: "level",
          level,
          region: "VN",
          language: "vi",
          columns: l.columns,
          sections: standardSections(cfg.order, cfg.limits),
          summaryMaxChars: cfg.summary,
          leadSections: cfg.lead,
          supportsPhoto: l.photo,
          atsFriendly: l.ats,
          tags: [...cfg.tags, l.columns === 2 ? "2 cột" : "1 cột", ...(l.ats ? ["ATS"] : [])],
          standardNote: cfg.note,
          recommendedFor: { seniority: cfg.seniority, fields: [] },
        },
        designTokens: {
          palette,
          defaultAccent: accent,
          fonts: ALL_FONTS,
          defaultFont: l.font,
          densities: ["compact", "normal", "airy"],
          headerStyles: l.headerStyles,
        },
        html: l.html,
        css: `${PAGE_CSS}\n${l.css}`,
      });
    });
  }
  return out;
}

export const LEVEL_TEMPLATES: TemplateSeedInput[] = build();
