import { z } from "zod";
import { BRIEF_MAX } from "@/lib/headhunt";
import { checkStatusNote } from "@/lib/job-application";
import { findPersonalTopic } from "@/lib/hiring";
import { benefitsStated, keepLine, plain } from "@/lib/job-draft";
import { normalizeForScrub } from "@/lib/job-source";

/**
 * "AI viết nháp" ghi chú tuyển cho cộng tác viên (phần thuần): lọc đầu ra của AI. Đầu vào của AI chỉ là nội dung tin tuyển
 * dụng ĐÃ ĐĂNG CÔNG KHAI (bỏ tên công ty, dòng có liên hệ). Không có dữ liệu ứng viên hay cộng tác viên.
 * Bản nháp chỉ đổ vào ô ghi chú; quản trị viên đọc, sửa rồi tự bấm Lưu.
 */

/** Văn bản phải đã công bố từ bản nói về việc gửi nội dung tin đã đăng cho AI để viết ghi chú tuyển. */
export const BRIEF_MIN_DOC_VERSIONS = [
  ["PRIVACY", "2.7.0"],
  ["TERMS", "2.6.0"],
  ["AI_NOTICE", "1.4.0"],
] as const;
/** Trần nội dung tin đưa cho AI. */
export const BRIEF_SOURCE_MAX = 9000;

const list = (max: number) =>
  z
    .unknown()
    .optional()
    .transform((v) =>
      (Array.isArray(v) ? v : [])
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 220))
        .filter(Boolean)
        .slice(0, max),
    );

export const jobBriefOutputSchema = z
  .object({ mustHave: list(5), niceToHave: list(4), whereToLook: list(4), askCandidate: list(5), pitch: list(4) })
  .refine((o) => o.mustHave.length > 0, "Thiếu tiêu chí quan trọng nhất");
export type JobBriefOutput = z.infer<typeof jobBriefOutputSchema>;

const SECTIONS: { key: keyof JobBriefOutput; title: string }[] = [
  { key: "mustHave", title: "Tiêu chí quan trọng nhất" },
  { key: "niceToHave", title: "Có thì tốt" },
  { key: "whereToLook", title: "Tìm ở đâu" },
  { key: "askCandidate", title: "Nên hỏi ứng viên" },
  { key: "pitch", title: "Điểm để giới thiệu" },
];

// Lời khen, mức tiền: chỉ giữ khi tin có nêu đúng chữ đó
const CLAIMS =
  /hàng đầu|lớn nhất|tốt nhất|quốc tế|uy tín|đa quốc gia|chuyên nghiệp|năng động|ổn định|hấp dẫn|cạnh tranh|triệu|nghìn đồng|tỷ đồng|tỉ đồng/g;
// Con số đi kèm đơn vị: "2 năm kinh nghiệm" trong tin không mở khoá "thưởng 2 tháng lương"
const QUANTITY = /(\d+)\s*\+?\s*(năm|tháng|tuần|ngày|giờ|buổi|người|triệu|nghìn|tỷ|tỉ|lần|%)/g;
const ID_PAPERS = /cccd|cmnd|căn cước|chứng minh nhân dân|hộ chiếu|giấy tờ tu[ỳỳ]|giấy tờ tùy/i;
/** Họ phổ biến + ít nhất hai chữ viết hoa: tên người viết không kèm kính ngữ. */
const PERSON_NAME =
  /(?<!\p{L})(?!Hồ Chí Minh)(?:Nguyễn|Trần|Lê|Phạm|Hoàng|Huỳnh|Phan|Vũ|Võ|Đặng|Bùi|Đỗ|Hồ|Ngô|Dương|Lý)(?:\s+\p{Lu}\p{Ll}*){2,}/u;
// "đang làm ở FPT", "công ty Viettel": tên riêng đứng sau từ chỉ nơi làm việc
const WORKPLACE = /(?<!\p{L})(?:ở|tại|của|từ|sang|công ty|tập đoàn|ngân hàng)\s+(\p{Lu}[\p{L}\d]*)/gu;

const quantities = (s: string) => [...s.toLowerCase().matchAll(QUANTITY)].map((m) => `${m[1]} ${m[2]}`);

/** Dòng chỉ nêu dữ kiện có trong tin, không hỏi chuyện riêng tư hay giấy tờ, không nêu tên người hay công ty lạ. */
function grounded(line: string, source: string, stated: ReadonlySet<string>): boolean {
  const lower = source.toLowerCase();
  if (!benefitsStated(line, source)) return false;
  if ((line.toLowerCase().match(CLAIMS) ?? []).some((c) => !lower.includes(c))) return false;
  if (quantities(line).some((q) => !stated.has(q))) return false;
  if (ID_PAPERS.test(line) || PERSON_NAME.test(line) || findPersonalTopic(line) !== null) return false;
  return [...line.matchAll(WORKPLACE)].every((m) => source.includes(m[1]!));
}

/**
 * Ghép ghi chú dạng chữ thường. Dòng có con số, quyền lợi, lời khen hay tên công ty không nằm trong tin, có liên hệ, đường
 * dẫn, tên người, câu hỏi riêng tư hay nội dung không được phép (thu tiền, phân biệt đối xử) bị bỏ, để bản nháp luôn lưu
 * được. Đây là lưới chặn theo mẫu, không kín: người duyệt vẫn phải đọc lại.
 */
export function assembleBrief(output: JobBriefOutput, rawSource: string): string {
  const source = rawSource.normalize("NFC");
  const known = new Set(source.match(/\d+/g) ?? []);
  const stated = new Set(quantities(source));
  const blocks = SECTIONS.map(({ key, title }) => {
    const lines = output[key]
      .map(plain)
      .filter((l) => l && keepLine(l, known) && checkStatusNote(l) === null && grounded(l, source, stated));
    return lines.length ? `${title}:\n${lines.map((l) => `- ${l}`).join("\n")}` : "";
  }).filter(Boolean);
  // Cắt theo khối để không đứt giữa câu
  while (blocks.length > 1 && blocks.join("\n\n").length > BRIEF_MAX) blocks.pop();
  return blocks.join("\n\n").slice(0, BRIEF_MAX);
}

const LEGAL_WORDS =
  /(?<![\p{L}\p{N}])(?:công ty|tổng công ty|tập đoàn|chi nhánh|hộ kinh doanh|doanh nghiệp tư nhân|cổ phần|cp|tnhh|mtv|một thành viên|hai thành viên|jsc|corp|corporation|co|ltd|inc|company|group)(?![\p{L}\p{N}])\.?/giu;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const foldGlued = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Các cách gọi một công ty: nguyên văn, bỏ chữ chỉ loại hình, phần trong ngoặc. */
function companyNames(company: string): string[] {
  const full = normalizeForScrub(company).replace(/\s+/g, " ").trim();
  const strip = (s: string) => s.replace(LEGAL_WORDS, " ").replace(/[,()]/g, " ").replace(/\s+/g, " ").trim();
  const inside = [...full.matchAll(/\(([^)]+)\)/g)].map((m) => strip(m[1]!));
  const names = [full, strip(full), strip(full.replace(/\([^)]*\)/g, " ")), ...inside];
  return [...new Set(names)].filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
}

/**
 * Bỏ tên công ty khỏi nội dung tin trước khi gửi AI: không phân biệt hoa thường, dạng Unicode hay số dấu cách; gồm cả tên
 * gọi tắt và tên miền ghép từ tên. Tên rất ngắn (tới 3 ký tự, như "An") chỉ bỏ khi viết đúng hoa thường, để không xoá
 * nhầm chữ thường gặp.
 */
export function dropCompanyName(text: string, company: string): string {
  let out = normalizeForScrub(text);
  const names = companyNames(company);
  const glued = names.map(foldGlued).filter((n) => n.length >= 4);
  out = out.replace(/(?<![\w@.-])[\w-]+(?:\.[\w-]+)+/g, (host) =>
    glued.some((n) => foldGlued(host).includes(n)) ? "công ty" : host,
  );
  for (const name of names) {
    const body = name.split(" ").map(escape).join("\\s+");
    out = out.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, name.length <= 3 ? "gu" : "giu"),
      "công ty",
    );
  }
  return out;
}

/** Bỏ dòng có tên người viết không kèm kính ngữ (`scrubSourceText` chỉ bắt "chị Lan", "Mr. Minh", "Giám đốc: ..."). */
export const dropPersonLines = (text: string) =>
  text
    .split("\n")
    .filter((l) => !PERSON_NAME.test(l))
    .join("\n");

/** Tên vị trí hay viết "Trợ lý Giám đốc - Hà Nội": đổi dấu ngăn để bước lọc liên hệ không tưởng là "chức danh: tên". */
export const titleForScrub = (title: string) => normalizeForScrub(title).replace(/\s+[:-]\s+|:\s+/g, ", ");
