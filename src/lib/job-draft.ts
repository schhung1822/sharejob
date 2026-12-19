import { z } from "zod";
import { findPostingWarnings } from "@/lib/job-posting";
import { JOB_LEVELS, JOB_TYPES } from "@/lib/jobboard";
import { containsIdNumber, ID_NUMBER_MESSAGE } from "@/lib/sensitive-id";

/**
 * "AI viết nháp" nội dung tin tuyển dụng: kiểm tra đầu vào và lọc đầu ra (phần thuần, dùng được ở cả hai phía).
 * Đầu vào chỉ là thông tin về CÔNG VIỆC người đăng tự nhập; không có dữ liệu ứng viên.
 * Đầu ra là bản nháp để người đăng đọc lại và sửa, được lọc để không thêm con số, liên hệ, quyền lợi hay yêu cầu
 * phân biệt đối xử mà người đăng không nhập.
 */

export const DRAFT_NOTES_MAX = 2000;
/** Chính sách bảo mật phải đã công bố từ bản nói về việc viết nháp thì nút mới mở. */
export const DRAFT_MIN_DOC_VERSION = "2.1.0";

// Đường dẫn có http/www, hoặc tên miền trần (bit.ly/abc, congty.vn). Không bắt phần sau "@" của email
// (việc che chung lo) hay tên công nghệ như Node.js, ASP.NET
const LINK =
  /\b(?:https?:\/\/|www\.)\S+|(?<![@\w.-])[\w-]+(?:\.[\w-]+)*\.(?:(?:com|vn)\b(?:\/\S*)?|(?:ly|org|me|info|co|io)\/\S+)/gi;

/** Bỏ mọi đường dẫn khỏi chữ người đăng trước khi gửi AI (việc che chung chỉ che link mạng xã hội). */
export const stripLinks = (text: string) => text.replace(LINK, "[liên kết]");

export const jobDraftInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Nhập tên vị trí trước (ít nhất 5 ký tự).")
    .max(120)
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE),
  fieldSlug: z.string().max(80).default(""),
  level: z.enum(JOB_LEVELS),
  type: z.enum(JOB_TYPES),
  provinceSlugs: z.array(z.string().max(80)).max(5).default([]),
  experienceYears: z.string().max(3).default(""),
  notes: z
    .string()
    .max(DRAFT_NOTES_MAX, `Ý chính tối đa ${DRAFT_NOTES_MAX} ký tự.`)
    .default("")
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE),
});
export type JobDraftInput = z.input<typeof jobDraftInputSchema>;

const list = (max: number) =>
  z
    .unknown()
    .optional()
    .transform((v) =>
      (Array.isArray(v) ? v : [])
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.replace(/\s+/g, " ").trim().slice(0, 300))
        .filter(Boolean)
        .slice(0, max),
    );

export const jobDraftOutputSchema = z
  .object({
    intro: z
      .unknown()
      .optional()
      .transform((v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 600) : "")),
    duties: list(10),
    requirements: list(10),
    benefits: list(8),
  })
  .refine((o) => o.duties.length > 0 || o.requirements.length > 0, "Thiếu nội dung công việc và yêu cầu");
export type JobDraftOutput = z.infer<typeof jobDraftOutputSchema>;

export type JobDraft = { description: string; requirements: string; benefits: string };

// Từ chỉ một quyền lợi cụ thể. Không dùng "hỗ trợ", "lương": mô tả công việc cũng hay có ("hỗ trợ khách hàng")
const BENEFIT_TERMS =
  /thưởng|bảo hiểm|phụ cấp|nghỉ phép|du lịch|đào tạo|thăng tiến|ăn trưa|bữa ăn|xe đưa|xe công ty|laptop|cổ phần|lương tháng|lương (?:cạnh tranh|hấp dẫn|cao)|thu nhập|nhà ở|đi lại|xăng xe|khám sức kho[ẻỏ]/g;
const termsIn = (s: string) => s.toLowerCase().match(BENEFIT_TERMS) ?? [];
// Câu hứa quyền lợi lẫn trong đoạn mở đầu, công việc hay yêu cầu. Hẹp hơn danh sách trên để không bỏ nhầm việc
// như "tính lương tháng", "đào tạo nhân viên mới"
const PROMISE =
  /được (?:hưởng|đóng|cấp|đào tạo|thưởng|tham gia bảo hiểm)|thu nhập (?:hấp dẫn|cạnh tranh|cao|lên|từ)|lương (?:cạnh tranh|hấp dẫn|cao|thưởng)|thưởng (?:quý|tết|cuối năm|hấp dẫn)/g;

/** Ý chính bỏ các mệnh đề phủ định: "không có bảo hiểm" không được mở khoá câu về bảo hiểm. */
const affirmed = (notes: string) =>
  notes
    .toLowerCase()
    .split(/[.,;\n]+/)
    .filter((clause) => !/(?:^|\s)(?:không|chưa)(?:\s|$)/.test(clause))
    .join("\n");

const numbersIn = (s: string) => s.match(/\d+/g) ?? [];

/** Một dòng được giữ khi: không có con số lạ, không có liên hệ hay đường dẫn, không dính cảnh báo phân biệt / thu phí. */
function keepLine(line: string, known: ReadonlySet<string>): boolean {
  if (numbersIn(line).some((n) => !known.has(n))) return false;
  if (/\[(?:email|số điện thoại|liên kết(?: cá nhân)?|số giấy tờ|người liên hệ)\]/i.test(line)) return false;
  if (stripLinks(line) !== line) return false;
  return findPostingWarnings({ title: "", description: line, requirements: "", benefits: "" }).length === 0;
}

/** Ký hiệu định dạng trong câu chữ của AI được bỏ đi: cấu trúc do mã này dựng (xem `@/lib/rich-text`). */
const plain = (s: string) => s.replace(/[*\\]/g, "").replace(/^(?:#{1,6}|[-•+]|\d+[.)])\s+/, "").trim();

const bullets = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");

export function assembleDraft(output: JobDraftOutput, source: { title: string; notes: string; experienceYears: string }): JobDraft {
  const known = new Set(numbersIn(`${source.title} ${source.notes} ${source.experienceYears}`));
  const notes = affirmed(source.notes);
  const clean = (lines: string[]) => lines.map(plain).filter((l) => l && keepLine(l, known));
  const noNewPromise = (l: string) => (l.toLowerCase().match(PROMISE) ?? []).every((p) => notes.includes(p));
  // Quyền lợi là lời hứa của doanh nghiệp: mỗi dòng chỉ được giữ khi mọi quyền lợi nó nêu đã có trong ý chính
  const benefits = clean(output.benefits).filter((line) => {
    const terms = termsIn(line);
    return terms.length > 0 && terms.every((t) => notes.includes(t));
  });
  const intro = clean([output.intro]).filter(noNewPromise).join("");
  return {
    description: [intro, bullets(clean(output.duties).filter(noNewPromise))].filter(Boolean).join("\n\n"),
    requirements: bullets(clean(output.requirements).filter(noNewPromise)),
    benefits: bullets(benefits),
  };
}
