import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toDateInputValue } from "@/lib/format";
import { buildDailySeries, conversionRate, dayKeys, type DailyPoint, type StatsPeriod } from "@/lib/employer-stats";
import { SERVER_VISITOR } from "@/server/tracking/collect";

/**
 * Thống kê tin tuyển dụng của một người đăng: lượt xem trang tin (từ đo lường first-party, đã loại bot, không có
 * danh tính người xem) và số hồ sơ. Chỉ là số tổng hợp - không đọc nội dung hồ sơ, tên hay CV. Không đếm "người xem
 * duy nhất" vì mã người xem đổi mỗi ngày nên cộng lại sẽ đếm trùng.
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export type PostingStat = {
  id: string;
  title: string;
  status: string;
  views: number;
  applications: number;
  /** Hồ sơ / lượt xem (0..1); null khi chưa có lượt xem */
  rate: number | null;
};

export type EmployerStats = {
  days: number;
  totals: { views: number; applications: number; rate: number | null };
  postings: PostingStat[];
  daily: DailyPoint[];
};

/** Mốc 0 giờ (giờ Việt Nam) của ngày đầu tiên trong khoảng `days` ngày gần nhất tính cả hôm nay. */
function periodStart(now: Date, days: number): Date {
  const todayVn = new Date(Math.floor((now.getTime() + VN_OFFSET_MS) / 86_400_000) * 86_400_000 - VN_OFFSET_MS);
  return new Date(todayVn.getTime() - (days - 1) * 86_400_000);
}

export async function employerStats(
  ownerId: string,
  period: StatsPeriod,
  now: Date = new Date(),
): Promise<EmployerStats> {
  const since = periodStart(now, period);
  const postings = await db.jobPosting.findMany({
    where: { employer: { ownerId } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, slug: true, title: true, status: true },
    take: 200,
  });
  const keys = dayKeys(now, period);
  if (!postings.length) {
    return {
      days: period,
      totals: { views: 0, applications: 0, rate: null },
      postings: [],
      daily: buildDailySeries(keys, new Map(), new Map()),
    };
  }
  const paths = postings.map((p) => `/viec-lam/${p.slug}`);
  const idByPath = new Map(paths.map((path, i) => [path, postings[i].id]));

  const [viewRows, applications] = await Promise.all([
    db.$queryRaw<Array<{ path: string; day: string; n: number }>>(Prisma.sql`
      SELECT e."path" AS path,
             to_char(e."ts" + interval '7 hours', 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS n
      FROM "AnalyticsEvent" e
      WHERE e.name = 'page_view' AND e."path" IN (${Prisma.join(paths)})
        AND e."ts" >= ${since} AND e."visitorId" <> ${SERVER_VISITOR}
      GROUP BY 1, 2`),
    // Hồ sơ còn hiệu lực lẫn đã rút đều là lượt ứng tuyển đã xảy ra; chỉ loại ứng viên đã xoá tài khoản
    db.jobApplication.findMany({
      where: {
        postingId: { in: postings.map((p) => p.id) },
        createdAt: { gte: since },
        heldAt: null,
        applicant: { status: "ACTIVE" },
      },
      select: { postingId: true, createdAt: true },
    }),
  ]);

  const viewsByPosting = new Map<string, number>();
  const viewsByDay = new Map<string, number>();
  for (const r of viewRows) {
    const id = idByPath.get(r.path);
    if (!id) continue;
    viewsByPosting.set(id, (viewsByPosting.get(id) ?? 0) + r.n);
    viewsByDay.set(r.day, (viewsByDay.get(r.day) ?? 0) + r.n);
  }
  const appsByPosting = new Map<string, number>();
  const appsByDay = new Map<string, number>();
  for (const a of applications) {
    appsByPosting.set(a.postingId, (appsByPosting.get(a.postingId) ?? 0) + 1);
    const day = toDateInputValue(a.createdAt);
    appsByDay.set(day, (appsByDay.get(day) ?? 0) + 1);
  }

  const rows: PostingStat[] = postings
    .map((p) => {
      const views = viewsByPosting.get(p.id) ?? 0;
      const apps = appsByPosting.get(p.id) ?? 0;
      return {
        id: p.id,
        title: p.title,
        status: p.status,
        views,
        applications: apps,
        rate: conversionRate(apps, views),
      };
    })
    .filter((r) => r.views > 0 || r.applications > 0 || r.status === "PUBLISHED")
    .sort((a, b) => b.views - a.views || b.applications - a.applications);
  const views = rows.reduce((n, r) => n + r.views, 0);
  const apps = rows.reduce((n, r) => n + r.applications, 0);
  return {
    days: period,
    totals: { views, applications: apps, rate: conversionRate(apps, views) },
    postings: rows,
    daily: buildDailySeries(keys, viewsByDay, appsByDay),
  };
}
