/**
 * Thống kê tin tuyển dụng cho người đăng: chỉ là số tổng hợp (lượt xem trang tin, số hồ sơ), không có dữ liệu cá nhân.
 * Phần thuần (không DB) để test được; truy vấn nằm ở src/server/jobposting/stats.ts.
 */
import { toDateInputValue } from "@/lib/format";

const DAY_MS = 86_400_000;

export const STATS_PERIODS = [7, 30, 90] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];
export const DEFAULT_STATS_PERIOD: StatsPeriod = 30;

export function parseStatsPeriod(value: string | undefined | null): StatsPeriod {
  const n = Number(value);
  return (STATS_PERIODS as readonly number[]).includes(n) ? (n as StatsPeriod) : DEFAULT_STATS_PERIOD;
}

/** Các ngày (yyyy-MM-dd, giờ Việt Nam) của `days` ngày gần nhất, cũ → mới, ngày cuối là hôm nay. */
export function dayKeys(now: Date, days: number): string[] {
  return Array.from({ length: days }, (_, i) => toDateInputValue(new Date(now.getTime() - (days - 1 - i) * DAY_MS)));
}

export type DailyPoint = { day: string; views: number; applications: number };

/** Điền 0 cho ngày không có số liệu để biểu đồ liên tục. */
export function buildDailySeries(
  keys: readonly string[],
  views: ReadonlyMap<string, number>,
  applications: ReadonlyMap<string, number>,
): DailyPoint[] {
  return keys.map((day) => ({ day, views: views.get(day) ?? 0, applications: applications.get(day) ?? 0 }));
}

/** Tỉ lệ hồ sơ trên lượt xem (0..1); null khi chưa có lượt xem. Có thể vượt 1 nếu lượt xem bị thiếu (người chặn theo dõi). */
export function conversionRate(applications: number, views: number): number | null {
  return views > 0 ? applications / views : null;
}

/** Các bước của hồ sơ trong bảng tiến độ, theo thứ tự phễu. Mỗi hồ sơ đếm đúng một lần, ở bước đang đứng. */
export const PROGRESS_STEPS = [
  { key: "waiting", label: "Chờ trả lời", statuses: ["SUBMITTED", "VIEWED"] },
  { key: "shortlisted", label: "Rút gọn", statuses: ["SHORTLISTED"] },
  { key: "interview", label: "Phỏng vấn", statuses: ["INTERVIEW"] },
  { key: "offer", label: "Đề nghị", statuses: ["OFFERED"] },
  { key: "hired", label: "Nhận việc", statuses: ["HIRED"] },
  { key: "rejected", label: "Chưa phù hợp", statuses: ["REJECTED"] },
] as const;
export type ProgressStep = (typeof PROGRESS_STEPS)[number]["key"];

export type FeeMilestone = { collectVnd: number; collectedAt: Date | null; cancelledAt: Date | null };

export type PostingProgressInput = {
  headcount: number;
  /** Lúc tin bắt đầu hiển thị; null = chưa từng hiển thị */
  publishedAt: Date | null;
  /** Hồ sơ nhà tuyển dụng thấy được (đã bỏ hồ sơ đang giữ và hồ sơ đã rút) */
  applications: { status: string; statusAt: Date; referred: boolean }[];
  /** null = tin không mở tuyển hộ */
  service: { feeVnd: number; open: boolean; collaborators: number; placements: FeeMilestone[][] } | null;
};

export type PostingProgress = {
  steps: Record<ProgressStep, number>;
  total: number;
  referred: number;
  hired: number;
  remaining: number;
  daysOpen: number | null;
  /** Số ngày từ lúc tin hiển thị tới lúc nhận người đầu tiên; null = chưa nhận ai */
  daysToFirstHire: number | null;
  service: {
    open: boolean;
    collaborators: number;
    feePerHire: number;
    /** Phí nếu cộng tác viên giới thiệu đủ số người đang cần */
    feeIfFilled: number;
    /** Người do cộng tác viên giới thiệu đã được chốt đi làm */
    placed: number;
    /** Phí theo lịch của các lượt đi làm, gồm cả mốc chưa tới (bỏ mốc đã huỷ), và phần đã trả */
    feeDue: number;
    feePaid: number;
    /** Tiền đã trả sớm cho mốc bị huỷ (người đi làm nghỉ trước mốc): được hoàn hoặc trừ vào đợt sau */
    feeCredit: number;
  } | null;
};

const daysBetween = (from: Date, to: Date) => Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));

/** Tiến độ một tin: chỉ là số đếm và tiền phí, không có tên ứng viên hay tên cộng tác viên. */
export function postingProgress(p: PostingProgressInput, now: Date): PostingProgress {
  const steps = Object.fromEntries(
    PROGRESS_STEPS.map((s) => [
      s.key,
      p.applications.filter((a) => (s.statuses as readonly string[]).includes(a.status)).length,
    ]),
  ) as Record<ProgressStep, number>;
  const hires = p.applications.filter((a) => a.status === "HIRED").map((a) => a.statusAt.getTime());
  const live = p.service?.placements.flat().filter((m) => !m.cancelledAt) ?? [];
  const sum = (rows: FeeMilestone[]) => rows.reduce((n, m) => n + m.collectVnd, 0);
  return {
    steps,
    total: p.applications.length,
    referred: p.applications.filter((a) => a.referred).length,
    hired: steps.hired,
    remaining: Math.max(0, p.headcount - steps.hired),
    daysOpen: p.publishedAt ? daysBetween(p.publishedAt, now) : null,
    daysToFirstHire: p.publishedAt && hires.length ? daysBetween(p.publishedAt, new Date(Math.min(...hires))) : null,
    service: p.service
      ? {
          open: p.service.open,
          collaborators: p.service.collaborators,
          feePerHire: p.service.feeVnd,
          feeIfFilled: p.service.feeVnd * p.headcount,
          placed: p.service.placements.length,
          feeDue: sum(live),
          feePaid: sum(live.filter((m) => m.collectedAt)),
          feeCredit: sum(p.service.placements.flat().filter((m) => m.cancelledAt && m.collectedAt)),
        }
      : null,
  };
}
