/**
 * Đọc nội dung từ một đường dẫn mà người đăng tin dán (website công ty, tin tuyển dụng cũ) để AI viết nháp tin.
 * Đây là phần thuần (không gọi mạng, dùng được ở cả hai phía): kiểm tra địa chỉ, nhận diện IP không công khai và rút chữ
 * từ HTML. Phần gọi mạng nằm ở `@/server/jobposting/source-fetch` (chỉ máy chủ).
 *
 * Trang là dữ liệu KHÔNG TIN CẬY do bên ngoài kiểm soát: mọi vòng lặp ở đây chạy một lượt qua chuỗi, không dùng biểu thức
 * chính quy lồng nhau, để một trang cố tình dựng sai không làm treo máy chủ.
 */
import { containsIdNumber } from "@/lib/sensitive-id";

export const SOURCE_URL_MAX = 300;
/** Số ký tự chữ tối đa của một trang gửi cho AI. */
export const SOURCE_TEXT_MAX = 6000;
/** Dưới ngưỡng này coi như trang không có chữ để đọc (nội dung tải bằng JavaScript, cần đăng nhập...). */
/** HTML dài hơn mức này bị cắt trước khi đọc (khớp mức tối đa khi tải trang) */
export const SOURCE_HTML_MAX = 1_500_000;
export const SOURCE_TEXT_MIN = 150;

export const SOURCE_SOCIAL_MESSAGE =
  "Facebook, Zalo, LinkedIn, TikTok... cần đăng nhập nên chưa đọc được. Bạn sao chép nội dung rồi dán vào ô Ý chính.";

/** Mạng xã hội và nền tảng video: trang cần đăng nhập hoặc tải bằng JavaScript, không đọc được bằng cách tải trang thường. */
const SOCIAL_HOSTS = [
  "facebook.com",
  "fb.com",
  "fb.me",
  "m.me",
  "zalo.me",
  "instagram.com",
  "tiktok.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "threads.net",
  "youtube.com",
  "youtu.be",
];

/** Đuôi tên miền dùng trong mạng nội bộ: không phải trang công khai. */
const INTERNAL_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".corp", ".intranet", ".private"];

export type SourceUrlCheck = { ok: true; url: URL } | { ok: false; message: string };

/**
 * Chỉ nhận địa chỉ trang web công khai: http hoặc https, cổng 80/443, có tên miền (không phải số IP, `localhost` hay tên
 * miền nội bộ), không kèm tài khoản. Việc kiểm tra IP mà tên miền trỏ tới làm ở lúc kết nối (`guardedLookup`).
 */
export function parseSourceUrl(raw: string): SourceUrlCheck {
  const bad = (message: string): SourceUrlCheck => ({ ok: false, message });
  const text = raw.trim();
  if (!text) return bad("Dán đường dẫn bắt đầu bằng https://.");
  if (text.length > SOURCE_URL_MAX) return bad("Đường dẫn quá dài.");
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return bad("Đường dẫn chưa đúng. Dán đầy đủ, bắt đầu bằng https://.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return bad("Đường dẫn cần bắt đầu bằng https://.");
  if (url.username || url.password) return bad("Đường dẫn không được kèm tên đăng nhập hay mật khẩu.");
  if (url.port !== "" && url.port !== "80" && url.port !== "443") return bad("Chỉ đọc được trang web thông thường.");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  // new URL đã đổi mọi cách viết số IP (thập phân, thập lục phân, rút gọn) về dạng 127.0.0.1 hoặc [::1]
  if (host.startsWith("[") || /^\d+(?:\.\d+){3}$/.test(host)) return bad("Dán địa chỉ có tên miền, không dùng số IP.");
  if (!host.includes(".") || host === "localhost" || INTERNAL_SUFFIXES.some((s) => host.endsWith(s)))
    return bad("Đây không phải địa chỉ trang web công khai.");
  if (!/\.(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(host)) return bad("Đường dẫn chưa đúng. Kiểm tra lại tên miền.");
  if (SOCIAL_HOSTS.some((d) => host === d || host.endsWith(`.${d}`))) return bad(SOURCE_SOCIAL_MESSAGE);
  url.hash = "";
  return { ok: true, url };
}

/**
 * Địa chỉ IP có phải địa chỉ công khai trên internet không. IPv4: loại các dải riêng, loopback, link-local (gồm máy chủ
 * metadata 169.254.169.254 của dịch vụ đám mây), CGNAT, tài liệu và đa hướng. IPv6: chỉ nhận dải 2000::/3 và loại các dải
 * dành riêng bên trong (tài liệu 2001:db8::/32, giao thức 2001::/23, 6to4 2002::/16) - mọi dạng ::ffff:a.b.c.d bị loại.
 */
export function isPublicAddress(ip: string): boolean {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const [a, b, c, d] = [Number(v4[1]), Number(v4[2]), Number(v4[3]), Number(v4[4])] as [number, number, number, number];
    if (a > 255 || b > 255 || c > 255 || d > 255) return false;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 168 && b === 63 && c === 129 && d === 16) return false; // máy chủ nội bộ của Azure (WireServer)
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && ((b === 0 && (c === 0 || c === 2)) || b === 168 || (b === 88 && c === 99))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (!ip.includes(":")) return false;
  const groups = ip.split("%")[0]!.toLowerCase().split(":");
  const first = parseInt(groups[0] || "0", 16);
  const second = groups[1] === "" || groups[1] === undefined ? 0 : parseInt(groups[1], 16);
  if (!Number.isFinite(first) || !Number.isFinite(second)) return false;
  if (first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2001 && (second <= 0x01ff || second === 0x0db8)) return false;
  if (first === 0x2002) return false;
  if (first === 0x3fff && second <= 0x0fff) return false; // 3fff::/20 dải tài liệu
  return true;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rút chữ từ HTML

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  hellip: "...",
  bull: "•",
  middot: "·",
  laquo: "«",
  raquo: "»",
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
  copy: "©",
};

/** Giải mã thực thể HTML đúng một lượt (`&amp;lt;` thành `&lt;`, không thành `<`). */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,8}|#\d{1,10}|[a-z]{2,8});/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "";
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/** Chữ trần: bỏ khoảng trắng thừa, dòng trống và dòng lặp liền nhau (menu, nút lặp lại). */
function tidy(text: string): string {
  const lines = decodeEntities(text)
    .replace(/[\t\f\v\u00a0\u200b]+/g, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/ {2,}/g, " ").trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const line of lines) if (out[out.length - 1] !== line) out.push(line);
  return out.join("\n");
}

const TAG_NAME = /^(\/?)([a-zA-Z][a-zA-Z0-9]*)/;
/** Thẻ chứa mã hoặc nội dung không phải chữ của trang: bỏ cả nội dung bên trong. */
const ALWAYS_SKIP = new Set([
  "script",
  "style",
  "noscript",
  "svg",
  "template",
  "iframe",
  "head",
  "canvas",
  "video",
  "audio",
  "object",
  "embed",
]);
/** Phần khung của trang (menu, chân trang, thanh bên, biểu mẫu): bỏ ở lượt đọc chặt, giữ ở lượt đọc nới. */
const CHROME_SKIP = new Set(["nav", "footer", "aside", "form", "select", "button", "dialog"]);
/** Thẻ mà nội dung bên trong là chữ thô, tìm thẻ đóng một lần là xong. */
const RAW_TEXT = new Set(["script", "style"]);
const BLOCK_TAGS = new Set([
  "p",
  "div",
  "br",
  "li",
  "ul",
  "ol",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "tr",
  "section",
  "article",
  "main",
  "table",
  "blockquote",
  "dt",
  "dd",
  "hr",
  "pre",
  "header",
  "figure",
  "figcaption",
  "address",
  "details",
  "summary",
]);
const CELL_TAGS = new Set(["td", "th"]);
const RAW_CLOSE: Record<string, RegExp> = { script: /<\/script\b/gi, style: /<\/style\b/gi };

/**
 * HTML thành chữ, một lượt qua chuỗi. `strict` bỏ thêm phần khung (menu, chân trang...). Thẻ không đóng của phần bị bỏ làm
 * phần còn lại bị bỏ theo, giống cách trình duyệt hiểu; người gọi thử lại bằng chế độ nới nếu ra quá ít chữ.
 */
function htmlToText(html: string, strict: boolean): string {
  const out: string[] = [];
  const n = html.length;
  let i = 0;
  let skipTag = "";
  let depth = 0;
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      if (!skipTag) out.push(html.slice(i));
      break;
    }
    if (!skipTag && lt > i) out.push(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    const next = html.charCodeAt(lt + 1);
    if (next === 33 || next === 63) {
      // <!DOCTYPE ...>, <![CDATA[ ...]]>, <?xml ...?>
      const end = html.indexOf(">", lt + 1);
      i = end === -1 ? n : end + 1;
      continue;
    }
    const m = TAG_NAME.exec(html.slice(lt + 1, lt + 40));
    if (!m) {
      // Dấu < đứng trong câu chữ ("lương < 10 triệu")
      if (!skipTag) out.push("<");
      i = lt + 1;
      continue;
    }
    const gt = html.indexOf(">", lt + 1);
    if (gt === -1) break;
    const closing = m[1] === "/";
    const name = m[2]!.toLowerCase();
    const selfClosing = html.charCodeAt(gt - 1) === 47;
    i = gt + 1;
    if (skipTag) {
      if (name === skipTag) {
        if (closing) {
          depth -= 1;
          if (depth === 0) skipTag = "";
        } else if (!selfClosing) depth += 1;
      }
      continue;
    }
    if (!closing && (ALWAYS_SKIP.has(name) || (strict && CHROME_SKIP.has(name)))) {
      if (selfClosing) continue;
      if (RAW_TEXT.has(name)) {
        const close = RAW_CLOSE[name]!;
        close.lastIndex = i;
        const found = close.exec(html);
        const end = found ? html.indexOf(">", found.index) : -1;
        i = end === -1 ? n : end + 1;
      } else {
        skipTag = name;
        depth = 1;
      }
      continue;
    }
    if (BLOCK_TAGS.has(name)) out.push("\n");
    else if (CELL_TAGS.has(name)) out.push(" ");
  }
  return tidy(out.join(""));
}

/** Chữ trong vùng nội dung chính (`<main>` hoặc `<article>`) nếu trang có, để bỏ qua menu và phần quảng cáo quanh nó. */
function mainRegion(html: string): string | null {
  // Chỉ tìm tên thẻ rồi tìm dấu ">" bằng indexOf: biểu thức `<main\b[^>]*>` quét tới cuối chuỗi ở MỖI chỗ `<main ` không có
  // ">" (1,5 MB `<main ` lặp lại làm đứng máy chủ hơn 2 phút)
  const open = /<(main|article)\b/i.exec(html);
  if (!open || html.indexOf(">", open.index) === -1) return null;
  const close = new RegExp(`</${open[1]}\\b`, "gi");
  close.lastIndex = open.index;
  const end = close.exec(html);
  return html.slice(open.index, end ? end.index : undefined);
}

const SCRIPT_OPEN = /<script\b/gi;
const SCRIPT_CLOSE = /<\/script\b/gi;

/** Các khối dữ liệu có cấu trúc (ld+json) trong trang, tối đa `limit` khối, mỗi khối không quá 200 KB. */
function jsonLdBlocks(html: string, limit = 12): string[] {
  const out: string[] = [];
  let pos = 0;
  while (out.length < limit) {
    SCRIPT_OPEN.lastIndex = pos;
    const open = SCRIPT_OPEN.exec(html);
    if (!open) break;
    const gt = html.indexOf(">", open.index);
    if (gt === -1) break;
    SCRIPT_CLOSE.lastIndex = gt;
    const close = SCRIPT_CLOSE.exec(html);
    if (!close) break;
    if (/ld\+json/i.test(html.slice(open.index, Math.min(gt, open.index + 300))) && close.index - gt < 200_000)
      out.push(html.slice(gt + 1, close.index));
    pos = close.index + 1;
  }
  return out;
}

function findJobPosting(node: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 4 || node === null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPosting(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const type = obj["@type"];
  if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) return obj;
  return findJobPosting(obj["@graph"], depth + 1);
}

function fieldText(value: unknown, depth = 0): string {
  if (depth > 3) return ""; // JSON lồng sâu hàng nghìn tầng làm tràn ngăn xếp
  if (typeof value === "string") {
    const html = /<[a-z]/i.test(value) ? value : /&lt;/i.test(value) ? decodeEntities(value) : null;
    return html ? htmlToText(html, false) : tidy(value);
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, 30)
      .map((item) => fieldText(item, depth + 1))
      .filter(Boolean)
      .join("\n");
  }
  if (value !== null && typeof value === "object") {
    const name = (value as { name?: unknown }).name;
    return typeof name === "string" ? tidy(name) : "";
  }
  return "";
}

const JOB_POSTING_FIELDS: Array<[key: string, label: string]> = [
  ["title", "Job title"],
  ["description", "Description"],
  ["responsibilities", "Responsibilities"],
  ["qualifications", "Qualifications"],
  ["skills", "Skills"],
  ["experienceRequirements", "Experience"],
  ["educationRequirements", "Education"],
  ["jobBenefits", "Benefits"],
  ["employmentType", "Employment type"],
];

/** Tin tuyển dụng có dữ liệu cấu trúc JobPosting (nhiều trang tuyển dụng có): lấy đúng các mục của tin, không lẫn menu. */
function jobPostingText(html: string): string | null {
  for (const block of jsonLdBlocks(html)) {
    let data: unknown;
    try {
      data = JSON.parse(block);
    } catch {
      continue;
    }
    const posting = findJobPosting(data);
    if (!posting) continue;
    let sections: Array<readonly [string, string]>;
    try {
      sections = JOB_POSTING_FIELDS.map(([key, label]) => [label, fieldText(posting[key])] as const).filter(
        ([, text]) => text,
      );
    } catch {
      continue;
    }
    const description = sections.find(([label]) => label === "Description")?.[1] ?? "";
    if (description.length >= 80) return sections.map(([label, text]) => `${label}: ${text}`).join("\n");
  }
  return null;
}

/** Cắt ở ranh giới dòng gần nhất để không đứt giữa câu. */
function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const line = cut.lastIndexOf("\n");
  return line > max * 0.6 ? cut.slice(0, line) : cut;
}

export type SourceText = { text: string; kind: "jobposting" | "page" };

/**
 * Chữ của trang để đưa cho AI. Ưu tiên dữ liệu JobPosting của trang (nếu có), rồi vùng `<main>` / `<article>`, rồi cả
 * trang. Chưa che thông tin liên hệ: bước đó do người gọi làm.
 */
export function extractSourceText(rawHtml: string, max = SOURCE_TEXT_MAX): SourceText {
  const html = rawHtml.length > SOURCE_HTML_MAX ? rawHtml.slice(0, SOURCE_HTML_MAX) : rawHtml;
  const posting = jobPostingText(html);
  if (posting) return { text: truncate(posting, max), kind: "jobposting" };
  const region = mainRegion(html);
  if (region) {
    const text = htmlToText(region, true);
    if (text.length >= 300) return { text: truncate(text, max), kind: "page" };
  }
  const strict = htmlToText(html, true);
  if (strict.length >= 300) return { text: truncate(strict, max), kind: "page" };
  return { text: truncate(htmlToText(html, false), max), kind: "page" };
}


/* ---------------- Làm sạch chữ của trang trước khi đưa cho AI ---------------- */

/**
 * Chuẩn hoá để các luật bên dưới không bị lách bằng ký tự lạ: dạng tương thích Unicode (＠ thành @, số toàn chiều rộng
 * thành số thường), bỏ ký tự vô hình (gạch nối mềm, ký tự rộng bằng không), gom các kiểu gạch ngang thành "-" và
 * mã `&commat;` thành "@".
 */
export function normalizeForScrub(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/&commat;/gi, "@")
    .replace(/[\p{Cf}\p{Co}]/gu, "")
    .replace(/[\u2010-\u2015\u2212\ufe58\ufe63]/g, "-");
}

// Nhãn của thông tin liên hệ / định danh: cả dòng có nhãn kèm dấu ":" hoặc "-" bị bỏ (không cố che từng định dạng số)
const CONTACT_LABEL =
  /(?:^|[\s(\[|])(?:liên\s*hệ|liên\s*lạc|contact|hotline|skype|telegram|viber|wechat|whatsapp|zalo|messenger|e-?mail|mail|sđt|sdt|tel|fax|phone|mobile|điện\s*thoại|di\s*động|địa\s*chỉ|address|mst|mã\s*số\s*thuế|tax\s*(?:code|id)|stk|số\s*tài\s*khoản|tài\s*khoản|chủ\s*tk|account(?:\s*(?:no|number))?|swift)\s*[:\-–]/i;
// Nhãn giấy tờ hoặc tài khoản đi kèm bất kỳ chữ số nào
const ID_LABEL =
  /(?:cmnd|cmtnd|cccd|căn\s*cước|hộ\s*chiếu|passport|mst|mã\s*số\s*thuế|tax\s*(?:code|id)|stk|số\s*tài\s*khoản|account\s*(?:no|number)|swift)/i;
// Chức danh lãnh đạo / người liên hệ đi kèm tên riêng
const ROLE_NAME =
  /(?:giám\s*đốc|tổng\s*giám\s*đốc|chủ\s*tịch|người\s*sáng\s*lập|founder|ceo|cfo|cto|hr\s*manager|trưởng\s*phòng\s*nhân\s*sự|người\s*đại\s*diện)[^\n:\-–]{0,20}[:\-–]\s*\p{Lu}/iu;
// Dãy chữ số có dấu ngăn: số điện thoại, tài khoản, mã số thuế... Từ 8 chữ số trở lên (kể cả khi ngăn cách bằng /, ., -, dấu cách)
const DIGIT_RUN = /\+?\d[\d\s().\-/]{6,}\d/g;
// Địa chỉ email viết lách: hr(at)congty(dot)vn, hr [at] congty.vn
const OBFUSCATED_AT = /[(\[{<]\s*(?:at|chấm|dot)\s*[)\]}>]/i;

/** Kính ngữ + tên riêng ("chị Lan", "Mr. Minh", "ông Nguyễn Văn An"). Trừ địa danh như Bà Rịa, Anh Quốc. */
export const HONORIFIC_NAME =
  /(?:^|[\s(])(?:[Ôô]ng|[Bb]à|[Aa]nh|[Cc]hị|Mr|Mrs|Ms|Miss|MR|MS)\.?\s+(?!Rịa\b|Quốc\b|Em\b)\p{Lu}\p{Ll}/u;

/** Có dãy chữ số (kể cả viết cách) dài từ 8 chữ số, giống số điện thoại, số tài khoản hay mã số thuế? */
export function hasLongDigitRun(line: string): boolean {
  // Ngày tháng (hạn nộp hồ sơ 31/12/2026) và khoảng năm (2020-2024) có đúng 8 chữ số nhưng không phải liên hệ: bỏ ra trước khi đếm
  const noDates = line
    .replace(/(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-]\d{4}(?!\d)/g, " ")
    .replace(/(?<!\d)(?:19|20)\d{2}\s*-\s*(?:19|20)\d{2}(?!\d)/g, " ");
  for (const m of noDates.matchAll(DIGIT_RUN)) if (m[0].replace(/\D/g, "").length >= 8) return true;
  return false;
}

/**
 * Dòng chữ của trang có dấu hiệu là thông tin liên hệ, định danh hay tên người? Người đọc trang là bên thứ ba nên bỏ cả
 * dòng thay vì cố che từng kiểu viết (số điện thoại, email, số giấy tờ có hàng chục cách viết). Tên riêng nhận ra theo kính
 * ngữ và chức danh, nên vẫn có thể sót: người đăng chỉ nên dán trang của chính công ty mình.
 */
export function isContactLine(rawLine: string): boolean {
  const line = normalizeForScrub(rawLine);
  if (/@/.test(line) || OBFUSCATED_AT.test(line)) return true;
  if (CONTACT_LABEL.test(line)) return true;
  if (hasLongDigitRun(line) || containsIdNumber(line)) return true;
  if (ID_LABEL.test(line) && /\d/.test(line)) return true;
  if (ROLE_NAME.test(line) || HONORIFIC_NAME.test(line)) return true;
  return false;
}
