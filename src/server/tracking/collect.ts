import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { hmac } from "@/lib/crypto";
import { classifyChannel, hostOf } from "./channel";
import { isBot, parseUa } from "./ua";
import type { ConsentState } from "./events";

/**
 * Ghi sự kiện phân tích first-party.
 * - Chưa đồng ý Phân tích: visitorId = HMAC(ip|UA|ngày VN) - xoay mỗi ngày, không cookie, không userId, không lưu IP.
 * - Đã đồng ý: visitorId/sessionId từ cookie aicv_vid / aicv_sid, gắn userId.
 */

/** visitorId dành cho sự kiện từ job nền - bị loại khỏi thống kê lưu lượng. */
export const SERVER_VISITOR = "server";
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
export const VISITOR_MAX_AGE = 60 * 60 * 24 * 395; // ~13 tháng

export type HitContext = {
  ip: string | null;
  userAgent: string | null;
  country: string | null;
  consent: ConsentState;
  vidCookie: string | null;
  sidCookie: string | null;
  userId?: string | null;
  siteHost?: string | null;
  /** Sự kiện từ job nền (không có request): gom vào visitor/session "server", loại khỏi số liệu lưu lượng. */
  serverJob?: boolean;
};

export type HitInput = {
  name: string;
  eventId?: string | null;
  path: string;
  title?: string | null;
  referrer?: string | null;
  utm?: { source?: string; medium?: string; campaign?: string; term?: string; content?: string } | null;
  clickIdType?: "gclid" | "fbclid" | "ttclid" | null;
  engagementMs?: number | null;
  value?: number | null;
  props?: Record<string, string | number | boolean> | null;
};

export type HitResult = {
  visitorId: string;
  sessionId: string;
  setVisitorCookie: string | null;
  setSessionCookie: string | null;
};

const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;

export function newId(): string {
  return randomBytes(16).toString("base64url");
}

function vnDateKey(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
}

export function anonymousVisitorId(ip: string | null, ua: string | null, d = new Date()): string {
  return `a_${hmac(`visitor|${ip ?? "-"}|${ua ?? "-"}|${vnDateKey(d)}`).slice(0, 30)}`;
}

function clip(v: string | null | undefined, n: number): string | null {
  if (!v) return null;
  const t = v.trim();
  return t ? t.slice(0, n) : null;
}

export async function recordHit(ctx: HitContext, hit: HitInput): Promise<HitResult | null> {
  if (!ctx.serverJob && isBot(ctx.userAgent)) return null;
  const now = new Date();
  const consented = ctx.consent.analytics;
  let visitorId: string;
  let isNewVisitor = false;
  let setVisitorCookie: string | null = null;

  if (ctx.serverJob) {
    await db.analyticsEvent.create({
      data: {
        ts: now,
        name: hit.name.slice(0, 40),
        eventId: clip(hit.eventId, 64),
        visitorId: SERVER_VISITOR,
        sessionId: SERVER_VISITOR,
        path: (hit.path || "/(server)").split("?")[0].slice(0, 300),
        value: typeof hit.value === "number" ? Math.round(hit.value) : null,
        props: (hit.props ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    return { visitorId: SERVER_VISITOR, sessionId: SERVER_VISITOR, setVisitorCookie: null, setSessionCookie: null };
  }

  if (consented) {
    if (ctx.vidCookie && ID_RE.test(ctx.vidCookie)) visitorId = ctx.vidCookie;
    else {
      visitorId = newId();
      isNewVisitor = true;
    }
    setVisitorCookie = visitorId;
  } else {
    visitorId = anonymousVisitorId(ctx.ip, ctx.userAgent, now);
  }

  let sessionId: string;
  let isSessionStart = false;
  if (consented && ctx.sidCookie && ID_RE.test(ctx.sidCookie)) {
    sessionId = ctx.sidCookie;
  } else {
    // Vừa đồng ý giữa phiên: nối tiếp phiên ẩn danh trước đó (giữ nguồn truy cập của phiên)
    const candidates = consented ? [visitorId, anonymousVisitorId(ctx.ip, ctx.userAgent, now)] : [visitorId];
    const last = await db.analyticsEvent.findFirst({
      where: { visitorId: { in: candidates }, ts: { gte: new Date(now.getTime() - SESSION_TIMEOUT_MS) } },
      orderBy: { ts: "desc" },
      select: { sessionId: true },
    });
    if (last) sessionId = last.sessionId;
    else {
      sessionId = consented ? newId() : `s_${hmac(`session|${visitorId}|${now.getTime()}`).slice(0, 28)}`;
      isSessionStart = true;
      if (!consented) {
        const seen = await db.analyticsEvent.findFirst({ where: { visitorId }, select: { id: true } });
        isNewVisitor = !seen;
      }
    }
  }

  const referrerHost = hostOf(hit.referrer);
  const ownHost = ctx.siteHost ?? hostOf(process.env.APP_URL);
  const externalRef = referrerHost && ownHost && referrerHost === ownHost.replace(/^www\./, "") ? null : referrerHost;
  const utm = hit.utm ?? {};
  const hasSource = Boolean(utm.source || utm.medium || externalRef || hit.clickIdType);
  const channel =
    isSessionStart || hasSource
      ? classifyChannel({
          utmSource: utm.source,
          utmMedium: utm.medium,
          utmCampaign: utm.campaign,
          referrerHost: externalRef,
          clickIdType: hit.clickIdType ?? null,
          siteHost: ownHost,
        })
      : null;
  const ua = parseUa(ctx.userAgent);

  await db.analyticsEvent.create({
    data: {
      ts: now,
      name: hit.name.slice(0, 40),
      eventId: clip(hit.eventId, 64),
      visitorId,
      sessionId,
      userId: consented ? (ctx.userId ?? null) : null,
      consented,
      isNewVisitor,
      isSessionStart,
      path: (hit.path || "/").split("?")[0].slice(0, 300),
      title: clip(hit.title, 200),
      referrerHost: externalRef,
      channel,
      utmSource: clip(utm.source, 100),
      utmMedium: clip(utm.medium, 100),
      utmCampaign: clip(utm.campaign, 150),
      utmTerm: clip(utm.term, 150),
      utmContent: clip(utm.content, 150),
      device: ua.device,
      browser: ua.browser,
      os: ua.os,
      country: clip(ctx.country, 2)?.toUpperCase() ?? null,
      engagementMs:
        typeof hit.engagementMs === "number" ? Math.max(0, Math.min(Math.round(hit.engagementMs), 3_600_000)) : null,
      value: typeof hit.value === "number" ? Math.round(hit.value) : null,
      props: (hit.props ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });

  return { visitorId, sessionId, setVisitorCookie, setSessionCookie: consented ? sessionId : null };
}
