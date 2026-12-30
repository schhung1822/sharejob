import { z } from "zod";
import { isCandidateSegment, isCareerLevel, type CandidateSegment, type CareerLevel } from "@/lib/cv-classify";
import { redactText } from "@/lib/redact";

/**
 * Kho ứng viên (đặc tả F-306, "talent pool"): ứng viên tự tích một ô đồng ý riêng để chuyên viên tuyển dụng của
 * sharejob.vn được xem hồ sơ đã lưu và liên hệ khi có việc phù hợp. Phần thuần: hằng số, kiểm tra đầu vào, câu đồng ý,
 * cách tính hạn và tình trạng. Không có AI trong tính năng này.
 */

/** Bản Điều khoản và Chính sách bảo mật đầu tiên nêu kho ứng viên; chưa công bố thì tính năng chưa mở. */
export const TALENT_POOL_MIN_TERMS_VERSION = "2.9.0";
export const TALENT_POOL_MIN_PRIVACY_VERSION = "2.11.0";

/**
 * Phạm vi sử dụng mà ứng viên đã đồng ý. Hiện là 1: chỉ chuyên viên tuyển dụng của sharejob.vn xem và liên hệ. Mở rộng cách
 * dùng (cho cộng tác viên xem, gửi tin tự động, đưa cho nhà tuyển dụng...) là đổi nội dung đồng ý: phải tăng số này, và
 * hồ sơ đồng ý theo phạm vi cũ không được dùng cho tới khi ứng viên đồng ý lại.
 */
export const TALENT_POOL_SCOPE = 1;

export const POOL_MAX_FIELDS = 3;
export const POOL_MAX_PROVINCES = 3;
export const POOL_PATH = "/app/kho-ung-vien";

export const SEEKING_OPTIONS = [
  { key: "ACTIVE", label: "Đang tìm việc", hint: "Bạn muốn nhận cơ hội mới ngay lúc này." },
  { key: "OPEN", label: "Sẵn sàng nghe cơ hội", hint: "Bạn chưa vội, nhưng việc phù hợp thì vẫn muốn biết." },
] as const;
export type SeekingKey = (typeof SEEKING_OPTIONS)[number]["key"];
export const SEEKING_LABELS: Record<SeekingKey, string> = { ACTIVE: "Đang tìm việc", OPEN: "Sẵn sàng nghe cơ hội" };

const slug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lựa chọn không hợp lệ.");

export const talentPoolInputSchema = z.object({
  seeking: z.enum(["ACTIVE", "OPEN"], { message: "Bạn chọn tình trạng tìm việc nhé." }),
  fields: z
    .array(slug)
    .min(1, "Bạn chọn ít nhất một ngành.")
    .max(POOL_MAX_FIELDS, `Bạn chọn tối đa ${POOL_MAX_FIELDS} ngành.`),
  provinces: z.array(slug).max(POOL_MAX_PROVINCES, `Bạn chọn tối đa ${POOL_MAX_PROVINCES} nơi làm việc.`),
  /** Tích ô đồng ý (tham gia lần đầu, đồng ý lại hoặc gia hạn); tích thì phải kèm mã băm câu đã đọc */
  agree: z.boolean(),
  consentHash: z.string().max(100).optional(),
});
export type TalentPoolInput = z.infer<typeof talentPoolInputSchema>;

/**
 * Câu ứng viên tích khi tham gia hoặc gia hạn. Mã băm của câu này lưu trong `ConsentRecord` loại `TALENT_POOL` và trên dòng
 * `TalentPoolEntry`; máy chủ dựng lại và từ chối nếu khác bản người dùng đã đọc. Đổi chữ ở đây là đổi nội dung đồng ý: phải
 * sửa test mã băm (tests/unit/talent-pool.test.ts), Chính sách bảo mật khớp, và nếu mở rộng cách dùng thì tăng
 * `TALENT_POOL_SCOPE`.
 */
export function talentPoolConsentText(company: string, months: number): string {
  return `Tôi đồng ý để ${company} đưa hồ sơ tôi đang lưu trên sharejob.vn (họ tên, email và số điện thoại liên hệ, nơi ở, chức danh mục tiêu, lĩnh vực, học vấn, kinh nghiệm, dự án, kỹ năng, ngoại ngữ, chứng chỉ, liên kết nghề nghiệp, cùng nhãn cấp bậc và nhóm ứng viên của hồ sơ (hệ thống ước lượng bằng quy tắc hoặc tôi tự chọn ở trang Hồ sơ); không gồm ảnh và năm sinh) cùng các lựa chọn ở trên vào kho ứng viên, để chuyên viên tuyển dụng của sharejob.vn xem và liên hệ với tôi qua email hoặc số điện thoại đó khi có việc phù hợp. Hồ sơ trong kho luôn là bản tôi đang lưu. Hồ sơ này không được chuyển cho nhà tuyển dụng hay cộng tác viên và không được gửi cho AI; muốn gửi hồ sơ cho một nhà tuyển dụng thì tôi tự ứng tuyển. Đồng ý này có hiệu lực ${months} tháng kể từ lúc tôi tích, tôi gia hạn hoặc rời kho ứng viên bất cứ lúc nào ở mục Kho ứng viên; rời hoặc hết hạn thì hồ sơ của tôi ra khỏi kho.`;
}

export const POOL_CONSENT_STALE_MESSAGE = "Nội dung đồng ý vừa được cập nhật. Bạn tải lại trang, đọc lại rồi lưu nhé.";

/** Hạn của một lần đồng ý: đủ số tháng trong câu đã đọc, tính từ lúc tích. */
export function poolExpiry(from: Date, months: number): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  // Ngày 31 cộng một tháng không được nhảy sang tháng sau nữa
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/**
 * Tình trạng một lần tham gia:
 * - `active`: đang trong kho, chuyên viên tuyển dụng mở xem được;
 * - `reconsent`: đồng ý theo phạm vi cũ, phải đọc và tích lại thì mới dùng tiếp;
 * - `expired`: quá hạn đã đồng ý (bảo trì hằng ngày sẽ xoá).
 */
export type PoolState = "active" | "reconsent" | "expired";

export function poolState(entry: { scope: number; expiresAt: Date }, now: Date = new Date()): PoolState {
  if (entry.expiresAt.getTime() <= now.getTime()) return "expired";
  return entry.scope === TALENT_POOL_SCOPE ? "active" : "reconsent";
}

/** Còn ít ngày thế này thì trang nhắc gia hạn */
export const POOL_RENEW_SOON_DAYS = 30;

export function poolDaysLeft(expiresAt: Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 86_400_000));
}

/** Bộ lọc của màn Admin › Kho ứng viên, nằm trên URL (không có thông tin cá nhân). */
export const POOL_PARAMS = {
  seeking: "tinh-trang",
  field: "nganh",
  province: "tinh",
  level: "cap-bac",
  segment: "nhom",
  page: "page",
} as const;

export type PoolFilter = {
  seeking: SeekingKey | null;
  field: string | null;
  province: string | null;
  /** Nhãn phân loại bằng quy tắc của hồ sơ (src/lib/cv-classify.ts) */
  level: CareerLevel | null;
  segment: CandidateSegment | null;
};

export function parsePoolFilter(sp: Record<string, string | string[] | undefined>): PoolFilter {
  const get = (name: string) => {
    const v = sp[name];
    return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
  };
  const seeking = get(POOL_PARAMS.seeking).toUpperCase();
  const field = get(POOL_PARAMS.field);
  const province = get(POOL_PARAMS.province);
  const level = get(POOL_PARAMS.level);
  const segment = get(POOL_PARAMS.segment);
  return {
    level: isCareerLevel(level) ? level : null,
    segment: isCandidateSegment(segment) ? segment : null,
    seeking: seeking === "ACTIVE" || seeking === "OPEN" ? seeking : null,
    field: slug.safeParse(field).success ? field : null,
    province: slug.safeParse(province).success ? province : null,
  };
}

export function poolHref(filter: PoolFilter, page = 1): string {
  const q = new URLSearchParams();
  if (filter.seeking) q.set(POOL_PARAMS.seeking, filter.seeking.toLowerCase());
  if (filter.field) q.set(POOL_PARAMS.field, filter.field);
  if (filter.province) q.set(POOL_PARAMS.province, filter.province);
  if (filter.level) q.set(POOL_PARAMS.level, filter.level);
  if (filter.segment) q.set(POOL_PARAMS.segment, filter.segment);
  if (page > 1) q.set(POOL_PARAMS.page, String(page));
  const s = q.toString();
  return s ? `/admin/kho-ung-vien?${s}` : "/admin/kho-ung-vien";
}

/** Đường dẫn web trong chữ tự gõ: có `http(s)://`, `www.` hoặc dạng `tên-miền.đuôi/đường-dẫn` (không đụng "ASP.NET", "Node.js"). */
const WEB_ADDRESS =
  /\b(?:https?:\/\/|www\.)[^\s)]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|vn|net|org|io|dev|me|app|co|info|page|link)\/[^\s)]+/gi;

/**
 * Phần nghề nghiệp của hồ sơ được xem TRƯỚC khi chuyên viên bấm xem họ tên và liên hệ (bước đó mới tính lượt). Ô tự gõ
 * (gạch đầu dòng, tên dự án, chứng chỉ...) có thể chứa email, số điện thoại hay đường dẫn cá nhân: che chúng ở bước xem
 * trước để liên hệ chỉ ra qua bước có ghi nhật ký. Tên riêng viết trong các ô này không che được - chính sách nói rõ.
 */
export function scrubContactText(text: string): string {
  return redactText(text).replace(WEB_ADDRESS, "[liên kết]");
}
