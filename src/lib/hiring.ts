/**
 * Công cụ tuyển dụng của doanh nghiệp: câu hỏi sàng lọc, lý do từ chối, đề nghị làm việc, tỉ lệ phản hồi.
 * Phần thuần (không DB) dùng chung cho server và giao diện. Không có AI ở đây.
 */
import { formatDate, formatNumber } from "@/lib/format";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { findPostingWarnings } from "@/lib/job-posting";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";
import { findForbiddenTopic } from "@/lib/survey";
import { foldVi } from "@/lib/utils";

/**
 * Điều khoản và Chính sách bảo mật tối thiểu (đã công bố) để thu câu trả lời sàng lọc, lý do từ chối, đề nghị làm việc và
 * hiện tỉ lệ phản hồi: bản này nói về các dữ liệu đó.
 */
export const HIRING_MIN_DOC_VERSION = "1.7.0";
export const hiringDocsReady = (docs: { termsVersion: string; privacyVersion: string }) =>
  isDocVersionAtLeast(docs.termsVersion, HIRING_MIN_DOC_VERSION) &&
  isDocVersionAtLeast(docs.privacyVersion, HIRING_MIN_DOC_VERSION);

/* ---------- Lý do từ chối ---------- */

export const REJECT_REASON_MAX = 100;
/** Mặc định khi chưa cấu hình (Admin › Cài đặt › Tin tuyển dụng). Chỉ nêu lý do công việc, không nêu đặc điểm cá nhân. */
export const DEFAULT_REJECT_REASONS = [
  "Kinh nghiệm chưa đáp ứng yêu cầu của vị trí",
  "Kỹ năng chuyên môn chưa phù hợp",
  "Mức lương mong muốn chưa phù hợp",
  "Địa điểm hoặc thời gian làm việc chưa phù hợp",
  "Vị trí đã tuyển đủ người",
  "Vị trí tạm dừng tuyển",
  "Không liên hệ được với ứng viên",
  "Ứng viên không tiếp tục tham gia",
];

/** "mỗi dòng một lý do" → danh sách sạch: bỏ dòng trống, trùng, quá dài. */
export function parseRejectReasons(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l && l.length <= REJECT_REASON_MAX);
  return [...new Set(lines)].slice(0, 30);
}

/* ---------- Câu hỏi sàng lọc ---------- */

export const SCREENING_MAX_LIMIT = 5;
export const SCREENING_QUESTION_MIN = 5;
export const SCREENING_QUESTION_MAX = 200;
export const SCREENING_ANSWER_MAX = 500;

export type ScreeningItem = { question: string; answer: string };

const LINK = /(?:https?:\/\/|www\.)/i;
const WARNING_KEYS = new Set([
  "gender",
  "age",
  "hometown",
  "appearance",
  "family",
  "belief",
  "fee",
  "disability",
  "contact",
]);

/**
 * Câu hỏi doanh nghiệp đặt cho ứng viên phải xoay quanh công việc. Trả câu báo lỗi, hoặc null khi hợp lệ.
 * Đây là lưới chặn theo từ khoá, không bắt hết được: quản trị viên vẫn đọc câu hỏi khi duyệt tin.
 */
/** Câu hỏi thẳng vào thân phận ứng viên mà bộ dò tin tuyển dụng (viết cho câu khẳng định) không bắt được. Dò trên chữ bỏ dấu. */
const PERSONAL_QUESTIONS: ReadonlyArray<{ topic: string; pattern: RegExp }> = [
  { topic: "giới tính", pattern: /(?<![a-z])(?:nam gioi|nu gioi)(?![a-z])/ },
  { topic: "độ tuổi, ngày sinh", pattern: /(?<![a-z])(?:sinh nam (?:nao|bao nhieu|may)|may tuoi|do tuoi)(?![a-z])/ },
  {
    topic: "tình trạng hôn nhân, con cái",
    pattern: /(?<![a-z])(?:lap gia dinh|co gia dinh chua|co chong|co vo)(?![a-z])/,
  },
  {
    topic: "kế hoạch sinh con",
    pattern: /(?<![a-z])(?:(?:dinh|ke hoach|khi nao) (?:[a-z]+ ){0,3}sinh con|co thai|mang bau)(?![a-z])/,
  },
  { topic: "quê quán", pattern: /(?<![a-z])(?:que o dau|que ban o)(?![a-z])/ },
  { topic: "tôn giáo", pattern: /(?<![a-z])(?:theo dao (?:gi|nao)|co theo dao(?! tao))(?![a-z])/ },
  { topic: "sức khoẻ", pattern: /(?<![a-z])ban (?:co|mac|bi) (?:[a-z]+ ){0,2}benh(?![a-z])/ },
  { topic: "ngoại hình", pattern: /(?<![a-z])co hinh xam(?![a-z])/ },
  { topic: "tiền án, hồ sơ hình sự", pattern: /(?<![a-z])(?:di tu|ngoi tu) (?:chua|bao gio)(?![a-z])/ },
];

/** Chủ đề cá nhân bị cấm mà một đoạn chữ nhắc tới (câu hỏi sàng lọc, lý do từ chối trong danh mục); null = không thấy. */
export function findPersonalTopic(text: string): string | null {
  const warning = findPostingWarnings({ title: text, requirements: "", description: "", benefits: "" }).find((w) =>
    WARNING_KEYS.has(w.key),
  );
  if (warning) return warning.label.toLowerCase();
  const folded = foldVi(text).replace(/\s+/g, " ");
  return findForbiddenTopic([text]) ?? PERSONAL_QUESTIONS.find((q) => q.pattern.test(folded))?.topic ?? null;
}

export function checkScreeningQuestion(text: string): string | null {
  if (text.length < SCREENING_QUESTION_MIN) return `Câu hỏi cần ít nhất ${SCREENING_QUESTION_MIN} ký tự.`;
  if (text.length > SCREENING_QUESTION_MAX) return `Câu hỏi tối đa ${SCREENING_QUESTION_MAX} ký tự.`;
  if (containsIdNumber(text)) return ID_NUMBER_MESSAGE;
  if (LINK.test(text)) return "Câu hỏi không chứa đường dẫn.";
  const topic = findPersonalTopic(text);
  return topic
    ? `Câu hỏi không được hỏi về ${topic}. Chỉ hỏi về kinh nghiệm, kỹ năng và khả năng làm công việc này.`
    : null;
}

/** Đọc câu hỏi và câu trả lời đã lưu; dữ liệu hỏng thì coi như không có. */
export function parseScreening(json: string | null | undefined): ScreeningItem[] {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (x): x is ScreeningItem =>
        typeof x === "object" &&
        x !== null &&
        typeof (x as ScreeningItem).question === "string" &&
        typeof (x as ScreeningItem).answer === "string",
    );
  } catch {
    return [];
  }
}

/* ---------- Đề nghị làm việc ---------- */

/** Lương đề nghị (triệu đồng/tháng) và ngày đi làm (yyyy-mm-dd). */
export type Offer = { salary: number | null; startDate: string | null };
export const OFFER_STATUSES: readonly string[] = ["OFFERED", "HIRED"];
const DAY_MS = 86_400_000;
/** Ngày đi làm chỉ nhận trong khoảng này quanh hôm nay: ngoài khoảng thường là nhập nhầm năm. */
const START_PAST_DAYS = 90;
const START_AHEAD_DAYS = 365;

export function parseOfferStored(json: string | null | undefined): Offer | null {
  if (!json) return null;
  try {
    const v = JSON.parse(json) as Partial<Offer>;
    const salary = typeof v.salary === "number" ? v.salary : null;
    const startDate = typeof v.startDate === "string" ? v.startDate : null;
    return salary === null && startDate === null ? null : { salary, startDate };
  } catch {
    return null;
  }
}

export const serializeOffer = (offer: Offer | null) => (offer ? JSON.stringify(offer) : null);

export const sameOffer = (a: Offer | null, b: Offer | null) =>
  (a?.salary ?? null) === (b?.salary ?? null) && (a?.startDate ?? null) === (b?.startDate ?? null);

/**
 * Hai ô của form ("18,5", "2026-01-05") thành đề nghị. Cả hai ô trống → null (không ghi nhận).
 * `previous`: giá trị đã lưu - ngày cũ giữ nguyên thì không kiểm tra lại khoảng.
 */
export function parseOfferInput(
  salaryText: string,
  startText: string,
  previous: Offer | null,
  now: Date,
): { offer: Offer | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  let salary: number | null = null;
  const rawSalary = salaryText.trim().replace(",", ".");
  if (rawSalary) {
    const n = /^\d{1,4}(\.\d{1,2})?$/.test(rawSalary) ? Number(rawSalary) : NaN;
    if (!(n > 0 && n <= 1000)) errors.offerSalary = "Nhập theo triệu đồng mỗi tháng, ví dụ 15 hoặc 18,5.";
    else salary = n;
  }
  let startDate: string | null = null;
  const rawStart = startText.trim();
  if (rawStart) {
    const at = /^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? new Date(`${rawStart}T12:00:00+07:00`) : null;
    // Ngày không có thật (30/02) bị cuộn sang tháng sau: đối chiếu lại
    if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== rawStart)
      errors.offerStartDate = "Ngày đi làm không hợp lệ.";
    else if (
      rawStart !== previous?.startDate &&
      (at.getTime() < now.getTime() - START_PAST_DAYS * DAY_MS ||
        at.getTime() > now.getTime() + START_AHEAD_DAYS * DAY_MS)
    )
      errors.offerStartDate = "Ngày đi làm cách hôm nay quá xa. Bạn kiểm tra lại năm nhé.";
    else startDate = rawStart;
  }
  return { offer: salary === null && startDate === null ? null : { salary, startDate }, errors };
}

/** Nhãn hiển thị cho ứng viên và doanh nghiệp. */
export function offerLabels(offer: Offer | null): { salary: string | null; startDate: string | null } {
  return {
    salary: offer && offer.salary !== null ? `${formatNumber(offer.salary, 2)} triệu đồng mỗi tháng` : null,
    startDate: offer?.startDate ? formatDate(new Date(`${offer.startDate}T12:00:00+07:00`)) : null,
  };
}

/* ---------- Tỉ lệ và thời gian phản hồi ---------- */

export const RESPONSE_STATUSES: readonly string[] = ["SHORTLISTED", "INTERVIEW", "OFFERED", "HIRED", "REJECTED"];
export const RESPONSE_WINDOW_DAYS = 90;
const HOUR_MS = 3_600_000;

export type ResponseStats = {
  /** Số hồ sơ được tính (đã nộp đủ lâu để đáng được trả lời) */
  total: number;
  responded: number;
  /** 0 - 1 */
  rate: number;
  /** Trung vị số giờ từ lúc nộp tới lúc trả lời; null khi chưa trả lời hồ sơ nào */
  medianHours: number | null;
};

/**
 * Chỉ tính hồ sơ đã nộp ít nhất `graceHours` giờ (hồ sơ vừa nộp chưa kịp trả lời không kéo tỉ lệ xuống, và hồ sơ trả lời
 * ngay cũng không đẩy tỉ lệ lên trước thời hạn). Ít hơn `min` hồ sơ thì trả null.
 */
export function responseStats(
  rows: ReadonlyArray<{ createdAt: Date; firstResponseAt: Date | null }>,
  now: Date,
  opts: { graceHours: number; min: number },
): ResponseStats | null {
  const due = rows.filter((r) => r.createdAt.getTime() <= now.getTime() - opts.graceHours * HOUR_MS);
  if (due.length === 0 || due.length < opts.min) return null;
  const hours = due
    .filter((r) => r.firstResponseAt !== null)
    .map((r) => Math.max(0, ((r.firstResponseAt as Date).getTime() - r.createdAt.getTime()) / HOUR_MS))
    .sort((a, b) => a - b);
  const mid = Math.floor(hours.length / 2);
  const medianHours = hours.length === 0 ? null : hours.length % 2 ? hours[mid]! : (hours[mid - 1]! + hours[mid]!) / 2;
  return { total: due.length, responded: hours.length, rate: hours.length / due.length, medianHours };
}

/** "trong 1 ngày", "trong 3 ngày"; làm tròn lên. */
export function responseTimeLabel(hours: number): string {
  return `trong ${formatNumber(Math.max(1, Math.ceil(hours / 24)))} ngày`;
}

/* ---------- Dữ liệu cho giao diện hộp thư ---------- */

export type HiringView = {
  screening: ScreeningItem[];
  rejectReason: string;
  /** Giá trị cho hai ô của form */
  offerSalary: string;
  offerStartDate: string;
  offerSalaryLabel: string | null;
  offerStartLabel: string | null;
};

export function hiringView(item: {
  screening?: ScreeningItem[];
  rejectReason?: string | null;
  offer?: Offer | null;
}): HiringView {
  const offer = item.offer ?? null;
  const labels = offerLabels(offer);
  return {
    screening: item.screening ?? [],
    rejectReason: item.rejectReason ?? "",
    offerSalary: offer && offer.salary !== null ? String(offer.salary).replace(".", ",") : "",
    offerStartDate: offer?.startDate ?? "",
    offerSalaryLabel: labels.salary,
    offerStartLabel: labels.startDate,
  };
}
