import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { notPlatformUser } from "@/server/recruiting/platform";
import { toDateInputValue } from "@/lib/format";
import { SERVER_VISITOR } from "./collect";

/**
 * Truy vấn tổng hợp cho dashboard phân tích. Ngày tính theo giờ Việt Nam (UTC+7, không DST).
 * Mọi tham số qua Prisma.sql (có tham số hoá); tên chiều (dimension) chỉ lấy từ whitelist.
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const CONVERSIONS = ["jd_submitted", "sign_up", "profile_completed", "cv_created", "cv_downloaded"];

export type DateRange = { from: Date; to: Date; days: string[] };

/** Chuỗi YYYY-MM-DD theo giờ VN. */
export function vnDay(d: Date): string {
  return toDateInputValue(d);
}

/** Từ ngày (YYYY-MM-DD, giờ VN) đến ngày (bao gồm) → khoảng UTC [from, to). */
export function rangeFromDays(fromDay: string, toDay: string): DateRange {
  const from = new Date(Date.parse(`${fromDay}T00:00:00Z`) - VN_OFFSET_MS);
  const to = new Date(Date.parse(`${toDay}T00:00:00Z`) - VN_OFFSET_MS + 86_400_000);
  const days: string[] = [];
  for (let t = Date.parse(`${fromDay}T00:00:00Z`); t <= Date.parse(`${toDay}T00:00:00Z`); t += 86_400_000) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return { from, to, days };
}

/** Kỳ trước có cùng độ dài, liền kề. */
export function previousRange(r: DateRange): DateRange {
  const n = r.days.length;
  const lastPrev = new Date(Date.parse(`${r.days[0]}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const firstPrev = new Date(Date.parse(`${r.days[0]}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  return rangeFromDays(firstPrev, lastPrev);
}

const inRange = (r: DateRange) =>
  Prisma.sql`e."ts" >= ${r.from} AND e."ts" < ${r.to} AND e."visitorId" <> ${SERVER_VISITOR}`;

export type Overview = {
  users: number;
  newUsers: number;
  sessions: number;
  engagedSessions: number;
  pageviews: number;
  engagementMs: number;
  avgEngagementMs: number;
  engagementRate: number;
  signups: number;
  cvs: number;
  conversionRate: number;
};

export async function overview(r: DateRange): Promise<Overview> {
  const [base] = await db.$queryRaw<Array<{ users: number; newUsers: number; pageviews: number }>>(Prisma.sql`
    SELECT COUNT(DISTINCT e."visitorId")::int AS users,
           COUNT(DISTINCT e."visitorId") FILTER (WHERE e."isNewVisitor")::int AS "newUsers",
           COUNT(*) FILTER (WHERE e.name = 'page_view')::int AS pageviews
    FROM "AnalyticsEvent" e WHERE ${inRange(r)}`);
  const [sess] = await db.$queryRaw<Array<{ sessions: number; engaged: number; eng: number }>>(Prisma.sql`
    WITH s AS (
      SELECT e."sessionId",
             COUNT(*) FILTER (WHERE e.name = 'page_view') AS pv,
             COALESCE(SUM(e."engagementMs"), 0) AS eng,
             BOOL_OR(e.name IN (${Prisma.join(CONVERSIONS)})) AS conv
      FROM "AnalyticsEvent" e WHERE ${inRange(r)} GROUP BY e."sessionId")
    SELECT COUNT(*)::int AS sessions,
           COUNT(*) FILTER (WHERE pv >= 2 OR eng >= 10000 OR conv)::int AS engaged,
           COALESCE(SUM(eng), 0)::float8 AS eng
    FROM s`);
  const [signups, cvs] = await Promise.all([
    db.user.count({ where: { createdAt: { gte: r.from, lt: r.to }, ...notPlatformUser() } }),
    db.cvDocument.count({ where: { createdAt: { gte: r.from, lt: r.to } } }),
  ]);
  const users = base?.users ?? 0;
  const sessions = sess?.sessions ?? 0;
  const eng = Number(sess?.eng ?? 0);
  return {
    users,
    newUsers: base?.newUsers ?? 0,
    sessions,
    engagedSessions: sess?.engaged ?? 0,
    pageviews: base?.pageviews ?? 0,
    engagementMs: eng,
    avgEngagementMs: users ? eng / users : 0,
    engagementRate: sessions ? (sess?.engaged ?? 0) / sessions : 0,
    signups,
    cvs,
    conversionRate: users ? signups / users : 0,
  };
}

export type DailyPoint = {
  day: string;
  users: number;
  sessions: number;
  pageviews: number;
  signups: number;
  cvs: number;
};

export async function daily(r: DateRange): Promise<DailyPoint[]> {
  const traffic = await db.$queryRaw<
    Array<{ day: string; users: number; sessions: number; pageviews: number }>
  >(Prisma.sql`
    SELECT to_char(e."ts" + interval '7 hours', 'YYYY-MM-DD') AS day,
           COUNT(DISTINCT e."visitorId")::int AS users,
           COUNT(DISTINCT e."sessionId")::int AS sessions,
           COUNT(*) FILTER (WHERE e.name = 'page_view')::int AS pageviews
    FROM "AnalyticsEvent" e WHERE ${inRange(r)} GROUP BY 1`);
  const signups = await db.$queryRaw<Array<{ day: string; n: number }>>(Prisma.sql`
    SELECT to_char(u."createdAt" + interval '7 hours', 'YYYY-MM-DD') AS day, COUNT(*)::int AS n
    FROM "User" u WHERE u."createdAt" >= ${r.from} AND u."createdAt" < ${r.to} GROUP BY 1`);
  const cvs = await db.$queryRaw<Array<{ day: string; n: number }>>(Prisma.sql`
    SELECT to_char(c."createdAt" + interval '7 hours', 'YYYY-MM-DD') AS day, COUNT(*)::int AS n
    FROM "CvDocument" c WHERE c."createdAt" >= ${r.from} AND c."createdAt" < ${r.to} GROUP BY 1`);
  const t = new Map(traffic.map((x) => [x.day, x]));
  const s = new Map(signups.map((x) => [x.day, x.n]));
  const c = new Map(cvs.map((x) => [x.day, x.n]));
  return r.days.map((day) => ({
    day,
    users: t.get(day)?.users ?? 0,
    sessions: t.get(day)?.sessions ?? 0,
    pageviews: t.get(day)?.pageviews ?? 0,
    signups: s.get(day) ?? 0,
    cvs: c.get(day) ?? 0,
  }));
}

export async function realtime() {
  const since = new Date(Date.now() - 30 * 60 * 1000);
  const r = { from: since, to: new Date(Date.now() + 60_000), days: [] };
  const [total] = await db.$queryRaw<Array<{ users: number; views: number }>>(Prisma.sql`
    SELECT COUNT(DISTINCT e."visitorId")::int AS users, COUNT(*) FILTER (WHERE e.name = 'page_view')::int AS views
    FROM "AnalyticsEvent" e WHERE ${inRange(r)}`);
  const perMinute = await db.$queryRaw<Array<{ minute: Date; users: number }>>(Prisma.sql`
    SELECT date_trunc('minute', e."ts") AS minute, COUNT(DISTINCT e."visitorId")::int AS users
    FROM "AnalyticsEvent" e WHERE ${inRange(r)} GROUP BY 1 ORDER BY 1`);
  const pages = await db.$queryRaw<Array<{ path: string; users: number }>>(Prisma.sql`
    SELECT e.path, COUNT(DISTINCT e."visitorId")::int AS users
    FROM "AnalyticsEvent" e WHERE ${inRange(r)} AND e.name = 'page_view' GROUP BY 1 ORDER BY 2 DESC LIMIT 5`);
  const now = Date.now();
  const byMinute = new Map(perMinute.map((m) => [Math.floor((now - m.minute.getTime()) / 60_000), m.users]));
  const minutes = Array.from({ length: 30 }, (_, i) => ({ minutesAgo: 29 - i, users: byMinute.get(29 - i) ?? 0 }));
  return { users: total?.users ?? 0, views: total?.views ?? 0, minutes, pages };
}

export const ACQ_DIMENSIONS = {
  channel: { label: "Kênh", sql: Prisma.raw(`s.channel`) },
  source: { label: "Nguồn", sql: Prisma.raw(`s.source`) },
  sourceMedium: { label: "Nguồn / Phương tiện", sql: Prisma.raw(`s.source || ' / ' || s.medium`) },
  campaign: { label: "Chiến dịch", sql: Prisma.raw(`s.campaign`) },
  landing: { label: "Trang đích", sql: Prisma.raw(`s.landing`) },
} as const;
export type AcqDimension = keyof typeof ACQ_DIMENSIONS;

export type AcqRow = { key: string; sessions: number; users: number; engaged: number; signups: number; cvs: number };

export async function acquisition(r: DateRange, dim: AcqDimension, limit = 50): Promise<AcqRow[]> {
  const d = ACQ_DIMENSIONS[dim].sql;
  return db.$queryRaw<AcqRow[]>(Prisma.sql`
    WITH starts AS (
      SELECT DISTINCT ON (e."sessionId") e."sessionId", e."visitorId",
             COALESCE(e.channel, 'Direct') AS channel,
             COALESCE(e."utmSource", e."referrerHost", '(direct)') AS source,
             COALESCE(e."utmMedium", CASE WHEN e."referrerHost" IS NOT NULL THEN 'referral' ELSE '(none)' END) AS medium,
             COALESCE(e."utmCampaign", '(not set)') AS campaign,
             e.path AS landing
      FROM "AnalyticsEvent" e WHERE ${inRange(r)} AND e.name <> 'user_engagement'
      ORDER BY e."sessionId", e."ts" ASC),
    agg AS (
      SELECT e."sessionId",
             COUNT(*) FILTER (WHERE e.name = 'page_view') AS pv,
             COALESCE(SUM(e."engagementMs"), 0) AS eng,
             COUNT(*) FILTER (WHERE e.name = 'sign_up') AS signups,
             COUNT(*) FILTER (WHERE e.name = 'cv_created') AS cvs
      FROM "AnalyticsEvent" e WHERE ${inRange(r)} GROUP BY e."sessionId")
    SELECT ${d} AS key,
           COUNT(*)::int AS sessions,
           COUNT(DISTINCT s."visitorId")::int AS users,
           COUNT(*) FILTER (WHERE a.pv >= 2 OR a.eng >= 10000 OR a.signups > 0 OR a.cvs > 0)::int AS engaged,
           COALESCE(SUM(a.signups), 0)::int AS signups,
           COALESCE(SUM(a.cvs), 0)::int AS cvs
    FROM starts s JOIN agg a USING ("sessionId")
    GROUP BY 1 ORDER BY sessions DESC LIMIT ${limit}`);
}

export async function pages(r: DateRange, limit = 50) {
  return db.$queryRaw<
    Array<{ path: string; title: string | null; views: number; users: number; eng: number }>
  >(Prisma.sql`
    SELECT e.path, MAX(e.title) AS title,
           COUNT(*) FILTER (WHERE e.name = 'page_view')::int AS views,
           COUNT(DISTINCT e."visitorId")::int AS users,
           COALESCE(SUM(e."engagementMs"), 0)::float8 AS eng
    FROM "AnalyticsEvent" e WHERE ${inRange(r)} AND e.name IN ('page_view', 'user_engagement')
    GROUP BY e.path ORDER BY views DESC LIMIT ${limit}`);
}

export const TECH_DIMENSIONS = {
  device: Prisma.raw(`e.device`),
  browser: Prisma.raw(`e.browser`),
  os: Prisma.raw(`e.os`),
  country: Prisma.raw(`e.country`),
} as const;
export type TechDimension = keyof typeof TECH_DIMENSIONS;

export async function tech(r: DateRange, dim: TechDimension, limit = 20) {
  return db.$queryRaw<Array<{ key: string | null; users: number; sessions: number }>>(Prisma.sql`
    SELECT ${TECH_DIMENSIONS[dim]} AS key, COUNT(DISTINCT e."visitorId")::int AS users, COUNT(DISTINCT e."sessionId")::int AS sessions
    FROM "AnalyticsEvent" e WHERE ${inRange(r)} GROUP BY 1 ORDER BY users DESC LIMIT ${limit}`);
}

export async function eventCounts(r: DateRange) {
  return db.$queryRaw<Array<{ name: string; count: number; users: number }>>(Prisma.sql`
    SELECT e.name, COUNT(*)::int AS count, COUNT(DISTINCT e."visitorId")::int AS users
    FROM "AnalyticsEvent" e WHERE e."ts" >= ${r.from} AND e."ts" < ${r.to} GROUP BY 1 ORDER BY 2 DESC`);
}

export type FunnelStep = { key: string; label: string; value: number };

/** Phễu: Truy cập → Đăng ký → Hoàn thiện hồ sơ → Tạo CV → Tải PDF (nhóm người đăng ký trong kỳ). */
export async function funnel(r: DateRange): Promise<FunnelStep[]> {
  const [visitors] = await db.$queryRaw<Array<{ n: number }>>(Prisma.sql`
    SELECT COUNT(DISTINCT e."visitorId")::int AS n FROM "AnalyticsEvent" e WHERE ${inRange(r)} AND e.name = 'page_view'`);
  const cohort = { createdAt: { gte: r.from, lt: r.to }, ...notPlatformUser() };
  const [signups, profiles, withCv, downloads] = await Promise.all([
    db.user.count({ where: cohort }),
    db.user.count({ where: { ...cohort, profile: { isComplete: true } } }),
    db.user.count({ where: { ...cohort, cvs: { some: {} } } }),
    db.$queryRaw<Array<{ n: number }>>(Prisma.sql`
      SELECT COUNT(DISTINCT COALESCE(e."userId", e."visitorId"))::int AS n
      FROM "AnalyticsEvent" e WHERE e."ts" >= ${r.from} AND e."ts" < ${r.to} AND e.name = 'cv_downloaded'`),
  ]);
  return [
    { key: "visit", label: "Truy cập", value: visitors?.n ?? 0 },
    { key: "signup", label: "Đăng ký", value: signups },
    { key: "profile", label: "Hoàn thiện hồ sơ", value: profiles },
    { key: "cv", label: "Tạo CV", value: withCv },
    { key: "download", label: "Tải PDF", value: downloads[0]?.n ?? 0 },
  ];
}

// ---------- Nguồn ứng viên (Acquisition, first-touch) ----------

export const SOURCE_DIMENSIONS = {
  channel: { label: "Kênh", sql: Prisma.raw(`COALESCE(a.channel, 'Không rõ')`) },
  source: { label: "Nguồn (utm_source)", sql: Prisma.raw(`COALESCE(a."utmSource", a."referrerHost", '(direct)')`) },
  medium: { label: "Phương tiện (utm_medium)", sql: Prisma.raw(`COALESCE(a."utmMedium", '(none)')`) },
  campaign: { label: "Chiến dịch (utm_campaign)", sql: Prisma.raw(`COALESCE(a."utmCampaign", '(not set)')`) },
  content: { label: "Nội dung (utm_content)", sql: Prisma.raw(`COALESCE(a."utmContent", '(not set)')`) },
  landing: { label: "Trang đích", sql: Prisma.raw(`COALESCE(a."landingPath", '(không rõ)')`) },
} as const;
export type SourceDimension = keyof typeof SOURCE_DIMENSIONS;

export type SourceRow = {
  key: string;
  signups: number;
  profiles: number;
  withCv: number;
  cvs: number;
  marketing: number;
};

export async function candidateSources(r: DateRange, dim: SourceDimension): Promise<SourceRow[]> {
  return db.$queryRaw<SourceRow[]>(Prisma.sql`
    SELECT ${SOURCE_DIMENSIONS[dim].sql} AS key,
           COUNT(*)::int AS signups,
           COUNT(*) FILTER (WHERE p."isComplete")::int AS profiles,
           COUNT(*) FILTER (WHERE COALESCE(c.cnt, 0) > 0)::int AS "withCv",
           COALESCE(SUM(c.cnt), 0)::int AS cvs,
           COUNT(*) FILTER (WHERE u."marketingEmail" OR u."marketingZns")::int AS marketing
    FROM "User" u
    LEFT JOIN "Acquisition" a ON a."userId" = u.id
    LEFT JOIN "CandidateProfile" p ON p."userId" = u.id
    LEFT JOIN (SELECT "userId", COUNT(*) AS cnt FROM "CvDocument" GROUP BY "userId") c ON c."userId" = u.id
    WHERE u."createdAt" >= ${r.from} AND u."createdAt" < ${r.to} AND u.status <> 'DELETED'
    GROUP BY 1 ORDER BY signups DESC LIMIT 100`);
}

export async function candidateSourcesDaily(r: DateRange) {
  const rows = await db.$queryRaw<Array<{ day: string; channel: string; n: number }>>(Prisma.sql`
    SELECT to_char(u."createdAt" + interval '7 hours', 'YYYY-MM-DD') AS day, COALESCE(a.channel, 'Không rõ') AS channel, COUNT(*)::int AS n
    FROM "User" u LEFT JOIN "Acquisition" a ON a."userId" = u.id
    WHERE u."createdAt" >= ${r.from} AND u."createdAt" < ${r.to} AND u.status <> 'DELETED'
    GROUP BY 1, 2`);
  return rows;
}
