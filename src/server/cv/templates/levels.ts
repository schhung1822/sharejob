/**
 * 50 mẫu theo CẤP BẬC: Intern · Junior · Senior · Leader · Manager · Chuyên gia.
 *
 * Mỗi mẫu = một BỐ CỤC (10 kiểu, khác nhau về cấu trúc HTML/CSS và cá tính thiết kế) × một CẤP BẬC (thứ tự mục,
 * giới hạn số mục/dòng, độ dài tóm tắt, bảng màu khác nhau theo đúng điều nhà tuyển dụng cần thấy ở cấp đó).
 * VD Intern đưa Học vấn + Dự án lên đầu; Manager có tóm tắt điều hành dài hơn và 6 vị trí kinh nghiệm.
 * Vì mọi cấp dùng chung bố cục, mỗi bố cục phải đẹp với BẤT KỲ mục nào đứng đầu và với cả bảng màu rất đậm (#111827).
 *
 * Dữ liệu luôn được escape (không dùng {{{ }}}); thứ tự đọc HTML tuyến tính để ATS đọc đúng.
 * Mỗi bố cục có bộ phông riêng (`fonts`): bố cục trang trọng dùng cặp serif, bố cục hiện đại dùng cặp không chân.
 */
import type { TemplateLevel } from "../types";
import {
  CONTACT_INLINE,
  CONTACT_LIST,
  CONTACT_PLAIN,
  PAGE_CSS,
  SANS_FONTS,
  SERIF_FONTS,
  sectionBody,
  sectionsLoop,
  sidebarBackdrop,
  standardSections,
  type TemplateSeedInput,
} from "./shared";

type SectionKey =
  "summary" | "experience" | "projects" | "education" | "skills" | "certificates" | "languages" | "activities";

const headline = `{{#if headline}}<div class="headline">{{headline}}</div>{{/if}}`;
const name = `<h1 class="name">{{profile.fullName}}</h1>`;

// Sắc nhạt dẫn xuất từ màu nhấn (nền thẻ, thanh kỹ năng, cột bên) và sắc đậm hơn một nấc để chữ đọc rõ trên nền nhạt đó.
const TINT = (pct: number) => `color-mix(in srgb,var(--accent) ${pct}%,#fff)`;
const ACCENT_INK = "color-mix(in srgb,var(--accent) 82%,#000)";
const GRADIENT = "linear-gradient(120deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#000))";

// ============================================================ Bố cục

type Layout = {
  key: string;
  name: string;
  desc: string;
  columns: 1 | 2;
  photo: boolean;
  ats: boolean;
  /** Cặp phông hợp thiết kế (AI chỉ gợi ý được trong danh sách này). */
  fonts: TemplateSeedInput["designTokens"]["fonts"];
  font: TemplateSeedInput["designTokens"]["defaultFont"];
  headerStyles: TemplateSeedInput["designTokens"]["headerStyles"];
  html: string;
  css: string;
};

const LAYOUTS: Record<string, Layout> = {
  // A. Tinh gọn - 1 cột, vạch ngắn dưới tiêu đề mục, ngày dạng viên thuốc
  line: {
    key: "tinh-gon",
    name: "Tinh gọn",
    desc: "1 cột · vạch nhấn ngắn · ngày dạng nhãn · thân thiện ATS",
    columns: 1,
    photo: false,
    ats: true,
    fonts: SANS_FONTS,
    font: "inter",
    headerStyles: ["classic", "minimal", "band"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${CONTACT_INLINE}</header>
${sectionsLoop(sectionBody({ skills: "inline" }))}</div>`,
    css: `body{font-size:10pt;line-height:1.52;color:#1e293b}
.cv-header{margin-bottom:calc(18px*var(--density))}
.cv-header::before{content:"";display:block;width:34px;height:4px;border-radius:2px;background:var(--accent);margin-bottom:12px}
.name{margin:0;font-size:27pt;line-height:1.1;font-weight:700;letter-spacing:-.02em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:6px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:10px;color:#475569;font-size:9.3pt}
.contacts .ic{color:var(--accent)}
.header-band .cv-header{background:${GRADIENT};border-radius:10px;padding:20px 24px}
.header-band .cv-header::before{display:none}
.header-band .name,.header-band .headline,.header-band .contacts,.header-band .contacts .ic{color:#fff}
.header-minimal .cv-header::before{display:none}
.header-minimal .name{font-size:23pt;font-weight:600}
.header-minimal .headline{font-weight:500}
.header-minimal .contacts .ic{color:#94a3b8}
.header-minimal .item-date{background:#f1f5f9;color:#475569}
.sec{margin-bottom:calc(15px*var(--density))}
h2{margin:0 0 calc(10px*var(--density));font-size:9.4pt;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
h2::after{content:"";display:block;width:26px;height:2px;margin-top:5px;border-radius:2px;background:var(--accent)}
.header-minimal h2{color:#334155}
.header-minimal h2::after{background:#cbd5e1}
.item-title{font-size:10.5pt}
.item-sub{color:#475569;font-weight:500}
.item-date{padding:1px 9px;border-radius:999px;background:${TINT(8)};color:${ACCENT_INK};font-size:8.6pt}
.sec-summary .summary{font-size:10.4pt;color:#334155;line-height:1.62}
.skill-title{color:#0f172a}`,
  },

  // B. Trang trọng - đầu trang căn giữa, mốc hình thoi ở đường kẻ, tiêu đề mục có đường kẻ hai bên
  formal: {
    key: "trang-trong",
    name: "Trang trọng",
    desc: "1 cột · căn giữa · tiêu đề serif · mốc thoi · thân thiện ATS",
    columns: 1,
    photo: false,
    ats: true,
    fonts: SERIF_FONTS,
    font: "playfair",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${CONTACT_PLAIN}</header>
${sectionsLoop(sectionBody({ skills: "inline" }), { titleWrap: true })}</div>`,
    css: `body{font-size:10.2pt;line-height:1.58;color:#1f2937}
.cv-header{position:relative;text-align:center;padding-bottom:calc(15px*var(--density));margin-bottom:calc(18px*var(--density));border-bottom:1px solid var(--accent-mid)}
.cv-header::after{content:"";position:absolute;left:50%;bottom:-4px;width:7px;height:7px;background:var(--accent);box-shadow:0 0 0 4px #fff;transform:translateX(-50%) rotate(45deg)}
.name{margin:0;font-size:27pt;line-height:1.15;font-weight:700;letter-spacing:.015em;color:#111827;overflow-wrap:anywhere}
.headline{margin-top:6px;font-family:var(--font-heading);font-size:12.5pt;font-weight:400;color:var(--accent)}
.contacts{margin-top:10px;color:#4b5563;font-size:9.4pt}
.contacts span+span::before{content:"";display:inline-block;width:4px;height:4px;margin:0 10px 2px 7px;background:var(--accent);transform:rotate(45deg);vertical-align:middle}
.header-minimal .cv-header{border-bottom-color:#d1d5db}
.header-minimal .cv-header::after{display:none}
.sec{margin-bottom:calc(18px*var(--density))}
h2{display:flex;align-items:center;gap:12px;margin:0 0 calc(10px*var(--density));font-size:9.8pt;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:var(--accent)}
h2::before,h2::after{content:"";flex:1;height:1px;background:var(--accent-mid)}
.header-minimal h2{color:#374151}
.header-minimal h2::before,.header-minimal h2::after{background:#d1d5db}
ul,ul.plain{list-style:none;padding-left:14px}
li{position:relative}
li::before{content:"";position:absolute;left:-12px;top:.62em;width:4px;height:4px;background:var(--accent);transform:rotate(45deg)}
.item-title{font-family:var(--font-heading);font-size:11pt}
.item-sub{color:#4b5563}
.item-date{color:var(--accent)}
.sec-summary .summary{padding:0 7mm;text-align:center;text-wrap:balance;font-size:10.4pt;color:#374151}
.skill-title{font-family:var(--font-heading)}`,
  },

  // C. Dải màu - dải màu tràn mép đầu trang (ảnh ở bên phải), tiêu đề mục dạng dải nhạt có vạch trái
  band: {
    key: "dai-mau",
    name: "Dải màu",
    desc: "1 cột · dải màu tràn mép đầu trang · tiêu đề dạng dải · có ảnh",
    columns: 1,
    photo: true,
    ats: false,
    fonts: SANS_FONTS,
    font: "be-vietnam-pro",
    headerStyles: ["band", "classic"],
    html: `<div class="page"><header class="cv-header"><div class="hd"><div class="who">${name}${headline}${CONTACT_INLINE}</div>
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}</div></header>
<div class="body">${sectionsLoop(sectionBody({ skills: "chips" }))}</div></div>`,
    css: `body{font-size:10pt;line-height:1.5;color:#1e293b}
.page{padding:0}
.cv-header{margin:-12mm 0 0;padding:12mm 14mm 9mm;background:${GRADIENT};box-shadow:inset 0 -5px 0 rgba(0,0,0,.18);color:#fff}
.hd{display:flex;align-items:center;justify-content:space-between;gap:22px}
.who{min-width:0;flex:1}
.name{margin:0;font-size:27pt;line-height:1.1;font-weight:700;letter-spacing:-.015em;color:#fff;overflow-wrap:anywhere}
.headline{margin-top:6px;font-size:12pt;font-weight:600;color:rgba(255,255,255,.94)}
.contacts{margin-top:11px;color:rgba(255,255,255,.95);font-size:9.2pt}
.photo{width:31mm;height:31mm;flex:none;border-radius:50%;object-fit:cover;border:3px solid rgba(255,255,255,.92)}
.header-classic .cv-header{background:${TINT(9)};box-shadow:none;border-bottom:3px solid var(--accent);color:#0f172a}
.header-classic .name{color:#0f172a}
.header-classic .headline{color:var(--accent)}
.header-classic .contacts{color:#334155}
.header-classic .contacts .ic{color:var(--accent)}
.header-classic .photo{border-color:#fff;box-shadow:0 0 0 2px var(--accent)}
.body{padding:calc(16px*var(--density)) 14mm 0}
.sec{margin-bottom:calc(14px*var(--density))}
h2{margin:0 0 calc(9px*var(--density));padding:3px 11px;border-left:4px solid var(--accent);border-radius:0 6px 6px 0;background:${TINT(8)};color:${ACCENT_INK};font-size:9.6pt;font-weight:700;letter-spacing:.13em;text-transform:uppercase;line-height:1.35}
.item-title{font-size:10.4pt}
.item-sub{color:var(--accent);font-weight:600}
.sec-summary .summary{font-size:10.3pt}`,
  },

  // D. Cột trái - cột trái nền nhạt cao suốt trang (ảnh, liên hệ, kỹ năng), tên lớn ở nội dung chính
  sideLeft: {
    key: "cot-trai",
    name: "Cột trái",
    desc: "2 cột · cột trái nền nhạt cao suốt trang · có ảnh",
    columns: 2,
    photo: true,
    ats: false,
    fonts: SANS_FONTS,
    font: "inter",
    headerStyles: ["classic"],
    html: `<div class="page"><div class="cols"><aside class="side">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{else}}<div class="mono">{{initials profile.fullName}}</div>{{/if}}
{{#if (or contacts.length links.length)}}<section class="sec sec-contact"><h2>{{labels.contact}}</h2>${CONTACT_LIST}</section>{{/if}}
${sectionsLoop(sectionBody({ skills: "chips" }), { list: "sideSections" })}
</aside><main class="main"><header class="cv-header">${name}${headline}</header>
${sectionsLoop(sectionBody({}), { list: "mainSections" })}</main></div></div>`,
    css: `${sidebarBackdrop("left", 66, `color-mix(in srgb,var(--accent) 7%,#f4f6f9)`)}
body{font-size:9.8pt;line-height:1.5;color:#1e293b}
.page{padding:0}
.cols{display:grid;grid-template-columns:66mm minmax(0,1fr)}
.side{padding:2mm 7mm 0 9mm}
.photo{display:block;width:35mm;height:35mm;margin:0 auto calc(8px*var(--density));border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:0 0 0 2px var(--accent)}
.mono{display:flex;align-items:center;justify-content:center;width:30mm;height:30mm;margin:0 auto calc(8px*var(--density));border-radius:50%;background:var(--accent);color:#fff;font-family:var(--font-heading);font-size:24pt;font-weight:700;border:3px solid #fff;box-shadow:0 0 0 2px var(--accent)}
.side .sec{margin:calc(18px*var(--density)) 0 0}
.side h2{margin:0 0 9px;padding-bottom:5px;border-bottom:1px solid var(--accent-mid);font-size:8.6pt;font-weight:700;letter-spacing:.17em;text-transform:uppercase;color:${ACCENT_INK}}
.contact-list{font-size:9pt;color:#1f2937}
.contact-list .ic{color:var(--accent)}
.side .item-head{flex-direction:column;gap:0}
.side .item-title{font-size:9.8pt}
.side .item-sub{color:#475569}
.side .item-date{margin-top:2px;color:${ACCENT_INK}}
.side .chip{background:#fff;border-color:var(--accent-mid)}
.side .skill-title{font-size:9.2pt}
.main{padding:2mm 14mm 0 11mm}
.cv-header{margin-bottom:calc(18px*var(--density));padding-bottom:calc(14px*var(--density));border-bottom:1px solid #e2e8f0}
.name{margin:0;font-size:28pt;line-height:1.06;font-weight:700;letter-spacing:-.025em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:7px;font-size:12pt;font-weight:600;color:var(--accent)}
.main .sec{margin-bottom:calc(15px*var(--density))}
.main h2{display:flex;align-items:center;gap:9px;margin:0 0 calc(10px*var(--density));font-size:10pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#0f172a}
.main h2::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:var(--accent)}
.main h2::after{content:"";flex:1;height:1px;background:#e2e8f0}
.main .item-sub{color:var(--accent);font-weight:600}
.main .item-title{font-size:10.3pt}`,
  },

  // E. Cột phải - đầu trang tràn mép, nội dung chính bên trái, cột phụ nền nhạt bên phải cao suốt trang
  sideRight: {
    key: "cot-phai",
    name: "Cột phải",
    desc: "2 cột · đầu trang tràn mép · cột phụ nền nhạt bên phải",
    columns: 2,
    photo: false,
    ats: false,
    fonts: SANS_FONTS,
    font: "roboto",
    headerStyles: ["classic", "band"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${CONTACT_INLINE}</header>
<div class="cols"><main class="main">${sectionsLoop(sectionBody({}), { list: "mainSections" })}</main>
<aside class="side">${sectionsLoop(sectionBody({ skills: "chips" }), { list: "sideSections" })}</aside></div></div>`,
    css: `${sidebarBackdrop("right", 64, `color-mix(in srgb,var(--accent) 6%,#f4f6f9)`)}
body{font-size:9.8pt;line-height:1.5;color:#1e293b}
.page{padding:0}
.cv-header{margin-top:-12mm;padding:12mm 14mm calc(13px*var(--density));background:#fff;border-bottom:3px solid var(--accent)}
.header-band .cv-header{background:${GRADIENT};border-bottom:0;box-shadow:inset 0 -5px 0 rgba(0,0,0,.18);padding-bottom:calc(18px*var(--density))}
.name{margin:0;font-size:28pt;line-height:1.08;font-weight:700;letter-spacing:-.02em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:5px;font-size:12pt;font-weight:500;color:var(--accent)}
.contacts{margin-top:10px;color:#475569;font-size:9.2pt}
.contacts .ic{color:var(--accent)}
.header-band .name,.header-band .headline,.header-band .contacts,.header-band .contacts .ic{color:#fff}
.header-band .headline{color:rgba(255,255,255,.94)}
.cols{display:grid;grid-template-columns:minmax(0,1fr) 64mm}
.main{padding:calc(16px*var(--density)) 9mm 0 14mm}
.side{padding:calc(16px*var(--density)) 8mm 0 7mm}
.sec{margin-bottom:calc(15px*var(--density))}
h2{display:flex;align-items:center;gap:8px;margin:0 0 calc(9px*var(--density));font-size:9.6pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#0f172a}
h2::before{content:"";flex:none;width:8px;height:8px;border-radius:2px;background:var(--accent)}
.main .item-sub{color:var(--accent);font-weight:600}
.main .item-title{font-size:10.3pt}
.side .item-head{flex-direction:column;gap:0}
.side .item-sub{color:#475569}
.side .item-date{margin-top:2px;color:${ACCENT_INK}}
.side .chip{background:#fff;border-color:var(--accent-mid)}
.side .skill-title{font-size:9.2pt}
.side h2{font-size:9pt}`,
  },

  // F. Dòng thời gian - cột ngày bên trái, trục dọc có mốc tròn chạy suốt từng mục
  timeline: {
    key: "dong-thoi-gian",
    name: "Dòng thời gian",
    desc: "1 cột · cột ngày bên trái · trục thời gian có mốc",
    columns: 1,
    photo: false,
    ats: true,
    fonts: SANS_FONTS,
    font: "inter",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${CONTACT_INLINE}</header>
${sectionsLoop(sectionBody({ dates: "left", skills: "table" }))}</div>`,
    css: `body{font-size:10pt;line-height:1.5;color:#1e293b;--when:36mm}
.cv-header{margin-bottom:calc(18px*var(--density))}
.name{margin:0;font-size:27pt;line-height:1.1;font-weight:700;letter-spacing:-.02em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:6px;font-size:12pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:10px;color:#475569;font-size:9.3pt}
.contacts .ic{color:var(--accent)}
.header-minimal .name{font-size:23pt;font-weight:600}
.header-minimal .contacts .ic{color:#94a3b8}
.sec{margin-bottom:calc(14px*var(--density))}
h2{position:relative;margin:0 0 0 var(--when);padding:0 0 calc(9px*var(--density)) 18px;border-left:2px solid var(--accent-mid);font-size:9.6pt;font-weight:700;letter-spacing:.16em;text-transform:uppercase;line-height:1.3;color:var(--accent)}
h2::before{content:"";position:absolute;left:-7px;top:.12em;width:12px;height:12px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px #fff}
.row{gap:0}
.row .when{padding-right:16px;text-align:right;color:${ACCENT_INK};font-size:.84em;font-weight:600}
.row .what{position:relative;padding:0 0 calc(12px*var(--density)) 18px;border-left:2px solid var(--accent-mid)}
.item.row{margin-bottom:0}
.item.row .what::before{content:"";position:absolute;left:-6px;top:.4em;width:7px;height:7px;border-radius:50%;background:#fff;border:2px solid var(--accent)}
.sec-body>.row:last-child .what{padding-bottom:0}
.kv .row{margin-bottom:0}
.kv .row .what{padding-bottom:calc(5px*var(--density))}
.kv .row .when{color:#0f172a}
.sec-skills .kv .row .what,.sec-languages .kv .row .what,.sec-certificates .kv .row .what{font-size:.98em}
.kv .row .what::before{content:"";position:absolute;left:-4px;top:.55em;width:5px;height:5px;border-radius:50%;background:var(--accent-mid)}
.sec-summary .summary{margin-left:var(--when);padding-left:18px;border-left:2px solid var(--accent-mid);font-size:10.3pt;padding-bottom:calc(4px*var(--density))}
.item-title{font-size:10.4pt}
.item-sub{color:var(--accent);font-weight:600}
.header-minimal h2::before{background:#94a3b8}
.header-minimal h2,.header-minimal .row .what,.header-minimal .sec-summary .summary{border-left-color:#e2e8f0}
.header-minimal h2{color:#334155}
.header-minimal .item.row .what::before{border-color:#94a3b8}
.header-minimal .item-sub{color:#475569}
.header-minimal .row .when{color:#64748b}`,
  },

  // G. Lề tiêu đề - tiêu đề mục nằm ở lề trái, nội dung bên phải, các hàng ngăn bằng đường kẻ mảnh
  gutter: {
    key: "le-tieu-de",
    name: "Lề tiêu đề",
    desc: "1 cột · tiêu đề mục ở lề trái · đường kẻ mảnh · nhiều khoảng trắng",
    columns: 1,
    photo: false,
    ats: true,
    fonts: SANS_FONTS,
    font: "be-vietnam-pro",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}
{{#if (or contacts.length links.length)}}<div class="sec sec-contact"><h2>{{labels.contact}}</h2><div class="sec-body">${CONTACT_INLINE}</div></div>{{/if}}</header>
${sectionsLoop(sectionBody({ skills: "inline" }))}</div>`,
    css: `body{font-size:10pt;line-height:1.52;color:#1e293b}
.name{margin:0;font-size:29pt;line-height:1.06;font-weight:700;letter-spacing:-.025em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:6px;font-size:12pt;font-weight:600;color:var(--accent)}
.header-minimal .name{font-size:24pt;font-weight:600}
.header-minimal .headline{font-weight:500}
.cv-header{margin-bottom:0}
.cv-header .sec{margin-top:calc(16px*var(--density))}
.sec{display:grid;grid-template-columns:32mm minmax(0,1fr);column-gap:7mm;align-items:start;margin:0;padding:calc(12px*var(--density)) 0 calc(4px*var(--density));border-top:1px solid #e2e8f0}
.sec:last-child{padding-bottom:0}
h2{margin:0;padding-top:1px;font-size:8.8pt;font-weight:700;letter-spacing:.15em;text-transform:uppercase;line-height:1.45;color:var(--accent)}
h2::before{content:"";display:block;width:20px;height:3px;border-radius:2px;background:var(--accent);margin-bottom:7px}
.header-minimal h2{color:#334155}
.header-minimal h2::before{background:#cbd5e1}
.sec-contact .contacts{margin:0;color:#334155;font-size:9.4pt}
.sec-contact .ic{color:var(--accent)}
.item-title{font-size:10.4pt}
.item-sub{color:var(--accent);font-weight:600}
.header-minimal .item-sub{color:#475569}
.sec-summary .summary{font-size:10.3pt}`,
  },

  // H. Thẻ mềm - mỗi mục là một thẻ bo góc, nhãn tiêu đề nằm vắt trên mép thẻ, liên hệ dạng viên thuốc
  card: {
    key: "the-mem",
    name: "Thẻ mềm",
    desc: "1 cột · mục dạng thẻ bo góc · nhãn vắt mép · kỹ năng dạng thẻ nhỏ",
    columns: 1,
    photo: true,
    ats: true,
    fonts: SANS_FONTS,
    font: "jakarta",
    headerStyles: ["classic", "band"],
    html: `<div class="page"><header class="cv-header">
{{#if showPhoto}}<img class="photo" src="{{profile.avatar}}" alt="">{{/if}}
<div class="who">${name}${headline}${CONTACT_INLINE}</div></header>
${sectionsLoop(sectionBody({ skills: "chips" }))}</div>`,
    css: `body{font-size:10pt;line-height:1.5;color:#1e293b;word-spacing:.07em}
.cv-header{display:flex;gap:18px;align-items:center;margin-bottom:calc(8px*var(--density))}
.header-band .cv-header{background:${GRADIENT};border-radius:16px;padding:20px 24px;color:#fff;margin-bottom:calc(12px*var(--density))}
.who{min-width:0;flex:1}
.photo{width:26mm;height:26mm;flex:none;margin-left:5px;border-radius:18px;object-fit:cover;box-shadow:0 0 0 3px #fff,0 0 0 5px var(--accent)}
.header-band .photo{box-shadow:0 0 0 3px rgba(255,255,255,.9)}
.name{margin:0;font-size:26pt;line-height:1.1;font-weight:700;letter-spacing:-.02em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:5px;font-size:11.8pt;font-weight:600;color:var(--accent)}
.contacts{margin-top:11px;gap:5px 6px;font-size:8.8pt;color:#334155}
.ct{padding:2px 10px 2px 8px;border:1px solid var(--accent-mid);border-radius:999px;background:${TINT(5)}}
.contacts .ic{color:var(--accent)}
.header-band .name,.header-band .headline{color:#fff}
.header-band .headline{color:rgba(255,255,255,.94)}
.header-band .ct{border-color:rgba(255,255,255,.4);background:rgba(255,255,255,.16);color:#fff}
.header-band .contacts .ic{color:#fff}
.sec{position:relative;margin:calc(22px*var(--density)) 0 0;padding:calc(17px*var(--density)) 16px calc(8px*var(--density));border:1px solid ${TINT(16)};border-radius:14px;background:${TINT(3.5)};-webkit-box-decoration-break:clone;box-decoration-break:clone}
.sec .item:last-child,.sec .skill-group:last-child{margin-bottom:0}
h2{position:absolute;top:-10px;left:14px;margin:0;padding:3px 12px;border-radius:999px;background:var(--accent);color:#fff;font-size:8.6pt;font-weight:700;letter-spacing:.13em;text-transform:uppercase;line-height:1.35}
.item-title{font-size:10.3pt}
.item-sub{color:${ACCENT_INK};font-weight:600}
.item-date{color:#475569}
.chip{background:#fff;border-color:var(--accent-mid)}
.sec-summary .summary{font-size:10.2pt}`,
  },

  // I. Điều hành - tên serif lớn, tóm tắt trong khung, công ty đứng trước
  executive: {
    key: "dieu-hanh",
    name: "Điều hành",
    desc: "1 cột · tên serif lớn · tóm tắt trong khung · công ty đứng trước",
    columns: 1,
    photo: false,
    ats: true,
    fonts: SERIF_FONTS,
    font: "merriweather",
    headerStyles: ["classic", "minimal"],
    html: `<div class="page"><header class="cv-header">${name}${headline}${CONTACT_PLAIN}</header>
${sectionsLoop(sectionBody({ org: "company-first", skills: "columns" }))}</div>`,
    css: `body{font-size:10pt;line-height:1.58;color:#1f2937}
.cv-header{position:relative;padding-top:calc(16px*var(--density));padding-bottom:calc(13px*var(--density));margin-bottom:calc(16px*var(--density));border-bottom:1px solid #0f172a}
.cv-header::before{content:"";position:absolute;left:0;top:0;width:100%;height:6px;background:linear-gradient(90deg,var(--accent) 0,var(--accent) 56px,#0f172a 56px)}
.name{margin:0;font-size:29pt;line-height:1.12;font-weight:700;letter-spacing:-.005em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:7px;font-family:var(--font-body);font-size:9.6pt;font-weight:600;letter-spacing:.17em;text-transform:uppercase;color:var(--accent)}
.contacts{margin-top:11px;color:#475569;font-size:9.4pt}
.contacts span+span::before{content:"";display:inline-block;width:1px;height:.9em;margin:0 11px -1px 8px;background:#94a3b8}
.header-minimal .cv-header::before{height:1px;background:#0f172a}
.header-minimal .cv-header{border-bottom-color:#cbd5e1}
.header-minimal .name{font-size:24pt}
.sec{margin-bottom:calc(14px*var(--density))}
h2{position:relative;margin:0 0 calc(9px*var(--density));padding-bottom:4px;border-bottom:1px solid #0f172a;font-size:9.8pt;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#0f172a}
h2::after{content:"";position:absolute;left:0;bottom:-1px;width:40px;height:3px;background:var(--accent)}
.sec-summary .summary{padding:11px 15px;border-left:4px solid var(--accent);border-radius:0 8px 8px 0;background:${TINT(7)};font-size:10.4pt;line-height:1.65;color:#1f2937}
.item-title{font-family:var(--font-heading);font-size:11pt}
.item-sub{color:var(--accent);font-weight:600}
.item-loc,.item-date{color:#64748b}
.item-date{font-weight:600}
.cols-list{columns:3;column-gap:16px;padding-left:15px}`,
  },

  // J. Hai khối - tên bên trái, liên hệ xếp dọc bên phải có vạch nhấn; ngày nằm trên tiêu đề; mục kẻ ngang đậm
  split: {
    key: "hai-khoi",
    name: "Hai khối",
    desc: "1 cột · tên trái, liên hệ phải · ngày phía trên vị trí · mục kẻ ngang đậm",
    columns: 1,
    photo: false,
    ats: true,
    fonts: SANS_FONTS,
    font: "roboto",
    headerStyles: ["classic", "band"],
    html: `<div class="page"><header class="cv-header"><div class="who">${name}${headline}</div>
{{#if (or contacts.length links.length)}}<div class="reach">${CONTACT_LIST}</div>{{/if}}</header>
${sectionsLoop(sectionBody({ dates: "top", skills: "inline" }))}</div>`,
    css: `body{font-size:10pt;line-height:1.5;color:#1e293b}
.cv-header{display:grid;grid-template-columns:minmax(0,1fr) 62mm;gap:22px;align-items:center;margin-bottom:calc(18px*var(--density))}
.header-band .cv-header{background:${GRADIENT};border-radius:12px;padding:20px 24px;color:#fff}
.name{margin:0;font-size:29pt;line-height:1.04;font-weight:700;letter-spacing:-.025em;color:#0f172a;overflow-wrap:anywhere}
.headline{margin-top:7px;font-size:12pt;font-weight:500;color:var(--accent)}
.reach{padding-left:13px;border-left:3px solid var(--accent);font-size:9pt;color:#334155}
.contact-list li{margin:calc(4px*var(--density)) 0}
.contact-list .ic{color:var(--accent)}
.header-band .name,.header-band .headline{color:#fff}
.header-band .headline{color:rgba(255,255,255,.94)}
.header-band .reach{border-left-color:rgba(255,255,255,.6);color:#fff}
.header-band .contact-list .ic{color:#fff}
.sec{margin-bottom:calc(15px*var(--density))}
h2{margin:0 0 calc(9px*var(--density));padding-top:6px;border-top:2px solid #0f172a;font-size:10pt;font-weight:700;letter-spacing:.17em;text-transform:uppercase;color:#0f172a}
.item-date{margin-bottom:1px;color:${ACCENT_INK};font-size:8.8pt;font-weight:700;letter-spacing:.04em}
.item-title{font-size:10.4pt}
.item-sub{color:#475569;font-weight:500}
.sec-summary .summary{font-size:10.3pt}`,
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
          fonts: l.fonts,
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
