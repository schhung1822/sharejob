import { z } from "zod";
import {
  COMMISSION_STEPS,
  isSlug,
  MARKET_PARAMS,
  meetsCriteria,
  SALARY_STEPS,
  stepOf,
  type MarketCriteria,
} from "@/lib/headhunt-filter";

/**
 * Theo dõi việc của cộng tác viên (đặc tả F-203): mỗi người đặt MỘT bộ tiêu chí (ngành, nơi làm việc, hoa hồng, lương,
 * kênh); trang Theo dõi việc liệt kê việc đang mở khớp tiêu chí, và nếu người đó tự bật thì mỗi ngày nhận tối đa một
 * email báo việc mới. Phần thuần: kiểu dữ liệu, kiểm tra đầu vào, câu đồng ý, cách chọn việc cần báo.
 */

/** Bản Điều khoản (mục 4d.11) và Chính sách bảo mật đầu tiên nêu tiêu chí theo dõi; chưa công bố thì tính năng chưa mở. */
export const JOB_ALERT_MIN_TERMS_VERSION = "2.9.0";
export const JOB_ALERT_MIN_PRIVACY_VERSION = "2.11.0";
/** Bản Chính sách gửi tin đầu tiên có mục email báo việc (1a); chưa công bố thì không gửi email và không nhận đồng ý. */
export const JOB_ALERT_MIN_MARKETING_VERSION = "1.12.0";
export const ALERT_MAX_FIELDS = 5;
export const ALERT_MAX_PROVINCES = 5;
/** Việc mở trong số ngày này được đánh dấu "Mới" trên trang */
export const ALERT_NEW_DAYS = 7;
/** Số tên việc tối đa ghi trong một email; còn lại gộp thành "và N việc khác" */
export const ALERT_EMAIL_MAX_JOBS = 5;
/** Hai email cách nhau ít nhất chừng này giờ (lịch chạy mỗi ngày một lần; chừa lệch giờ) */
export const ALERT_MIN_GAP_HOURS = 20;

export const ALERT_CHANNELS = [
  { key: "headhunt", label: "Tuyển hộ", hint: "việc bạn nhận tuyển rồi mời từng người" },
  { key: "affiliate", label: "Chia sẻ link", hint: "việc bạn tạo link để chia sẻ" },
] as const;
export type AlertChannel = (typeof ALERT_CHANNELS)[number]["key"];

export type JobAlertCriteria = MarketCriteria & { headhunt: boolean; affiliate: boolean };

const slug = z.string().refine(isSlug, "Lựa chọn không hợp lệ.");
const step = (steps: readonly number[]) =>
  z
    .number()
    .int()
    .refine((v) => v === 0 || steps.includes(v), "Mức không hợp lệ.");

export const jobAlertInputSchema = z
  .object({
    fields: z.array(slug).max(ALERT_MAX_FIELDS, `Bạn chọn tối đa ${ALERT_MAX_FIELDS} ngành.`),
    provinces: z.array(slug).max(ALERT_MAX_PROVINCES, `Bạn chọn tối đa ${ALERT_MAX_PROVINCES} nơi làm việc.`),
    minCommission: step(COMMISSION_STEPS),
    minSalary: step(SALARY_STEPS),
    headhunt: z.boolean(),
    affiliate: z.boolean(),
    /** Nhận email báo việc mới; bật thì phải kèm mã băm câu đồng ý đã đọc */
    email: z.boolean(),
    consentHash: z.string().max(100).optional(),
  })
  .refine((v) => v.headhunt || v.affiliate, { message: "Bạn chọn ít nhất một kênh.", path: ["headhunt"] });
export type JobAlertInput = z.infer<typeof jobAlertInputSchema>;

/**
 * Câu người dùng tích khi bật email báo việc. Mã băm của câu này lưu trong `ConsentRecord` loại `COLLABORATOR_JOB_ALERT`;
 * máy chủ dựng lại và từ chối nếu khác bản người dùng đã đọc. Đổi chữ ở đây là đổi nội dung đồng ý: phải sửa test mã băm
 * (tests/unit/job-alert.test.ts), người dùng đồng ý lại và Chính sách bảo mật khớp.
 */
export function alertConsentText(company: string): string {
  return `Tôi đồng ý để ${company} gửi email báo việc mới khớp tiêu chí theo dõi của tôi về địa chỉ email đăng nhập của tài khoản này, tối đa một email mỗi ngày. Email ghi tên việc và tên công ty của các tin đang tuyển. Tôi tắt được bất cứ lúc nào bằng liên kết tắt trong mỗi email hoặc ở mục Theo dõi việc trong khu Cộng tác viên; tắt hoặc xoá tiêu chí thì ${company} ngừng gửi.`;
}

export const ALERT_CONSENT_STALE_MESSAGE = "Nội dung đồng ý vừa được cập nhật. Bạn tải lại trang, đọc lại rồi lưu nhé.";

/**
 * Tình trạng email báo việc của một người:
 * - `off`: chưa bật; `on`: đang gửi;
 * - `paused`: đã bật nhưng phần email (hoặc cả tính năng) đang đóng;
 * - `reconsent`: câu đồng ý đã đổi so với bản người này tích, phải đọc và tích lại;
 * - `optout`: người này huỷ nhận email từ trang SAU khi bật báo việc (lời từ chối sau thắng), tích lại là đồng ý mới;
 * - `blocked`: địa chỉ nằm trong danh sách chặn vì thư dội, khiếu nại hoặc yêu cầu không liên hệ, không tự bật lại được.
 */
export type AlertEmailState = "off" | "on" | "paused" | "reconsent" | "optout" | "blocked";

/**
 * Địa chỉ email đăng nhập có bị chặn nhận email báo việc không. Chặn do chính người dùng huỷ nhận tin chỉ tính khi xảy ra
 * SAU lần đồng ý nhận báo việc gần nhất: lời từ chối sau thắng, còn tự bật báo việc sau khi đã huỷ tin giới thiệu là một
 * đồng ý mới, riêng cho mục này. Mọi lý do khác (thư dội, khiếu nại, "không liên hệ lại") luôn chặn.
 */
export function alertEmailBlock(
  suppression: { reason: string; createdAt: Date } | null,
  consentAt: Date | null,
  userOptOutReasons: readonly string[],
): "optout" | "blocked" | null {
  if (!suppression) return null;
  if (!userOptOutReasons.includes(suppression.reason)) return "blocked";
  return !consentAt || suppression.createdAt.getTime() >= consentAt.getTime() ? "optout" : null;
}

type SearchParams = Record<string, string | string[] | undefined>;

/** Tiêu chí điền sẵn từ bộ lọc đang xem ở chợ việc (`followQuery`). Chỉ là gợi ý cho form, chưa lưu gì. */
export function criteriaFromQuery(sp: SearchParams): Partial<MarketCriteria> | null {
  const get = (name: string) => {
    const v = sp[name];
    return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
  };
  const field = get(MARKET_PARAMS.field);
  const province = get(MARKET_PARAMS.province);
  const out: Partial<MarketCriteria> = {
    ...(isSlug(field) ? { fields: [field] } : {}),
    ...(isSlug(province) ? { provinces: [province] } : {}),
    ...(stepOf(COMMISSION_STEPS, get(MARKET_PARAMS.minCommission))
      ? { minCommission: stepOf(COMMISSION_STEPS, get(MARKET_PARAMS.minCommission)) }
      : {}),
    ...(stepOf(SALARY_STEPS, get(MARKET_PARAMS.minSalary))
      ? { minSalary: stepOf(SALARY_STEPS, get(MARKET_PARAMS.minSalary)) }
      : {}),
  };
  return Object.keys(out).length ? out : null;
}

/** Hai bộ tiêu chí có giống nhau không (thứ tự chọn không tính). Đổi tiêu chí thì mốc báo việc tính lại từ lúc đổi. */
export function sameCriteria(a: JobAlertCriteria, b: JobAlertCriteria): boolean {
  const key = (c: JobAlertCriteria) =>
    JSON.stringify([
      [...c.fields].sort(),
      [...c.provinces].sort(),
      c.minCommission,
      c.minSalary,
      c.headhunt,
      c.affiliate,
    ]);
  return key(a) === key(b);
}

export type AlertJob = {
  postingId: string;
  slug: string;
  title: string;
  company: string;
  fieldSlug: string;
  provinceSlugs: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  commissionVnd: number;
  deadline: Date | null;
  /** Kênh đang mở cho người xem (đã tới giờ mở theo hạng) */
  channels: AlertChannel[];
  /** Lúc việc bắt đầu mở cho người xem ở kênh sớm nhất trong các kênh họ theo dõi */
  availableAt: Date;
  replacement: boolean;
};

/** Một việc ở một kênh, trước khi gộp theo tin. `availableAt` > hiện tại = chưa tới giờ mở cho hạng của người xem. */
export type ChannelJob = Omit<AlertJob, "channels"> & { channel: AlertChannel };

/**
 * Gộp việc của hai kênh thành danh sách theo dõi: chỉ kênh người dùng chọn, chỉ việc đã mở cho họ và đạt tiêu chí. Một
 * tin mở ở cả hai kênh chỉ hiện một dòng; hoa hồng lấy mức của kênh mở sớm nhất (hai kênh cùng tin thì cùng mức phí).
 * Việc cần người thay thế đứng đầu, sau đó việc mở gần đây trước.
 */
export function matchAlertJobs(rows: readonly ChannelJob[], c: JobAlertCriteria, now: Date): AlertJob[] {
  const byPosting = new Map<string, AlertJob>();
  for (const r of rows) {
    if (!c[r.channel] || r.availableAt > now || !meetsCriteria(r, c)) continue;
    const { channel, ...job } = r;
    const had = byPosting.get(r.postingId);
    if (!had) byPosting.set(r.postingId, { ...job, channels: [channel] });
    else
      byPosting.set(r.postingId, {
        ...(job.availableAt < had.availableAt ? job : had),
        channels: [...had.channels, channel],
        replacement: had.replacement || job.replacement,
      });
  }
  return [...byPosting.values()].sort(
    (a, b) => Number(b.replacement) - Number(a.replacement) || b.availableAt.getTime() - a.availableAt.getTime(),
  );
}

const DAY_MS = 86_400_000;

export const isNewJob = (job: Pick<AlertJob, "availableAt">, now: Date): boolean =>
  now.getTime() - job.availableAt.getTime() < ALERT_NEW_DAYS * DAY_MS;

/** Việc mở cho người xem sau lần báo gần nhất: đây là các việc đưa vào email kế tiếp. */
export const jobsSince = (jobs: readonly AlertJob[], since: Date): AlertJob[] =>
  jobs.filter((j) => j.availableAt > since);

/** Đã đủ khoảng cách kể từ email trước chưa. */
export const alertDue = (notifiedAt: Date, now: Date): boolean =>
  now.getTime() - notifiedAt.getTime() >= ALERT_MIN_GAP_HOURS * 3_600_000;

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Dòng liệt kê việc trong email: "Tên việc (Công ty); ..." và "và N việc khác" khi dài. Tên là nội dung tin công khai. */
export function alertEmailJobs(jobs: readonly Pick<AlertJob, "title" | "company">[]): string {
  const shown = jobs.slice(0, ALERT_EMAIL_MAX_JOBS).map((j) => `${oneLine(j.title)} (${oneLine(j.company)})`);
  const rest = jobs.length - shown.length;
  return shown.join("; ") + (rest > 0 ? ` và ${rest} việc khác` : "");
}

type Named = { slug: string; name: string };

/** Mô tả tiêu chí bằng chữ, để người dùng đọc lại mình đang theo dõi gì. */
export function describeCriteria(
  c: JobAlertCriteria,
  catalog: { fields: readonly Named[]; provinces: readonly Named[] },
): string[] {
  const names = (slugs: readonly string[], all: readonly Named[]) =>
    slugs.map((s) => all.find((x) => x.slug === s)?.name ?? s).join(", ");
  return [
    `Kênh: ${ALERT_CHANNELS.filter((ch) => c[ch.key])
      .map((ch) => ch.label)
      .join(", ")}`,
    `Ngành: ${c.fields.length ? names(c.fields, catalog.fields) : "tất cả"}`,
    `Nơi làm việc: ${c.provinces.length ? names(c.provinces, catalog.provinces) : "tất cả"}`,
    ...(c.minCommission ? [`Hoa hồng từ ${c.minCommission} triệu`] : []),
    ...(c.minSalary ? [`Lương từ ${c.minSalary} triệu/tháng`] : []),
  ];
}
