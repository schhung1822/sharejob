/**
 * Xác minh doanh nghiệp: kiểm tra dữ liệu hồ sơ, nhãn trạng thái, cam kết và đối chiếu tên miền - dùng chung cho server
 * và client (form ở khu doanh nghiệp, hàng chờ ở Admin). Không chứa logic đọc/ghi dữ liệu.
 */
import { z } from "zod";
import { BUSINESS_TYPES, idNumberField, type BusinessType } from "@/lib/identity-id";
import { TAX_CODE_MESSAGE, normalizeTaxCode } from "@/lib/job-posting";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";

/** "+84 901 234 567" / "0901.234.567" → "0901234567" (không dùng lib/crypto vì file này chạy cả ở trình duyệt). */
export function normalizeVnPhone(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0084")) digits = digits.slice(2);
  if (!digits.startsWith("84")) return digits;
  const rest = digits.slice(2);
  return rest.startsWith("0") ? rest : `0${rest}`;
}

export const EMPLOYER_STATUSES = ["DRAFT", "PENDING", "NEEDS_INFO", "VERIFIED", "REJECTED"] as const;
export type EmployerStatus = (typeof EMPLOYER_STATUSES)[number];

export const EMPLOYER_STATUS_LABELS: Record<EmployerStatus, string> = {
  DRAFT: "Chưa gửi xác minh",
  PENDING: "Chờ xác minh",
  NEEDS_INFO: "Cần bổ sung",
  VERIFIED: "Đã xác minh",
  REJECTED: "Bị từ chối",
};

export type EmployerTone = "neutral" | "warning" | "success" | "danger";
export const EMPLOYER_STATUS_TONES: Record<EmployerStatus, EmployerTone> = {
  DRAFT: "neutral",
  PENDING: "warning",
  NEEDS_INFO: "warning",
  VERIFIED: "success",
  REJECTED: "danger",
};

/** Một câu giải thích trạng thái cho người đăng. */
export const EMPLOYER_STATUS_HINTS: Record<EmployerStatus, string> = {
  DRAFT: "Bạn điền đủ thông tin và gửi để sharejob.vn xác minh. Đến lúc đó tin của bạn chưa được duyệt.",
  PENDING:
    "sharejob.vn đang đối chiếu thông tin. Bạn vẫn soạn và gửi tin được, tin sẽ được duyệt sau khi xác minh xong.",
  NEEDS_INFO: "Cần bổ sung thông tin. Bạn đọc lời nhắn bên dưới, sửa rồi gửi lại.",
  VERIFIED: "Doanh nghiệp đã được xác minh. Tin của bạn được duyệt như bình thường.",
  REJECTED: "Hồ sơ chưa được chấp nhận. Bạn đọc lý do bên dưới, sửa rồi gửi lại nếu thấy có nhầm lẫn.",
};

/**
 * Cách quản trị viên đã dùng để chắc người đăng là người của doanh nghiệp. Không có "giấy giới thiệu": giấy đó hay in
 * số CCCD của người được giới thiệu và nhận ngoài hệ thống thì không kiểm soát được nơi lưu (rà pháp lý 15/12/2026).
 */
export const EMPLOYER_METHODS = ["EMAIL_DOMAIN", "PHONE_CALL"] as const;
/** Cách xác minh riêng của hộ kinh doanh: chủ sở hữu đối chiếu số CCCD với đăng ký hộ kinh doanh (đợt 5). */
export const HOUSEHOLD_METHOD = "ID_LOOKUP" as const;
export type EmployerMethod = (typeof EMPLOYER_METHODS)[number] | typeof HOUSEHOLD_METHOD;
export const EMPLOYER_METHOD_LABELS: Record<EmployerMethod, string> = {
  EMAIL_DOMAIN: "Email công việc cùng tên miền với website (đối chiếu thông tin người đăng khai)",
  PHONE_CALL: "Đã gọi số điện thoại công khai của doanh nghiệp (không phải số người đăng khai)",
  ID_LOOKUP: "Đã đối chiếu số CCCD của chủ hộ với đăng ký hộ kinh doanh",
};

/** Số doanh nghiệp tối đa một tài khoản quản lý. */
export const MAX_EMPLOYERS_PER_OWNER = 10;

export const EMPLOYER_SIZES = [
  { value: "1-9", label: "1-9 người" },
  { value: "10-49", label: "10-49 người" },
  { value: "50-199", label: "50-199 người" },
  { value: "200-999", label: "200-999 người" },
  { value: "1000+", label: "Từ 1.000 người" },
] as const;
export const employerSizeLabel = (value: string | null | undefined) =>
  EMPLOYER_SIZES.find((s) => s.value === value)?.label ?? null;

/** Lời nhắn của quản trị viên gửi người đăng. */
export const EMPLOYER_NOTE_MAX = 300;

/**
 * Bốn cam kết người đăng tích khi gửi hồ sơ. Là nội dung cam kết được ghi nhận: mã băm của đúng chuỗi này
 * (`employerCommitmentText`) được lưu cùng bản ghi `ConsentRecord` (`EMPLOYER_COMMITMENT`) nên sửa chữ ở đây là đổi
 * nội dung cam kết. Cam kết thứ tư có mặt vì người liên hệ có thể là người khác: người đăng không đồng ý thay họ được.
 */
export const EMPLOYER_COMMITMENTS = [
  {
    key: "authorized",
    text: "Tôi được doanh nghiệp giao đăng tin tuyển dụng và nhận hồ sơ nhân danh doanh nghiệp này.",
  },
  {
    key: "noFee",
    text: "Doanh nghiệp không thu tiền của ứng viên dưới bất kỳ hình thức nào (đặt cọc, phí hồ sơ, phí đào tạo, phí giữ chỗ).",
  },
  {
    key: "dataProtection",
    text: "Doanh nghiệp bảo vệ dữ liệu cá nhân của ứng viên và chỉ dùng hồ sơ để xét tuyển đúng tin đã đăng.",
  },
  {
    key: "contactConsent",
    text: "Người liên hệ là tôi, hoặc người đó đã đồng ý để tôi cung cấp họ tên, chức danh, email và số điện thoại của họ cho sharejob.vn nhằm xác minh doanh nghiệp.",
  },
] as const;

export const EMPLOYER_CONSENT_SCOPE =
  "sharejob.vn dùng mã số thuế, tên pháp lý, địa chỉ trụ sở và thông tin người liên hệ chỉ để quản trị viên xác minh doanh nghiệp. Chỉ nhân sự duyệt tin xem được, không hiển thị công khai, và được xoá theo thời hạn lưu trong Chính sách bảo mật.";

/** Chuỗi được băm làm bằng chứng đồng ý. */
export function employerCommitmentText(): string {
  return [...EMPLOYER_COMMITMENTS.map((c) => c.text), EMPLOYER_CONSENT_SCOPE].join("\n");
}

/** Người liên hệ - lưu mã hoá nguyên khối ở `Employer.contactEnc`. */
export type EmployerContact = {
  name: string;
  title: string;
  email: string;
  phone: string;
  /** Bằng chứng người liên hệ đã đồng ý (chỉ doanh nghiệp được đăng tin hộ) */
  consent?: { ref: string; at?: string; by?: string };
};

// ---- Kiểm tra dữ liệu hồ sơ ------------------------------------------------------------------------------------------

const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .refine((v) => v === "" || v.length >= min, `${label} cần ít nhất ${min} ký tự.`)
    .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE)
    .default("");

const WEBSITE_MESSAGE = "Dán đường dẫn website hoặc fanpage của doanh nghiệp, bắt đầu bằng https://.";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const slugRe = /^[a-z0-9-]{1,60}$/;

export const SIZE_VALUES = EMPLOYER_SIZES.map((s) => s.value) as [string, ...string[]];

/**
 * Hồ sơ xác minh. `submit` = false là lưu nháp (chỉ tên công ty bắt buộc, trường đã điền phải đúng định dạng);
 * `submit` = true là gửi xác minh: đủ mọi trường và cả bốn cam kết.
 */
export const employerProfileSchema = z
  .object({
    companyName: z
      .string()
      .trim()
      .min(2, "Nhập tên công ty.")
      .max(120, "Tối đa 120 ký tự.")
      .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE),
    /** Hộ kinh doanh: tên hộ theo giấy đăng ký, thay mã số thuế bằng số CCCD của chủ hộ (ô `idNumber`) */
    businessType: z.enum(BUSINESS_TYPES).default("COMPANY"),
    legalName: text("Tên pháp lý", 5, 160),
    taxCode: z.string().trim().max(20, "Tối đa 20 ký tự.").default(""),
    /** Số CCCD của chủ hộ: chỉ nhận khi `businessType` = HOUSEHOLD, để trống = giữ số đã nhập trước đó (nếu còn). */
    idNumber: idNumberField,
    hqAddress: text("Địa chỉ", 8, 200),
    website: z
      .string()
      .trim()
      .max(300, "Đường dẫn quá dài.")
      .refine((v) => v === "" || /^https?:\/\/[^\s/?#.]+\.[^\s]+$/i.test(v), WEBSITE_MESSAGE)
      .default(""),
    fieldSlug: z
      .string()
      .trim()
      .default("")
      .pipe(z.union([z.literal(""), z.string().regex(slugRe, "Chọn ngành.")])),
    sizeBand: z
      .string()
      .trim()
      .default("")
      .pipe(z.union([z.literal(""), z.enum(SIZE_VALUES, "Chọn quy mô.")])),
    provinceSlug: z
      .string()
      .trim()
      .default("")
      .pipe(z.union([z.literal(""), z.string().regex(slugRe, "Chọn tỉnh/thành.")])),
    contactName: text("Họ tên", 2, 80),
    contactTitle: text("Chức danh", 2, 80),
    contactEmail: z
      .string()
      .trim()
      .max(120, "Tối đa 120 ký tự.")
      .refine((v) => v === "" || EMAIL_RE.test(v), "Nhập email đúng định dạng, ví dụ ten@congty.vn.")
      .default(""),
    contactPhone: z
      .string()
      .trim()
      .max(20, "Tối đa 20 ký tự.")
      .refine(
        (v) => v === "" || (/^[\d\s.+()-]+$/.test(v) && /^0\d{9}$/.test(normalizeVnPhone(v))),
        "Nhập số điện thoại Việt Nam 10 số, ví dụ 0901 234 567.",
      )
      .default(""),
    commitAuthorized: z.boolean().default(false),
    commitNoFee: z.boolean().default(false),
    commitDataProtection: z.boolean().default(false),
    commitContact: z.boolean().default(false),
    /** Đồng ý riêng cho việc lưu số CCCD của chủ hộ (chỉ hộ kinh doanh) */
    commitHouseholdId: z.boolean().default(false),
    /** true = gửi xác minh; false = lưu nháp */
    submit: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const household = v.businessType === "HOUSEHOLD";
    // Hộ kinh doanh không có mã số thuế doanh nghiệp: ô này bị bỏ qua (máy chủ không lưu), không kiểm tra định dạng
    if (!household && v.taxCode && normalizeTaxCode(v.taxCode) === null) issue("taxCode", TAX_CODE_MESSAGE);
    if (!v.submit) return;
    const required: Array<[keyof typeof v, string, string]> = [
      [
        "legalName",
        household ? "Nhập tên hộ kinh doanh theo giấy đăng ký." : "Nhập tên pháp lý theo giấy đăng ký kinh doanh.",
        v.legalName,
      ],
      ...(household ? [] : ([["taxCode", "Nhập mã số thuế của doanh nghiệp.", v.taxCode]] as typeof required)),
      ["hqAddress", "Nhập địa chỉ trụ sở.", v.hqAddress],
      ["website", WEBSITE_MESSAGE, v.website],
      ["fieldSlug", "Chọn ngành.", v.fieldSlug],
      ["sizeBand", "Chọn quy mô.", v.sizeBand],
      ["provinceSlug", "Chọn tỉnh/thành.", v.provinceSlug],
      ["contactName", "Nhập họ tên người liên hệ.", v.contactName],
      ["contactTitle", "Nhập chức danh của người liên hệ.", v.contactTitle],
      ["contactEmail", "Nhập email công việc của người liên hệ.", v.contactEmail],
    ];
    for (const [key, message, value] of required) if (!value) issue(key, message);
    // Số CCCD đã lưu từ lần trước (nếu còn) cũng tính là đã nhập: máy chủ kiểm tra bước đó, ô này chỉ bắt buộc tích đồng ý
    if (household && !v.commitHouseholdId)
      issue("commitHouseholdId", "Bạn cần đồng ý việc lưu số CCCD của chủ hộ thì mới gửi xác minh được.");
    if (!v.commitAuthorized || !v.commitNoFee || !v.commitDataProtection || !v.commitContact)
      issue("commitments", "Bạn cần tích cả bốn cam kết thì mới gửi xác minh được.");
  });

export type EmployerProfileInput = z.input<typeof employerProfileSchema>;
export type EmployerProfile = z.output<typeof employerProfileSchema>;

// ---- Đối chiếu tên miền ----------------------------------------------------------------------------------------------

/** Nhà cung cấp email miễn phí: email loại này không chứng minh người đăng thuộc doanh nghiệp nào. */
const FREE_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.com.vn",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "zoho.com",
  "yandex.com",
  "mail.com",
  "gmx.com",
  "qq.com",
  "163.com",
]);

/** Mạng xã hội, trang dịch vụ chung: địa chỉ ở đây là trang của doanh nghiệp, không phải tên miền riêng của họ. */
const SHARED_HOSTS = [
  "facebook.com",
  "fb.com",
  "fb.me",
  "zalo.me",
  "linkedin.com",
  "tiktok.com",
  "instagram.com",
  "youtube.com",
  "x.com",
  "twitter.com",
  "shopee.vn",
  "lazada.vn",
  "tiki.vn",
  "wixsite.com",
  "blogspot.com",
  "wordpress.com",
  "google.com",
  "business.site",
  "carrd.co",
  "notion.site",
  "linktr.ee",
];

export type DomainCheck =
  | { result: "match"; domain: string }
  | { result: "mismatch"; emailDomain: string; host: string }
  | { result: "free_mail"; emailDomain: string }
  | { result: "shared_site"; host: string }
  | { result: "missing" };

export function emailDomain(email: string): string | null {
  const at = email.trim().toLowerCase().lastIndexOf("@");
  if (at < 1) return null;
  const domain = email
    .trim()
    .toLowerCase()
    .slice(at + 1);
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ? domain : null;
}

export function websiteHost(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

const onDomain = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/**
 * Email công việc có cùng tên miền với website không (cách 1 trong 3 cách xác minh). Chỉ là gợi ý cho quản trị viên:
 * email miễn phí và website là mạng xã hội không dùng làm bằng chứng.
 */
export function checkEmailDomain(email: string, website: string): DomainCheck {
  const domain = emailDomain(email);
  const host = websiteHost(website);
  if (!domain || !host) return { result: "missing" };
  if (FREE_MAIL.has(domain)) return { result: "free_mail", emailDomain: domain };
  if (SHARED_HOSTS.some((s) => onDomain(host, s))) return { result: "shared_site", host };
  if (onDomain(host, domain) || onDomain(domain, host)) return { result: "match", domain };
  return { result: "mismatch", emailDomain: domain, host };
}

export const DOMAIN_CHECK_LABELS: Record<DomainCheck["result"], string> = {
  match: "Email cùng tên miền với website",
  mismatch: "Email khác tên miền với website",
  free_mail: "Email miễn phí (Gmail, Yahoo...), không dùng làm bằng chứng",
  shared_site: "Website là mạng xã hội hoặc trang dùng chung, không đối chiếu được",
  missing: "Chưa đủ email hoặc website để đối chiếu",
};

// ---- Lời nhắn của quản trị viên --------------------------------------------------------------------------------------

/** Gợi ý dưới ô lời nhắn: lời nhắn lưu ở hồ sơ và đi qua email, không nên chứa dữ liệu của người khác. */
export const EMPLOYER_NOTE_HINT = "Không ghi số giấy tờ, tên hay số điện thoại của người khác.";

export const employerNoteSchema = z
  .string()
  .trim()
  .min(5, "Ghi lời nhắn để người đăng biết cần làm gì.")
  .max(EMPLOYER_NOTE_MAX, `Tối đa ${EMPLOYER_NOTE_MAX} ký tự.`)
  .refine((v) => !containsIdNumber(v), ID_NUMBER_MESSAGE);

// ---- Tiến độ hồ sơ (cho người đăng) ----------------------------------------------------------------------------------

/** Các trường còn thiếu để gửi xác minh, theo thứ tự trên form. */
export function missingForSubmit(
  p: Partial<Record<string, string | null | undefined>>,
  businessType: BusinessType = "COMPANY",
): string[] {
  const household = businessType === "HOUSEHOLD";
  const labels: Array<[string, string]> = [
    ["legalName", household ? "Tên hộ kinh doanh" : "Tên pháp lý"],
    ...(household ? [] : ([["taxCode", "Mã số thuế"]] as Array<[string, string]>)),
    ["hqAddress", "Địa chỉ trụ sở"],
    ["website", "Website hoặc fanpage"],
    ["fieldSlug", "Ngành"],
    ["sizeBand", "Quy mô"],
    ["provinceSlug", "Tỉnh/thành"],
    ["contactName", "Người liên hệ"],
    ["contactTitle", "Chức danh"],
    ["contactEmail", "Email công việc"],
  ];
  return labels.filter(([key]) => !p[key]).map(([, label]) => label);
}

// ---- Chuyển trạng thái khi người đăng sửa hồ sơ ----------------------------------------------------------------------

/**
 * Bản Chính sách bảo mật tối thiểu (đã công bố) để nhận hồ sơ xác minh doanh nghiệp: bản 1.5.0 là bản nêu việc thu thập
 * người liên hệ, địa chỉ trụ sở và các cam kết. Chưa đủ thì form hiện "Xác minh chưa mở" và máy chủ từ chối lưu.
 */
export const EMPLOYER_MIN_DOC_VERSION = "1.5.0";
export const EMPLOYER_DOCS_OUTDATED_MESSAGE =
  "Xác minh doanh nghiệp chưa mở vì Chính sách bảo mật và Điều khoản dịch vụ đang được cập nhật. Bạn quay lại sau nhé.";
export const EMPLOYER_RESUBMIT_MESSAGE =
  "Đổi mã số thuế hoặc tên pháp lý thì doanh nghiệp phải được xác minh lại. Bạn bấm Gửi xác minh lại để lưu thay đổi.";
/** Trang gửi hồ sơ đã cũ so với nội dung cam kết hiện hành (mã băm khác): người đăng phải đọc lại bản mới. */
export const EMPLOYER_COMMIT_STALE_MESSAGE =
  "Nội dung cam kết vừa được cập nhật. Bạn tải lại trang, đọc lại rồi gửi nhé.";

export type EditOutcome =
  | { ok: true; status: EmployerStatus; resetVerification: boolean; submitted: boolean }
  | { ok: false; reason: "RESUBMIT_REQUIRED" };

/**
 * Trạng thái sau khi người đăng lưu hồ sơ.
 * - Gửi xác minh: về "Chờ xác minh" (từ nháp, cần bổ sung, bị từ chối, hoặc đang chờ thì xếp lại hàng). Riêng doanh nghiệp
 *   đã xác minh mà không đổi mã số thuế / tên pháp lý thì giữ nguyên "Đã xác minh".
 * - Lưu nháp: giữ trạng thái; doanh nghiệp đã xác minh mà đổi mã số thuế / tên pháp lý thì phải gửi xác minh lại.
 * Xác minh luôn gắn với đúng mã số thuế và tên pháp lý đã đối chiếu: đổi một trong hai thì mất xác minh.
 */
export function statusAfterEdit(
  current: EmployerStatus,
  opts: { identityChanged: boolean; submit: boolean },
): EditOutcome {
  const verified = current === "VERIFIED";
  if (opts.submit) {
    if (verified && !opts.identityChanged)
      return { ok: true, status: "VERIFIED", resetVerification: false, submitted: false };
    return { ok: true, status: "PENDING", resetVerification: verified, submitted: true };
  }
  if (verified && opts.identityChanged) return { ok: false, reason: "RESUBMIT_REQUIRED" };
  return { ok: true, status: current, resetVerification: false, submitted: false };
}

/** Người đăng sửa mã số thuế / tên pháp lý từ form đăng tin: đã xác minh thì về "Chờ xác minh", còn lại giữ nguyên. */
export function statusAfterPostingIdentityChange(current: EmployerStatus): EmployerStatus {
  return current === "VERIFIED" ? "PENDING" : current;
}
