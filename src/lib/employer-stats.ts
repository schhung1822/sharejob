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
