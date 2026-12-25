import { z } from "zod";
import { SIZE_VALUES } from "@/lib/employer-verify";
import { formatNumber } from "@/lib/format";
import { findPostingWarnings, type PostingWarning } from "@/lib/job-posting";
import { richTextToPlain } from "@/lib/rich-text";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";

/**
 * Trang giới thiệu công ty (`/cong-ty/<slug>`) do doanh nghiệp tự soạn, quản trị viên duyệt. Phần thuần: khuôn nội dung,
 * điều kiện gửi duyệt, câu đồng ý. Mọi trường ở đây là để HIỂN THỊ CÔNG KHAI và do người đăng nhập riêng cho trang này;
 * không lấy lại mã số thuế, tên pháp lý, địa chỉ trụ sở hay người liên hệ của hồ sơ xác minh (đã hứa không công khai).
 */

export const COMPANY_PAGE_STATUSES = ["DRAFT", "PENDING", "PUBLISHED", "REJECTED"] as const;
export type CompanyPageStatus = (typeof COMPANY_PAGE_STATUSES)[number];
export const COMPANY_PAGE_STATUS_LABELS: Record<CompanyPageStatus, string> = {
  DRAFT: "Đang soạn",
  PENDING: "Chờ duyệt",
  PUBLISHED: "Đã duyệt",
  REJECTED: "Cần sửa",
};
export const COMPANY_PAGE_STATUS_TONES = {
  DRAFT: "neutral",
  PENDING: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
} as const satisfies Record<CompanyPageStatus, string>;

/** Bản Điều khoản / Chính sách bảo mật tối thiểu (đã công bố) để nhận trang gửi duyệt: hai bản đầu tiên nêu trang này. */
export const COMPANY_PAGE_MIN_TERMS_VERSION = "2.7.0";
export const COMPANY_PAGE_MIN_PRIVACY_VERSION = "2.8.0";

// ---- Danh sách chọn --------------------------------------------------------------------------------------------------

export const PERK_TYPES = [
  "salary",
  "insurance",
  "leave",
  "training",
  "growth",
  "flexible",
  "meal",
  "health",
  "team",
  "equipment",
  "transport",
  "family",
  "other",
] as const;
export type PerkType = (typeof PERK_TYPES)[number];
export const PERK_LABELS: Record<PerkType, string> = {
  salary: "Lương thưởng",
  insurance: "Bảo hiểm",
  leave: "Nghỉ phép",
  training: "Đào tạo",
  growth: "Lộ trình thăng tiến",
  flexible: "Làm việc linh hoạt",
  meal: "Ăn uống",
  health: "Chăm sóc sức khoẻ",
  team: "Hoạt động tập thể",
  equipment: "Thiết bị làm việc",
  transport: "Đi lại",
  family: "Hỗ trợ gia đình",
  other: "Phúc lợi khác",
};

export const WORK_MODELS = ["office", "hybrid", "remote", "varies"] as const;
export type WorkModel = (typeof WORK_MODELS)[number];
export const WORK_MODEL_LABELS: Record<WorkModel, string> = {
  office: "Làm tại văn phòng",
  hybrid: "Kết hợp văn phòng và từ xa",
  remote: "Làm từ xa",
  varies: "Tuỳ vị trí",
};

/** Mạng xã hội: chỉ nhận đúng tên miền của mạng đó để người xem không bị dẫn sang trang lạ dưới biểu tượng quen. */
export const SOCIALS = [
  { key: "facebook", label: "Facebook", hosts: ["facebook.com", "fb.com"] },
  { key: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"] },
  { key: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  { key: "tiktok", label: "TikTok", hosts: ["tiktok.com"] },
] as const;
export type SocialKey = (typeof SOCIALS)[number]["key"];

export const LIMITS = {
  tagline: 140,
  about: 5000,
  culture: 5000,
  values: 6,
  perks: 12,
  steps: 6,
  pairTitle: 60,
  pairText: 240,
  caption: 120,
  /** Trần cứng của số ảnh; số cho phép thật lấy từ Admin › Cài đặt › Tin tuyển dụng */
  photos: 20,
} as const;

// ---- Khuôn nội dung --------------------------------------------------------------------------------------------------

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${formatNumber(max)} ký tự.`)
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE)
    .default("");

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/, "Giá trị chưa hợp lệ.");
const imageId = z.string().regex(/^[a-z0-9]{10,40}$/, "Ảnh không hợp lệ.");

/** "congty.vn" → "https://congty.vn"; chỉ nhận http(s) và tên miền thật. */
function toUrl(raw: string): URL | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || !/^[^.]+(\.[^.]+)+$/.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

const link = (message: string, hosts?: readonly string[]) =>
  z
    .string()
    .trim()
    .max(300, "Đường dẫn quá dài.")
    .default("")
    .transform((v, ctx) => {
      if (!v) return "";
      const url = toUrl(v);
      const ok = url && (!hosts || hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`)));
      if (!ok) {
        ctx.addIssue({ code: "custom", message });
        return "";
      }
      return url.toString();
    });

const pairs = (max: number) =>
  z
    .array(z.object({ title: text(LIMITS.pairTitle), text: text(LIMITS.pairText) }))
    .max(max, `Tối đa ${max} mục.`)
    .default([])
    .superRefine((list, ctx) =>
      list.forEach((p, i) => {
        if (!p.title && p.text) ctx.addIssue({ code: "custom", path: [i, "title"], message: "Nhập tên mục này." });
      }),
    )
    // Dòng để trống hoàn toàn thì bỏ, không báo lỗi
    .transform((list) => list.filter((p) => p.title));

export const companyContentSchema = z.object({
  tagline: text(LIMITS.tagline),
  about: text(LIMITS.about),
  culture: text(LIMITS.culture),
  values: pairs(LIMITS.values),
  perks: z
    .array(z.object({ type: z.enum(PERK_TYPES), text: text(LIMITS.pairText) }))
    .max(LIMITS.perks, `Tối đa ${LIMITS.perks} phúc lợi.`)
    .default([]),
  steps: pairs(LIMITS.steps),
  sizeBand: z.union([z.literal(""), z.enum(SIZE_VALUES)]).default(""),
  foundedYear: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z
      .number("Nhập năm bằng số, ví dụ 2015.")
      .int("Nhập năm bằng số, ví dụ 2015.")
      .min(1800, "Năm thành lập chưa đúng.")
      .refine((y) => y <= new Date().getFullYear(), "Năm thành lập chưa đúng.")
      .nullable(),
  ),
  fieldSlug: z.union([z.literal(""), slug]).default(""),
  provinceSlugs: z.array(slug).max(5, "Tối đa 5 nơi.").default([]),
  office: text(200),
  workingTime: text(160),
  workModel: z.union([z.literal(""), z.enum(WORK_MODELS)]).default(""),
  website: link("Đường dẫn website chưa đúng, ví dụ https://congty.vn."),
  facebook: link("Dán đường dẫn trang Facebook của công ty.", SOCIALS[0].hosts),
  linkedin: link("Dán đường dẫn trang LinkedIn của công ty.", SOCIALS[1].hosts),
  youtube: link("Dán đường dẫn kênh YouTube của công ty.", SOCIALS[2].hosts),
  tiktok: link("Dán đường dẫn kênh TikTok của công ty.", SOCIALS[3].hosts),
  logoId: imageId.nullable().default(null),
  coverId: imageId.nullable().default(null),
  photos: z
    .array(z.object({ id: imageId, caption: text(LIMITS.caption) }))
    .max(LIMITS.photos, `Tối đa ${LIMITS.photos} ảnh.`)
    .default([]),
});

export type CompanyContent = z.output<typeof companyContentSchema>;
/** Trạng thái form: năm thành lập là chuỗi vì người dùng đang gõ dở. */
export type CompanyForm = Omit<CompanyContent, "foundedYear"> & { foundedYear: string };

export const EMPTY_COMPANY_CONTENT: CompanyContent = companyContentSchema.parse({});

/** Đọc nội dung đã lưu; dữ liệu hỏng hoặc theo khuôn cũ không đọc được thì trả null (trang quay về bản chỉ có tin). */
export function readCompanyContent(json: unknown): CompanyContent | null {
  const parsed = companyContentSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

export const toCompanyForm = (c: CompanyContent): CompanyForm => ({
  ...c,
  foundedYear: c.foundedYear === null ? "" : String(c.foundedYear),
});

/** Mã mọi ảnh mà một bản nội dung đang dùng. */
export function imageIdsOf(content: CompanyContent | null): string[] {
  if (!content) return [];
  return [content.logoId, content.coverId, ...content.photos.map((p) => p.id)].filter((id): id is string => !!id);
}

/** Bản nội dung không còn một ảnh (gỡ theo yêu cầu của người trong ảnh, hoặc ảnh vi phạm). */
export function withoutImage(c: CompanyContent, id: string): CompanyContent {
  return {
    ...c,
    logoId: c.logoId === id ? null : c.logoId,
    coverId: c.coverId === id ? null : c.coverId,
    photos: c.photos.filter((p) => p.id !== id),
  };
}

// ---- Gửi duyệt -------------------------------------------------------------------------------------------------------

const aboutLength = (about: string) => richTextToPlain(about).replace(/\s+/g, " ").trim().length;

/** Lỗi theo ô khi bản nội dung chưa đủ để gửi duyệt; rỗng là đủ. Bản nháp không cần qua bước này. */
export function submitProblems(c: CompanyContent, aboutMin: number): Record<string, string> {
  const out: Record<string, string> = {};
  const length = aboutLength(c.about);
  if (!length) out.about = "Viết vài dòng giới thiệu công ty.";
  else if (length < aboutMin)
    out.about = `Phần giới thiệu cần ít nhất ${formatNumber(aboutMin)} ký tự (hiện có ${formatNumber(length)}).`;
  if (!c.fieldSlug) out.fieldSlug = "Chọn lĩnh vực hoạt động.";
  if (!c.sizeBand) out.sizeBand = "Chọn quy mô.";
  return out;
}

/** Các phần nên có, để người đăng biết trang còn thiếu gì. Không phần nào ngoài `required` là bắt buộc. */
export function completeness(
  c: CompanyForm,
  aboutMin: number,
): Array<{ label: string; done: boolean; required?: boolean }> {
  return [
    { label: "Lời giới thiệu", done: aboutLength(c.about) >= Math.max(1, aboutMin), required: true },
    { label: "Lĩnh vực và quy mô", done: Boolean(c.fieldSlug && c.sizeBand), required: true },
    { label: "Logo", done: Boolean(c.logoId) },
    { label: "Ảnh bìa", done: Boolean(c.coverId) },
    { label: "Văn hoá", done: Boolean(c.culture.trim() || c.values.some((v) => v.title.trim())) },
    { label: "Phúc lợi", done: c.perks.length > 0 },
    { label: "Ảnh công ty", done: c.photos.length > 0 },
    { label: "Quy trình tuyển dụng", done: c.steps.some((s) => s.title.trim()) },
  ];
}

/** Cảnh báo cho người đăng và người duyệt (phân biệt đối xử, thu tiền, liên hệ cá nhân). Chỉ cảnh báo, không chặn. */
export function companyWarnings(c: Omit<CompanyContent, "foundedYear">): PostingWarning[] {
  const rest = [...c.values, ...c.steps].map((p) => `${p.title}. ${p.text}`);
  return findPostingWarnings({
    title: c.tagline,
    description: c.about,
    requirements: c.culture,
    benefits: [...rest, ...c.perks.map((p) => p.text), ...c.photos.map((p) => p.caption)].join("\n\n"),
  }).map((w) => ({
    ...w,
    message: w.message.replace(/^Tin (đang|nhắc)/, "Nội dung $1").replace(/ vào tin\.$/, " vào trang."),
  }));
}

export const COMPANY_CONSENT_STALE = "Câu cam kết vừa được cập nhật. Bạn lưu nháp, tải lại trang, đọc lại rồi gửi nhé.";
/** Hai ô tích khi gửi duyệt. Mã băm của đúng chuỗi này được lưu cùng bản ghi đồng ý, sửa chữ là đổi nội dung đồng ý. */
export const COMPANY_PAGE_CONFIRM =
  "Tôi được công ty giao đăng nội dung này, thông tin là đúng sự thật. Tôi có quyền dùng logo và các ảnh đã tải lên; người nhận ra được trong ảnh đã đồng ý cho đăng công khai, không có ảnh trẻ em.";
export const COMPANY_PAGE_PUBLIC =
  "Tôi đồng ý để trang giới thiệu công ty, gồm chữ, logo và ảnh, hiển thị công khai trên internet, kể cả trên công cụ tìm kiếm, cho tới khi tôi ngừng hiển thị hoặc xoá trang.";
export const companyPageConsentText = () => `${COMPANY_PAGE_CONFIRM}\n${COMPANY_PAGE_PUBLIC}`;

export const companyReviewNoteSchema = z
  .string()
  .trim()
  .min(5, "Ghi rõ lý do để người đăng biết cần sửa gì.")
  .max(300, "Tối đa 300 ký tự.")
  .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE);

// ---- Ảnh -------------------------------------------------------------------------------------------------------------

export const COMPANY_IMAGE_KINDS = ["LOGO", "COVER", "PHOTO"] as const;
export type CompanyImageKind = (typeof COMPANY_IMAGE_KINDS)[number];
export const COMPANY_IMAGE_MAX_UPLOAD = 6 * 1024 * 1024;
export const COMPANY_IMAGE_TOO_BIG = "Ảnh tối đa 6 MB. Bạn chọn ảnh nhỏ hơn hoặc nén ảnh rồi thử lại nhé.";
export const companyImageUrl = (id: string) => `/api/cong-ty/anh/${id}`;
