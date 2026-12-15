/**
 * Khảo sát theo vai trò: kiểu dữ liệu, quy tắc kiểm tra câu hỏi (Admin) và câu trả lời (người dùng).
 * Module thuần (không chạm DB), dùng ở cả máy chủ lẫn trình duyệt, có unit test.
 * Không có AI trong luồng khảo sát - câu trả lời không bao giờ được đưa vào `src/server/ai`.
 */
import { z } from "zod";
import type { AccountRole } from "@/lib/account-role";
import { EXPERIENCE_BUCKETS, SALARY_BUCKETS, type JobPreferences } from "@/lib/jobboard";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";
import { foldVi, slugify } from "@/lib/utils";

export const SURVEY_KINDS = ["SINGLE", "MULTI", "URL"] as const;
export type SurveyKind = (typeof SURVEY_KINDS)[number];
export const SURVEY_KIND_LABELS: Record<SurveyKind, string> = {
  SINGLE: "Chọn một đáp án",
  MULTI: "Chọn nhiều đáp án",
  URL: "Ô nhập đường dẫn",
};

export const SURVEY_SOURCES = ["CUSTOM", "FIELDS", "PROVINCES", "EXPERIENCE", "SALARY"] as const;
export type SurveySource = (typeof SURVEY_SOURCES)[number];
export const SURVEY_SOURCE_LABELS: Record<SurveySource, string> = {
  CUSTOM: "Tự nhập đáp án",
  FIELDS: "Danh mục lĩnh vực",
  PROVINCES: "Danh mục tỉnh/thành",
  EXPERIENCE: "Mức kinh nghiệm của bộ lọc việc làm",
  SALARY: "Mức lương của bộ lọc việc làm",
};

export const SURVEY_LIMITS = {
  label: 200,
  hint: 300,
  optionLabel: 80,
  optionsMin: 2,
  optionsMax: 30,
  /** Số đáp án tối đa một người được chọn ở câu nhiều lựa chọn */
  selectMax: 10,
  questionsPerRole: 20,
  url: 300,
  keyMax: 40,
} as const;

export type SurveyOption = { value: string; label: string };

/** Một câu hỏi đã có đủ đáp án (kể cả đáp án lấy từ danh mục) - dạng giao diện và kiểm tra dùng. */
export type SurveyQuestionView = {
  id: string;
  key: string;
  label: string;
  hint: string | null;
  kind: SurveyKind;
  required: boolean;
  /** Chỉ MULTI: số đáp án tối đa được chọn */
  maxSelect: number | null;
  source: SurveySource;
  options: SurveyOption[];
};

/** Câu trả lời lưu trong cơ sở dữ liệu: chọn đáp án (thống kê được) và đường dẫn (lưu mã hoá, không thống kê). */
export type SurveyChoices = Record<string, string | string[]>;
export type SurveyLinks = Record<string, string>;

/** Các mức kinh nghiệm và lương của bộ lọc việc làm - cùng giá trị với tham số `kinh-nghiem` và `luong` trên URL. */
export function experienceOptions(): SurveyOption[] {
  return EXPERIENCE_BUCKETS.map((b) => ({ value: b.key, label: b.label }));
}
export function salaryOptions(): SurveyOption[] {
  return SALARY_BUCKETS.map((b) => ({ value: b.key, label: b.label }));
}

/** Đường dẫn trang khảo sát trong khu của từng vai trò (đều nằm trong khu đó theo `roleForPath`). */
export const SURVEY_PATH: Record<AccountRole, string> = {
  CANDIDATE: "/app/khao-sat",
  EMPLOYER: "/app/doanh-nghiep/khao-sat",
  COLLABORATOR: "/app/cong-tac-vien/khao-sat",
};

export const SURVEY_NOTICE_TITLE = "Câu trả lời của bạn dùng để làm gì";

const SURVEY_NOTICE_COMMON =
  "Câu trả lời không gửi cho AI, không chia sẻ cho nhà tuyển dụng hay bên thứ ba và không dùng để chọn người nhận email hay tin Zalo giới thiệu. Bạn bỏ qua cả khảo sát được bằng nút Để sau. Nếu bạn chọn lưu, các câu có dấu * là bắt buộc. Bạn sửa ở Tài khoản › Vai trò › Khảo sát và xoá ở Quyền dữ liệu của tôi bất cứ lúc nào.";

/**
 * Lời giải thích hiện trên form: mục đích, quyền của người trả lời. Là một phần của nội dung đồng ý (được băm làm bằng
 * chứng, xem `surveyFingerprint`), và phải khớp Chính sách bảo mật mục 2, 3, 7: sửa ở đây thì sửa cả Chính sách.
 */
export const SURVEY_NOTICE: Record<AccountRole, string> = {
  CANDIDATE: `Chúng tôi lưu câu trả lời của bạn để (1) gợi ý việc phù hợp, chỉ hiện cho riêng bạn ở mục Việc phù hợp, và (2) thống kê tổng hợp theo nhóm để cải thiện dịch vụ, không công bố từng người. Các câu về ngành và kinh nghiệm có thể được điền sẵn từ hồ sơ CV của bạn. Bạn xem và sửa trước khi lưu, hồ sơ CV không bị thay đổi. ${SURVEY_NOTICE_COMMON}`,
  EMPLOYER: `Chúng tôi lưu câu trả lời của bạn để hiểu nhu cầu tuyển dụng và để thống kê tổng hợp theo nhóm, không công bố từng doanh nghiệp, không hiển thị trên tin đăng. Chọn một dịch vụ "sắp ra mắt" chỉ để chúng tôi biết nhu cầu, không phải đăng ký và không phải đồng ý nhận tin. Muốn nhận tin giới thiệu, bạn bật ở Tài khoản › Thông báo. ${SURVEY_NOTICE_COMMON}`,
  COLLABORATOR: `Chúng tôi lưu câu trả lời của bạn để hiểu người đăng ký trước chương trình cộng tác viên và để thống kê tổng hợp theo nhóm, không công bố từng người. Chưa có hoa hồng hay quyền lợi nào gắn với câu trả lời. Nếu bạn nhập đường dẫn hồ sơ nghề nghiệp, chúng tôi lưu mã hoá và chỉ dùng để xét hồ sơ cộng tác viên khi chương trình mở. Đường dẫn không hiện công khai, không hiện trong thống kê và hiện chưa ai trong đội ngũ xem được. ${SURVEY_NOTICE_COMMON}`,
};

/** Câu đồng ý đi kèm ô tích (không tích sẵn) cạnh nút lưu. */
export const SURVEY_CONSENT_LABEL =
  "Tôi đồng ý để sharejob.vn lưu và dùng câu trả lời của tôi cho các mục đích nêu trong khung phía trên. Tôi rút lại được bất cứ lúc nào bằng cách xoá câu trả lời.";
export const SURVEY_CONSENT_REQUIRED_MESSAGE = "Bạn tích ô đồng ý ở cuối form thì mới lưu được câu trả lời.";

/**
 * Bản Chính sách bảo mật tối thiểu (đã công bố) để nhận câu trả lời khảo sát: bản 1.5.0 có mục về khảo sát. Chưa đủ thì
 * không nhận, tránh ghi nhận đồng ý với văn bản chưa nói gì về việc này.
 */
export const SURVEY_MIN_DOC_VERSION = "1.5.0";
export const SURVEY_DOCS_OUTDATED_MESSAGE =
  "Khảo sát chưa mở vì Chính sách bảo mật đang được cập nhật. Bạn quay lại sau nhé.";
export const SURVEY_CONSENT_CHANGED_MESSAGE =
  "Nội dung khảo sát vừa được cập nhật từ lúc bạn mở trang. Bạn tải lại trang, đọc lại rồi lưu nhé.";

/**
 * Dấu vân tay của nội dung người dùng được thấy trên form: lời giải thích, câu đồng ý và bộ câu hỏi đang bật (nhãn, gợi ý,
 * kiểu, bắt buộc, đáp án tự nhập). Máy chủ băm chuỗi này (SHA-256) làm `contentHash` của bản ghi đồng ý, và chỉ nhận câu
 * trả lời khi mã băm form gửi lên trùng mã băm dựng lại từ DB, nên bằng chứng luôn là của đúng nội dung đã hiển thị.
 * Đáp án lấy từ danh mục (ngành, tỉnh/thành...) chỉ ghi nguồn, không ghi từng mục.
 */
export function surveyFingerprint(role: AccountRole, questions: readonly SurveyQuestionView[]): string {
  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  const lines = [`role:${role}`, `notice:${oneLine(SURVEY_NOTICE[role])}`, `consent:${oneLine(SURVEY_CONSENT_LABEL)}`];
  for (const q of questions) {
    const options =
      q.source === "CUSTOM" ? q.options.map((o) => `${o.value}=${oneLine(o.label)}`).join("|") : `@${q.source}`;
    lines.push(
      [
        q.key,
        q.kind,
        q.required ? "req" : "opt",
        q.maxSelect ?? "",
        oneLine(q.label),
        oneLine(q.hint ?? ""),
        options,
      ].join("\u001f"),
    );
  }
  return lines.join("\n");
}

/* ---------- Câu hỏi (Admin) ---------- */

/** Khoá câu hỏi: chữ thường, số, gạch ngang; do hệ thống sinh từ nội dung câu hỏi, không đổi về sau. */
export const SURVEY_KEY_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export function questionKeyFrom(label: string, taken: ReadonlySet<string>): string {
  const base = slugify(label, 28) || "cau-hoi";
  if (!taken.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const next = `${base}-${i}`;
    if (!taken.has(next)) return next;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * Giá trị của đáp án mới: sinh từ nhãn, không trùng giá trị đang có. Giá trị cũ giữ nguyên khi sửa nhãn
 * để câu trả lời đã lưu vẫn khớp.
 */
export function optionValueFrom(label: string, taken: ReadonlySet<string>): string {
  const base = slugify(label, 40) || "dap-an";
  if (!taken.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const next = `${base}-${i}`;
    if (!taken.has(next)) return next;
  }
  return `${base}-${Date.now().toString(36)}`;
}

const optionSchema = z.object({
  value: z.string().trim().max(40).regex(SURVEY_KEY_PATTERN, "Giá trị đáp án không hợp lệ.").optional(),
  label: z
    .string()
    .trim()
    .min(1, "Đáp án không được để trống.")
    .max(SURVEY_LIMITS.optionLabel, `Đáp án tối đa ${SURVEY_LIMITS.optionLabel} ký tự.`),
});

export const surveyQuestionInputSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(5, "Câu hỏi cần ít nhất 5 ký tự.")
      .max(SURVEY_LIMITS.label, `Câu hỏi tối đa ${SURVEY_LIMITS.label} ký tự.`),
    hint: z
      .string()
      .trim()
      .max(SURVEY_LIMITS.hint, `Gợi ý tối đa ${SURVEY_LIMITS.hint} ký tự.`)
      .optional()
      .transform((v) => v || undefined),
    kind: z.enum(SURVEY_KINDS, { error: "Chọn kiểu câu hỏi." }),
    required: z.boolean(),
    maxSelect: z
      .number({ error: "Nhập số đáp án tối đa." })
      .int("Nhập số nguyên.")
      .min(1, `Từ 1 đến ${SURVEY_LIMITS.selectMax}.`)
      .max(SURVEY_LIMITS.selectMax, `Từ 1 đến ${SURVEY_LIMITS.selectMax}.`)
      .nullable()
      .optional(),
    source: z.enum(SURVEY_SOURCES, { error: "Chọn nguồn đáp án." }),
    options: z.array(optionSchema).max(SURVEY_LIMITS.optionsMax, `Tối đa ${SURVEY_LIMITS.optionsMax} đáp án.`),
    enabled: z.boolean(),
  })
  .superRefine((q, ctx) => {
    if (q.kind === "URL") {
      if (q.source !== "CUSTOM")
        ctx.addIssue({ code: "custom", path: ["source"], message: "Ô nhập đường dẫn không có đáp án." });
      if (q.required)
        ctx.addIssue({
          code: "custom",
          path: ["required"],
          message: "Ô nhập đường dẫn luôn là tuỳ chọn, không đặt bắt buộc.",
        });
      return;
    }
    if (q.source === "CUSTOM") {
      if (q.options.length < SURVEY_LIMITS.optionsMin)
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: `Cần ít nhất ${SURVEY_LIMITS.optionsMin} đáp án.`,
        });
      const seen = new Set<string>();
      for (const [i, o] of q.options.entries()) {
        const k = foldVi(o.label).replace(/\s+/g, " ");
        if (seen.has(k))
          ctx.addIssue({ code: "custom", path: ["options", i, "label"], message: "Đáp án này bị trùng." });
        seen.add(k);
      }
      const values = q.options.flatMap((o) => (o.value ? [o.value] : []));
      if (new Set(values).size !== values.length)
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Có hai đáp án trùng giá trị. Bạn tải lại trang rồi sửa.",
        });
    }
    if (q.kind === "MULTI" && !q.maxSelect)
      ctx.addIssue({ code: "custom", path: ["maxSelect"], message: "Nhập số đáp án tối đa được chọn." });
  });
export type SurveyQuestionInput = z.input<typeof surveyQuestionInputSchema>;
export type SurveyQuestionData = z.output<typeof surveyQuestionInputSchema>;

/** Gán giá trị cho các đáp án chưa có: đáp án cũ giữ giá trị, đáp án mới sinh từ nhãn. Giá trị không trùng nhau. */
export function withOptionValues(options: ReadonlyArray<{ value?: string; label: string }>): SurveyOption[] {
  const taken = new Set(options.flatMap((o) => (o.value ? [o.value] : [])));
  return options.map((o) => {
    if (o.value) return { value: o.value, label: o.label };
    const value = optionValueFrom(o.label, taken);
    taken.add(value);
    return { value, label: o.label };
  });
}

/** Đọc cột `options` (JSON) thành danh sách đáp án; bỏ phần tử sai dạng thay vì làm hỏng cả trang. */
export function parseStoredOptions(raw: unknown): SurveyOption[] {
  if (!Array.isArray(raw)) return [];
  const out: SurveyOption[] = [];
  for (const item of raw) {
    if (item && typeof item === "object") {
      const { value, label } = item as Record<string, unknown>;
      if (typeof value === "string" && typeof label === "string" && value && label) out.push({ value, label });
    }
  }
  return out;
}

/* ---------- Câu trả lời (người dùng) ---------- */

export type SurveyAnswerInput = Record<string, unknown>;

export type SurveyValidation = {
  choices: SurveyChoices;
  links: SurveyLinks;
  /** Lỗi theo khoá câu hỏi */
  errors: Record<string, string>;
};

export const SURVEY_REQUIRED_MESSAGE = "Bạn chọn hoặc nhập câu trả lời cho câu này.";

/** Dịch vụ lưu trữ tệp: đường dẫn ở đây thường trỏ tới tài liệu riêng (kể cả ảnh giấy tờ), không phải trang hồ sơ. */
const FILE_SHARING_HOSTS = [
  "drive.google.com",
  "docs.google.com",
  "dropbox.com",
  "onedrive.live.com",
  "1drv.ms",
  "mega.nz",
  "mediafire.com",
  "box.com",
  "wetransfer.com",
];

function checkUrl(raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const text = raw.trim();
  if (text.length > SURVEY_LIMITS.url) return { ok: false, message: `Đường dẫn tối đa ${SURVEY_LIMITS.url} ký tự.` };
  if (containsIdNumber(text)) return { ok: false, message: ID_NUMBER_MESSAGE };
  // Cho phép gõ thiếu "https://" (linkedin.com/in/...)
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:")
      return { ok: false, message: "Đường dẫn cần bắt đầu bằng https://." };
    if (url.username || url.password)
      return { ok: false, message: "Đường dẫn không được chứa tên đăng nhập hay mật khẩu." };
    const host = url.hostname.toLowerCase();
    if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal"))
      return { ok: false, message: "Đường dẫn chưa đúng, ví dụ linkedin.com/in/ten-ban." };
    // Địa chỉ IP (kể cả IPv6 trong ngoặc vuông) không phải trang hồ sơ nghề nghiệp
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("["))
      return { ok: false, message: "Bạn nhập địa chỉ trang hồ sơ, không nhập địa chỉ IP." };
    if (FILE_SHARING_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)))
      return {
        ok: false,
        message:
          "Chỉ nhập trang hồ sơ nghề nghiệp công khai, không nhập đường dẫn tới tệp lưu trữ (Drive, Dropbox...).",
      };
    // Bỏ tham số và phần sau # để không lưu kèm mã truy cập hay chia sẻ nằm trong đường dẫn
    url.search = "";
    url.hash = "";
    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, message: "Đường dẫn chưa đúng, ví dụ linkedin.com/in/ten-ban." };
  }
}

/**
 * Kiểm tra câu trả lời theo bộ câu hỏi đang bật. Chỉ nhận khoá của câu hỏi có thật và đáp án có trong danh sách đáp án
 * hiện tại; khoá lạ bị bỏ qua. Câu có dấu * bỏ trống thì báo lỗi.
 */
export function validateAnswers(questions: readonly SurveyQuestionView[], input: SurveyAnswerInput): SurveyValidation {
  const choices: SurveyChoices = {};
  const links: SurveyLinks = {};
  const errors: Record<string, string> = {};
  for (const q of questions) {
    const raw = input[q.key];
    if (q.kind === "URL") {
      const text = typeof raw === "string" ? raw.trim() : "";
      if (!text) {
        if (q.required) errors[q.key] = SURVEY_REQUIRED_MESSAGE;
        continue;
      }
      const r = checkUrl(text);
      if (r.ok) links[q.key] = r.value;
      else errors[q.key] = r.message;
      continue;
    }
    const allowed = new Set(q.options.map((o) => o.value));
    if (q.kind === "SINGLE") {
      const v = typeof raw === "string" ? raw : "";
      if (!v) {
        if (q.required) errors[q.key] = SURVEY_REQUIRED_MESSAGE;
      } else if (!allowed.has(v)) errors[q.key] = "Đáp án này không còn trong danh sách. Bạn chọn lại.";
      else choices[q.key] = v;
      continue;
    }
    const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
    const unique = [...new Set(list)];
    const max = Math.min(q.maxSelect ?? SURVEY_LIMITS.selectMax, SURVEY_LIMITS.selectMax);
    if (unique.length === 0) {
      if (q.required) errors[q.key] = SURVEY_REQUIRED_MESSAGE;
    } else if (unique.some((v) => !allowed.has(v)))
      errors[q.key] = "Có đáp án không còn trong danh sách. Bạn chọn lại.";
    else if (unique.length > max) errors[q.key] = `Bạn chọn tối đa ${max} đáp án.`;
    else choices[q.key] = unique;
  }
  return { choices, links, errors };
}

/**
 * Tiêu chí tìm việc từ câu trả lời của ứng viên. Nhận biết theo NGUỒN đáp án của câu hỏi (ngành, tỉnh/thành, kinh nghiệm,
 * lương) chứ không theo khoá, nên quản trị viên đổi chữ hay thứ tự câu hỏi thì gợi ý vẫn chạy.
 */
export function preferencesFrom(questions: readonly SurveyQuestionView[], choices: SurveyChoices): JobPreferences {
  const list = (v: string | string[] | undefined) => (typeof v === "string" ? [v] : (v ?? []));
  const prefs: JobPreferences = { fields: [], provinces: [] };
  for (const q of questions) {
    const values = list(choices[q.key]).filter((x) => q.options.some((o) => o.value === x));
    if (!values.length) continue;
    if (q.source === "FIELDS") prefs.fields.push(...values);
    else if (q.source === "PROVINCES") prefs.provinces.push(...values);
    else if (q.source === "EXPERIENCE") prefs.experience = values[0];
    else if (q.source === "SALARY") prefs.salary = values[0];
  }
  prefs.fields = [...new Set(prefs.fields)];
  prefs.provinces = [...new Set(prefs.provinces)];
  return prefs;
}

/** Giá trị đã lưu → giá trị hiển thị trên form: bỏ đáp án không còn trong danh sách (admin đã gỡ). */
export function prefillAnswers(
  questions: readonly SurveyQuestionView[],
  choices: SurveyChoices,
  links: SurveyLinks,
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const q of questions) {
    if (q.kind === "URL") {
      if (links[q.key]) out[q.key] = links[q.key]!;
      continue;
    }
    const allowed = new Set(q.options.map((o) => o.value));
    const v = choices[q.key];
    if (q.kind === "SINGLE" && typeof v === "string" && allowed.has(v)) out[q.key] = v;
    if (q.kind === "MULTI" && Array.isArray(v)) {
      const kept = v.filter((x) => allowed.has(x));
      if (kept.length) out[q.key] = kept;
    }
  }
  return out;
}

/** Đọc cột `answers` (JSON) - bỏ phần tử sai dạng. */
export function parseStoredChoices(raw: unknown): SurveyChoices {
  const out: SurveyChoices = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v;
    else if (Array.isArray(v) && v.every((x) => typeof x === "string")) out[k] = v as string[];
  }
  return out;
}

/** Số câu bắt buộc còn thiếu - dùng để biết khảo sát đã đủ chưa. */
export function missingRequired(
  questions: readonly SurveyQuestionView[],
  choices: SurveyChoices,
  links: SurveyLinks,
): string[] {
  return questions
    .filter((q) => q.required)
    .filter((q) => (q.kind === "URL" ? !links[q.key] : !choices[q.key] || choices[q.key]!.length === 0))
    .map((q) => q.key);
}

/* ---------- Thống kê (Admin) ---------- */

export type SurveyTally = {
  key: string;
  label: string;
  kind: SurveyKind;
  /** Số người đã trả lời câu này */
  answered: number;
  rows: Array<{ value: string; label: string; count: number; removed: boolean }>;
};

/**
 * Đếm câu trả lời theo từng đáp án. Đáp án đã gỡ khỏi câu hỏi nhưng còn trong câu trả lời cũ vẫn được đếm
 * (đánh dấu `removed`) để số liệu không tự mất. Câu kiểu đường dẫn (lưu mã hoá) không được thống kê.
 */
export function tallyResponses(
  questions: readonly SurveyQuestionView[],
  responses: readonly SurveyChoices[],
): SurveyTally[] {
  return questions.map((q) => {
    if (q.kind === "URL") return { key: q.key, label: q.label, kind: q.kind, answered: 0, rows: [] };
    const counts = new Map<string, number>();
    let answered = 0;
    for (const r of responses) {
      const v = r[q.key];
      const list = typeof v === "string" ? [v] : Array.isArray(v) ? v : [];
      if (!list.length) continue;
      answered++;
      for (const x of new Set(list)) counts.set(x, (counts.get(x) ?? 0) + 1);
    }
    const known = new Set(q.options.map((o) => o.value));
    const rows = q.options.map((o) => ({
      value: o.value,
      label: o.label,
      count: counts.get(o.value) ?? 0,
      removed: false,
    }));
    for (const [value, count] of counts)
      if (!known.has(value)) rows.push({ value, label: value, count, removed: true });
    return { key: q.key, label: q.label, kind: q.kind, answered, rows };
  });
}

/* ---------- Chủ đề không được hỏi ---------- */

/**
 * Chính sách và màn Admin cam kết không hỏi các chủ đề này (dữ liệu nhạy cảm hoặc không cần cho mục đích khảo sát). So khớp
 * cụm từ đã bỏ dấu, chữ thường; chỉ áp cho nội dung CÂU HỎI (nhãn, gợi ý), không áp cho đáp án vì ngành nghề có thể trùng
 * chữ ("Ngân hàng", "Y tế - Sức khoẻ"). Trả về chủ đề đầu tiên trùng để báo cho quản trị viên.
 */
const FORBIDDEN_TOPICS: ReadonlyArray<{ topic: string; words: readonly string[] }> = [
  {
    topic: "sức khoẻ",
    words: [
      "tinh trang suc khoe",
      "suc khoe cua ban",
      "benh ly",
      "tien su benh",
      "khuyet tat",
      "mang thai",
      "thai san",
    ],
  },
  { topic: "giới tính", words: ["gioi tinh", "nam hay nu", "nam/nu"] },
  { topic: "tình trạng hôn nhân, con cái", words: ["hon nhan", "ket hon", "doc than", "ban co con", "co con khong"] },
  { topic: "quê quán, nơi sinh", words: ["que quan", "noi sinh", "ho khau"] },
  { topic: "tôn giáo, dân tộc, chính trị", words: ["ton giao", "dan toc", "chinh tri", "dang vien"] },
  { topic: "tiền án, hồ sơ hình sự", words: ["tien an", "ly lich tu phap", "hinh su", "phat tu"] },
  {
    topic: "tài chính cá nhân, ngân hàng",
    words: ["so tai khoan", "the tin dung", "tai khoan ngan hang", "thu nhap gia dinh"],
  },
  { topic: "giấy tờ tuỳ thân", words: ["cccd", "cmnd", "can cuoc", "chung minh nhan dan", "ho chieu", "passport"] },
  { topic: "độ tuổi, ngày sinh", words: ["ngay sinh", "nam sinh", "bao nhieu tuoi", "tuoi cua ban"] },
  { topic: "ngoại hình", words: ["chieu cao", "can nang", "ngoai hinh", "mau da"] },
];

export function findForbiddenTopic(texts: ReadonlyArray<string | null | undefined>): string | null {
  const hay = ` ${texts
    .filter((x): x is string => Boolean(x))
    .map((x) => foldVi(x))
    .join(" ")} `;
  for (const { topic, words } of FORBIDDEN_TOPICS) if (words.some((w) => hay.includes(w))) return topic;
  return null;
}

/* ---------- Ẩn số liệu nhóm nhỏ (Admin) ---------- */

/** Dưới ngưỡng này thì không hiện số cụ thể: nhóm 1-2 người thì mọi đáp án hay thay đổi sau mỗi lần lưu đều suy ra được ai. */
export const SURVEY_MIN_GROUP_DEFAULT = 5;

export type MaskedTally = Omit<SurveyTally, "answered" | "rows"> & {
  /** null = ít hơn ngưỡng nên không hiện số */
  answered: number | null;
  rows: Array<{ value: string; label: string; count: number | null; removed: boolean }>;
};

/**
 * Áp ngưỡng tối thiểu `k` lên thống kê: cả vai trò có dưới k người trả lời → ẩn toàn bộ số; ngoài ra, số của từng đáp án
 * hay của cả câu dưới k (mà khác 0) bị ẩn. Chạy ở máy chủ, trước khi dữ liệu đến trình duyệt.
 */
export function maskTallies(tallies: readonly SurveyTally[], completed: number, k: number): MaskedTally[] {
  const hideAll = completed < k;
  return tallies.map((t) => ({
    ...t,
    answered: hideAll || (t.answered > 0 && t.answered < k) ? null : t.answered,
    rows: t.rows.map((r) => ({
      ...r,
      count: hideAll || (r.count > 0 && r.count < k) ? null : r.count,
    })),
  }));
}
