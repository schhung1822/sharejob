/** Tin tuyển dụng do doanh nghiệp đăng: kiểm tra dữ liệu và cảnh báo nội dung - dùng chung cho server và client. */
import { z } from "zod";
import { formatNumber } from "@/lib/format";
import { BUSINESS_TYPES } from "@/lib/identity-id";
import { JOB_LEVELS, JOB_TYPES, type JobLevel } from "@/lib/jobboard";
import { richTextToPlain } from "@/lib/rich-text";

export const POSTING_STATUSES = ["PENDING", "PUBLISHED", "REJECTED", "CLOSED"] as const;
export type PostingStatus = (typeof POSTING_STATUSES)[number];
export const POSTING_STATUS_LABELS: Record<PostingStatus, string> = {
  PENDING: "Chờ duyệt",
  PUBLISHED: "Đang hiển thị",
  REJECTED: "Bị từ chối",
  CLOSED: "Đã đóng",
};

const httpUrl = (message: string) =>
  z
    .string()
    .trim()
    .max(300, "Đường dẫn quá dài.")
    .refine((v) => /^https?:\/\/[^\s/?#.]+\.[^\s]+$/i.test(v), message);

const optionalUrl = (message: string) => z.union([z.literal(""), httpUrl(message)]).default("");

/** Triệu đồng/tháng; ô để trống = null. */
const salary = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : Number(String(v).replace(",", "."))),
  z
    .number("Nhập số, đơn vị triệu đồng/tháng.")
    .positive("Mức lương phải lớn hơn 0.")
    .max(1000, "Nhập theo triệu đồng/tháng, ví dụ 15.")
    .nullable(),
);

export const TAX_CODE_MESSAGE =
  "Nhập mã số thuế doanh nghiệp: 10 số, hoặc 13 số nếu là đơn vị phụ thuộc. Mã số thuế cá nhân trùng số CCCD nên sharejob.vn không nhận.";

/** "0101234567", "0101234567 001", "0101234567-001" → "0101234567" hoặc "0101234567-001"; không phải mã doanh nghiệp → null. */
export function normalizeTaxCode(raw: string): string | null {
  if (!/^[\d\s.-]+$/.test(raw)) return null;
  const digits = raw.replace(/[\s.-]/g, "");
  if (/^\d{10}$/.test(digits)) return digits;
  if (/^\d{13}$/.test(digits)) return `${digits.slice(0, 10)}-${digits.slice(10)}`;
  return null;
}

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/, "Giá trị chưa hợp lệ.");
const longText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${formatNumber(max)} ký tự.`)
    .default("");

export const jobPostingInputSchema = z
  .object({
    companyName: z.string().trim().min(2, "Nhập tên công ty.").max(120, "Tối đa 120 ký tự."),
    companyWebsite: httpUrl("Dán đường dẫn website hoặc fanpage, bắt đầu bằng https://."),
    title: z.string().trim().min(5, "Tên vị trí cần ít nhất 5 ký tự.").max(120, "Tối đa 120 ký tự."),
    headcount: z.coerce.number().int().min(1, "Tuyển ít nhất 1 người.").max(1000, "Tối đa 1.000 người."),
    negotiable: z.boolean().default(false),
    salaryMin: salary,
    salaryMax: salary,
    fieldSlug: z.string().min(1, "Chọn ngành.").pipe(slug),
    provinceSlugs: z.array(slug).min(1, "Chọn ít nhất 1 nơi làm việc.").max(5, "Tối đa 5 nơi làm việc."),
    address: longText(200),
    level: z.enum(JOB_LEVELS, "Chọn cấp bậc."),
    type: z.enum(JOB_TYPES, "Chọn hình thức làm việc."),
    experienceYears: z.coerce.number().int().min(0).max(30, "Tối đa 30 năm."),
    requirements: longText(3000),
    description: longText(5000),
    benefits: longText(3000),
    workingTime: longText(160),
    skills: longText(300),
    sourceUrl: optionalUrl("Đường dẫn tin cũ phải bắt đầu bằng https://."),
    /** Người đăng đã dùng "AI viết nháp": tin hiện nhãn "Nội dung được hỗ trợ bởi AI" (Luật AI 134/2025). */
    aiAssisted: z.boolean().default(false),
    /** Câu hỏi sàng lọc cho ứng viên; nội dung được máy chủ kiểm tra thêm (`checkScreeningQuestion`). Ô trống bị bỏ. */
    screeningQuestions: z
      .array(z.string().trim().max(200, "Câu hỏi tối đa 200 ký tự."))
      .max(10)
      .default([])
      .transform((list) => [...new Set(list.filter(Boolean))]),
    /**
     * Mọi tin nhận hồ sơ qua sharejob.vn (cách ứng tuyển duy nhất từ 16/12/2026, không còn email hay đường dẫn nhận hồ sơ riêng):
     * người đăng cam kết xử lý hồ sơ ứng viên đúng quy định, khai mã số thuế và tên pháp lý để quản trị viên xác minh.
     */
    receiverDuty: z.boolean().default(false),
    /** Mã số thuế và tên pháp lý của doanh nghiệp (hoặc số CCCD của chủ hộ kinh doanh ở trang xác minh): bắt buộc. */
    taxCode: z.string().trim().max(20, TAX_CODE_MESSAGE).default(""),
    legalName: z.string().trim().max(160, "Tối đa 160 ký tự.").default(""),
    /** Hộ kinh doanh không có mã số thuế doanh nghiệp: xác minh bằng số CCCD của chủ hộ ở trang Xác minh doanh nghiệp. */
    businessType: z.enum(BUSINESS_TYPES).default("COMPANY"),
    confirmed: z.literal(true, "Bạn cần xác nhận trước khi gửi tin."),
    publicConsent: z.literal(true, "Bạn cần đồng ý hiển thị công khai thì tin mới đăng được."),
  })
  .superRefine((v, ctx) => {
    const household = v.businessType === "HOUSEHOLD";
    if (!household && v.taxCode && normalizeTaxCode(v.taxCode) === null)
      ctx.addIssue({ code: "custom", path: ["taxCode"], message: TAX_CODE_MESSAGE });
    if (!household && !v.taxCode)
      ctx.addIssue({
        code: "custom",
        path: ["taxCode"],
        message: "Nhập mã số thuế để sharejob.vn xác minh doanh nghiệp.",
      });
    if (v.legalName.length < 5)
      ctx.addIssue({
        code: "custom",
        path: ["legalName"],
        message: household
          ? "Nhập tên hộ kinh doanh theo giấy chứng nhận đăng ký."
          : "Nhập tên pháp lý của doanh nghiệp theo giấy đăng ký kinh doanh.",
      });
    if (!v.receiverDuty)
      ctx.addIssue({
        code: "custom",
        path: ["receiverDuty"],
        message: "Bạn cần xác nhận cam kết xử lý hồ sơ ứng viên thì mới đăng tin được.",
      });
    if (v.negotiable) return;
    if (v.salaryMin === null && v.salaryMax === null)
      ctx.addIssue({ code: "custom", path: ["salaryMin"], message: "Nhập mức lương hoặc chọn Thoả thuận." });
    if (v.salaryMin !== null && v.salaryMax !== null && v.salaryMin > v.salaryMax)
      ctx.addIssue({ code: "custom", path: ["salaryMax"], message: "Mức cao nhất phải từ mức thấp nhất trở lên." });
  });

export type JobPostingInput = z.infer<typeof jobPostingInputSchema>;

/** Số ký tự chữ của ô nội dung có định dạng: bỏ ký hiệu định dạng và đầu dòng danh sách, gộp khoảng trắng. */
export function descriptionLength(rich: string): number {
  return richTextToPlain(rich)
    .replace(/^(?:•|\d+\.)[ \t]+/gm, "")
    .replace(/\s+/g, " ")
    .trim().length;
}

/** Lời nhắc khi mô tả công việc ngắn hơn mức tối thiểu (Admin › Cài đặt › Tin tuyển dụng); null = đạt hoặc không bắt buộc. */
export function checkDescription(description: string, min: number): string | null {
  if (min <= 0) return null;
  const length = descriptionLength(description);
  if (length >= min) return null;
  return length === 0
    ? `Viết mô tả công việc (ít nhất ${formatNumber(min)} ký tự): công việc hằng ngày, phạm vi phụ trách.`
    : `Mô tả công việc cần ít nhất ${formatNumber(min)} ký tự, bạn mới viết ${formatNumber(length)}. Thêm vài ý về công việc hằng ngày.`;
}

/**
 * Kiểm tra dữ liệu form tin: schema chung, cộng thêm mô tả công việc tối thiểu theo cài đặt. Lỗi mô tả được gộp chung với
 * các lỗi khác để người dùng thấy hết một lượt thay vì sửa từng lỗi một.
 */
export function parsePostingInput(input: unknown, descriptionMin: number): JobPostingInput {
  const result = jobPostingInputSchema.safeParse(input);
  const rawDescription =
    typeof input === "object" && input !== null && "description" in input ? (input as { description: unknown }).description : "";
  const problem = checkDescription(
    result.success ? result.data.description : typeof rawDescription === "string" ? rawDescription.trim() : "",
    descriptionMin,
  );
  if (result.success && !problem) return result.data;
  const issues = result.success ? [] : [...result.error.issues];
  if (problem) issues.push({ code: "custom", path: ["description"], message: problem, input: undefined });
  throw new z.ZodError(issues);
}

/** Trạng thái các ô trên form (mọi ô số là chuỗi để người dùng gõ tự do). */
export type JobPostingForm = Omit<
  JobPostingInput,
  "headcount" | "experienceYears" | "salaryMin" | "salaryMax" | "confirmed" | "publicConsent"
> & {
  headcount: string;
  experienceYears: string;
  salaryMin: string;
  salaryMax: string;
  confirmed: boolean;
  publicConsent: boolean;
};

export const EMPTY_POSTING_FORM: JobPostingForm = {
  companyName: "",
  companyWebsite: "",
  title: "",
  headcount: "1",
  negotiable: false,
  salaryMin: "",
  salaryMax: "",
  fieldSlug: "",
  provinceSlugs: [],
  address: "",
  level: "junior",
  type: "full-time",
  experienceYears: "0",
  requirements: "",
  description: "",
  benefits: "",
  workingTime: "",
  skills: "",
  sourceUrl: "",
  aiAssisted: false,
  screeningQuestions: [],
  receiverDuty: false,
  taxCode: "",
  legalName: "",
  businessType: "COMPANY",
  confirmed: false,
  publicConsent: false,
};

/** Tách văn bản nhiều dòng thành danh sách gạch đầu dòng: bỏ ký hiệu đầu dòng, dòng trống và dòng trùng. */
export function splitLines(text: string, max = 40): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*+–]|\d{1,2}[.)])\s+/, "").trim())
    .filter(Boolean);
  return [...new Set(lines)].slice(0, max);
}

/** "n8n, Zapier; Make" → ["n8n", "Zapier", "Make"] */
export function splitSkills(text: string, max = 10): string[] {
  const items = text
    .split(/[,;\n]/)
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean);
  return [...new Set(items)].slice(0, max);
}

export type PostingWarning = { key: string; label: string; message: string };

const B = "(?<![\\p{L}\\p{N}])"; // ranh giới từ cho chữ tiếng Việt (\b chỉ hiểu chữ không dấu)
const E = "(?![\\p{L}\\p{N}])";
const re = (source: string) => new RegExp(source, "u");
/** "nam" / "nữ" đứng một mình; không tính "nam/nữ", "nam và nữ" (tuyển cả hai) hay tên địa danh. */
const ONE_GENDER = `(?:nam|nữ)${E}(?!\\s*(?:/|,|-|và|hoặc|hay|lẫn)\\s*(?:nam|nữ))(?!\\s+(?:định|từ liêm|bộ))`;

const RULES: Array<PostingWarning & { patterns: RegExp[] }> = [
  {
    key: "gender",
    label: "Giới tính",
    message: "Tin đang yêu cầu giới tính. Pháp luật lao động không cho phân biệt giới tính khi tuyển dụng.",
    patterns: [
      re(`${B}(?:tuyển|chỉ nhận|yêu cầu|ưu tiên|cần)\\s+(?:\\d+\\s+)?(?:(?:bạn|ứng viên|nhân viên)\\s+)?${ONE_GENDER}`),
      re(`${B}giới tính\\s*:?\\s*${ONE_GENDER}`),
    ],
  },
  {
    key: "age",
    label: "Độ tuổi",
    message: "Tin đang giới hạn độ tuổi. Hãy mô tả kỹ năng, kinh nghiệm cần có thay cho tuổi.",
    patterns: [
      re(`${B}tuổi\\s*:?\\s*(?:từ\\s+)?(?!18)\\d{2}${E}`),
      re(`\\d{2}\\s*(?:-|–|đến)\\s*\\d{2}\\s*tuổi`),
      re(`${B}(?:dưới|không quá|tối đa|trên|từ)\\s+(?!18)\\d{2}\\s*tuổi`),
    ],
  },
  {
    key: "hometown",
    label: "Quê quán",
    message: "Tin đang xét quê quán hoặc hộ khẩu của ứng viên.",
    patterns: [
      re(`${B}(?:quê quán|hộ khẩu)${E}`),
      re(`${B}không (?:nhận|tuyển) (?:người|ứng viên) (?:quê|miền|tỉnh)${E}`),
    ],
  },
  {
    key: "appearance",
    label: "Ngoại hình",
    message: "Tin đang yêu cầu ngoại hình, chiều cao hoặc cân nặng.",
    patterns: [re(`${B}(?:ngoại hình|ưa nhìn|chiều cao|cân nặng)${E}`), re(`${B}cao\\s+(?:từ|trên)\\s+1\\s*m`)],
  },
  {
    key: "family",
    label: "Hôn nhân, thai sản",
    message: "Tin đang xét tình trạng hôn nhân hoặc kế hoạch sinh con.",
    patterns: [
      re(`${B}(?:độc thân|chưa lập gia đình|chưa kết hôn|chưa có con)${E}`),
      re(`${B}không (?:mang thai|có thai|sinh con)${E}`),
    ],
  },
  {
    key: "belief",
    label: "Dân tộc, tôn giáo",
    message: "Tin đang xét dân tộc hoặc tôn giáo.",
    patterns: [re(`${B}dân tộc kinh${E}`), re(`${B}không theo (?:đạo|tôn giáo)${E}`)],
  },
  {
    key: "contact",
    label: "Thông tin liên hệ",
    message:
      "Nội dung tin có email, số điện thoại hoặc người liên hệ. Ứng viên nộp hồ sơ ngay trên sharejob.vn nên không cần ghi liên hệ trong mô tả, và đừng đưa thông tin cá nhân của người khác vào tin.",
    patterns: [
      re(`[a-z0-9._%+-]+\\s*(?:@|\\(at\\)|\\[at\\])\\s*[a-z0-9.-]+\\.[a-z]{2,}`),
      re(`(?<!\\d)(?:\\+?84|0)(?:[\\s.-]?\\d){8,10}(?!\\d)`),
      re(`(?:zalo\\.me|fb\\.com|facebook\\.com|t\\.me)/`),
      re(`${B}liên hệ\\s*:?\\s*(?:anh|chị|mr\\.?|ms\\.?|mrs\\.?)\\s+\\p{L}`),
    ],
  },
  {
    key: "fee",
    label: "Thu tiền ứng viên",
    message:
      "Tin nhắc tới việc ứng viên phải đóng tiền hoặc đặt cọc. sharejob.vn không cho phép thu phí người tìm việc.",
    patterns: [
      re(
        `${B}(?:đặt cọc|tiền cọc|nộp phí|đóng phí|phí hồ sơ|phí đào tạo|phí giữ chỗ|phí đồng phục|tiền đồng phục)${E}`,
      ),
      re(`${B}(?:đóng|nộp) tiền (?:đồng phục|đào tạo|hồ sơ|cọc|giữ chỗ)${E}`),
    ],
  },
  {
    key: "disability",
    label: "Khuyết tật",
    message: "Tin đang loại người khuyết tật. Hãy mô tả yêu cầu của công việc thay vì tình trạng cơ thể.",
    patterns: [re(`${B}không (?:(?:nhận|tuyển) )?(?:người )?(?:khuyết tật|dị tật)${E}`)],
  },
];

const SENIOR_LEVELS: JobLevel[] = ["senior", "lead", "manager"];
const ENTRY_LEVELS: JobLevel[] = ["intern", "fresher"];

/** Ngưỡng cảnh báo cấp bậc lệch lương / kinh nghiệm (Admin › Cài đặt › Tin tuyển dụng). */
export type LevelThresholds = {
  /** Triệu đồng/tháng: cấp cao mà lương trần thấp hơn mức này thì cảnh báo */
  seniorMinSalary: number;
  /** Triệu đồng/tháng: thực tập sinh mà lương sàn cao hơn mức này thì cảnh báo */
  internMaxSalary: number;
  /** Năm: thực tập sinh, mới tốt nghiệp mà yêu cầu nhiều kinh nghiệm hơn mức này thì cảnh báo */
  entryMaxExperience: number;
  /** Năm: cấp cao mà yêu cầu ít kinh nghiệm hơn mức này thì cảnh báo */
  seniorMinExperience: number;
};
export const DEFAULT_LEVEL_THRESHOLDS: LevelThresholds = {
  seniorMinSalary: 8,
  internMaxSalary: 20,
  entryMaxExperience: 1,
  seniorMinExperience: 1,
};

/** Cảnh báo cho người đăng và người duyệt. Chỉ cảnh báo, không tự chặn hay tự từ chối. */
export function findPostingWarnings(
  posting: {
    title: string;
    requirements: string;
    description: string;
    benefits: string;
    level?: string;
    salaryMin?: number | null;
    salaryMax?: number | null;
    experienceYears?: number | null;
  },
  thresholds: LevelThresholds = DEFAULT_LEVEL_THRESHOLDS,
): PostingWarning[] {
  // Dò trên chữ trơn: dấu **đậm** chen giữa các từ không được làm hụt cụm từ cần bắt
  const text = [
    posting.title,
    richTextToPlain(posting.requirements),
    richTextToPlain(posting.description),
    richTextToPlain(posting.benefits),
  ]
    .join("\n")
    .normalize("NFC")
    .toLowerCase();
  const found: PostingWarning[] = RULES.filter((r) => r.patterns.some((p) => p.test(text))).map(
    ({ key, label, message }) => ({ key, label, message }),
  );
  const top = posting.salaryMax ?? posting.salaryMin ?? null;
  if (
    top !== null &&
    posting.level &&
    SENIOR_LEVELS.includes(posting.level as JobLevel) &&
    top < thresholds.seniorMinSalary
  )
    found.push({
      key: "salary-low",
      label: "Lương so với cấp bậc",
      message: "Mức lương thấp so với cấp bậc đã chọn - bạn kiểm tra lại đơn vị (triệu đồng/tháng).",
    });
  if (posting.level === "intern" && (posting.salaryMin ?? 0) > thresholds.internMaxSalary)
    found.push({
      key: "salary-high",
      label: "Lương so với cấp bậc",
      message: "Mức lương cao bất thường cho thực tập sinh - bạn kiểm tra lại.",
    });
  const years = posting.experienceYears;
  if (typeof years === "number" && posting.level) {
    const level = posting.level as JobLevel;
    const tooMuch = ENTRY_LEVELS.includes(level) && years > thresholds.entryMaxExperience;
    const tooLittle = SENIOR_LEVELS.includes(level) && years < thresholds.seniorMinExperience;
    if (tooMuch || tooLittle)
      found.push({
        key: "experience-level",
        label: "Kinh nghiệm so với cấp bậc",
        message: tooMuch
          ? "Vị trí cho thực tập sinh hoặc người mới tốt nghiệp nhưng yêu cầu nhiều năm kinh nghiệm."
          : "Cấp bậc cao nhưng gần như không yêu cầu kinh nghiệm - bạn kiểm tra lại cấp bậc.",
      });
  }
  return found;
}

/** "21.0285, 105.8542" → toạ độ trong phạm vi đất liền Việt Nam; chuỗi rỗng → null; sai → undefined. */
export function parseCoordinates(text: string): { lat: number; lng: number } | null | undefined {
  const raw = text.trim();
  if (!raw) return null;
  const m = raw.match(/^(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return undefined;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110 ? { lat, lng } : undefined;
}

/** Số liệu trang tổng quan doanh nghiệp. Tin đang hiển thị nhưng quá hạn tính là đã kết thúc. */
export function summarizePostings(
  postings: ReadonlyArray<{ id: string; status: PostingStatus; deadline: Date | null }>,
  applications: ReadonlyMap<string, { total: number; fresh: number }>,
  now: Date,
) {
  const out = { live: 0, pending: 0, rejected: 0, ended: 0, applications: 0, fresh: 0 };
  for (const p of postings) {
    if (p.status === "PENDING") out.pending++;
    else if (p.status === "REJECTED") out.rejected++;
    else if (p.status === "CLOSED" || (p.deadline !== null && p.deadline < now)) out.ended++;
    else out.live++;
    const a = applications.get(p.id);
    if (a) {
      out.applications += a.total;
      out.fresh += a.fresh;
    }
  }
  return out;
}
