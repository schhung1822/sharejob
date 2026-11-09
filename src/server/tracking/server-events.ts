import "server-only";
import { clientIp } from "@/lib/client-ip";
import { cookies, headers } from "next/headers";
import { getContact } from "@/server/profile/repo";
import { getServerSecrets, recordSendStatus, type TrackingConfig } from "./config";
import { newId, recordHit, type HitContext, type HitInput } from "./collect";
import {
  COOKIE_CONSENT,
  COOKIE_SESSION,
  COOKIE_VISITOR,
  TRACK_EVENTS,
  parseConsent,
  type TrackEventName,
} from "./events";
import { sendMetaEvent, type AdsEventInput } from "./meta-capi";
import { sendTiktokEvent } from "./tiktok";
import { hostOf, stripUrlForAds } from "./channel";

/**
 * Ghi sự kiện chuyển đổi phía server.
 * - Có request (server action / route handler): đọc cookie đồng ý, ghi first-party, gửi Meta CAPI / TikTok
 *   Events API nếu người dùng đồng ý Quảng cáo.
 * - Không có request (job): chỉ ghi first-party ẩn danh.
 * Không bao giờ ném lỗi - tracking không được làm hỏng luồng chính.
 */

export type RequestTrackingContext = HitContext & {
  url: string | null;
  referrer: string | null;
  fbp: string | null;
  fbc: string | null;
  ttp: string | null;
};

export async function readRequestContext(): Promise<RequestTrackingContext | null> {
  try {
    const h = await headers();
    const c = await cookies();
    const ip = clientIp(h);
    return {
      ip,
      userAgent: h.get("user-agent"),
      country: h.get("cf-ipcountry") || h.get("x-vercel-ip-country") || h.get("x-country-code") || null,
      consent: parseConsent(c.get(COOKIE_CONSENT)?.value),
      vidCookie: c.get(COOKIE_VISITOR)?.value ?? null,
      sidCookie: c.get(COOKIE_SESSION)?.value ?? null,
      siteHost: hostOf(process.env.APP_URL) ?? h.get("host"),
      url: h.get("referer"),
      referrer: null,
      fbp: c.get("_fbp")?.value ?? null,
      fbc: c.get("_fbc")?.value ?? null,
      ttp: c.get("_ttp")?.value ?? null,
    };
  } catch {
    return null;
  }
}

/** Gửi sự kiện quảng cáo phía server (CAPI/Events API). Gọi được từ collector và trackServerEvent. */
export async function forwardAdsEvent(
  ctx: RequestTrackingContext,
  name: TrackEventName,
  eventId: string,
  opts: { userId?: string | null; value?: number | null; contentName?: string | null; config?: TrackingConfig } = {},
) {
  const def = TRACK_EVENTS[name];
  if (!def.conversion || !ctx.consent.marketing) return;
  const { config, metaToken, tiktokToken } = await getServerSecrets();
  const wantsMeta = Boolean(
    config.metaEnabled && config.metaCapiEnabled && metaToken && config.metaPixelId && def.meta,
  );
  const wantsTiktok = Boolean(
    config.tiktokEnabled && config.tiktokApiEnabled && tiktokToken && config.tiktokPixelId && def.tiktok,
  );
  if (!wantsMeta && !wantsTiktok) return;

  let identifiers: AdsEventInput["identifiers"] = null;
  if (config.sendHashedIdentifiers && opts.userId) {
    const contact = await getContact(opts.userId).catch(() => null);
    identifiers = { email: contact?.email ?? null, phone: contact?.phone ?? null, externalId: opts.userId };
  }
  const base: Omit<AdsEventInput, "eventName"> = {
    eventId,
    eventTime: Math.floor(Date.now() / 1000),
    url: stripUrlForAds(ctx.url),
    referrer: stripUrlForAds(ctx.referrer),
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    fbp: ctx.fbp,
    fbc: ctx.fbc,
    ttp: ctx.ttp,
    value: opts.value ?? null,
    contentName: opts.contentName ?? null,
    identifiers,
  };
  const jobs: Promise<void>[] = [];
  if (wantsMeta) {
    jobs.push(
      sendMetaEvent({
        pixelId: config.metaPixelId,
        token: metaToken as string,
        apiVersion: config.metaApiVersion,
        event: { ...base, eventName: def.meta as string },
        testEventCode: config.metaTestEventCode || null,
      }).then((r) =>
        recordSendStatus("meta", {
          at: new Date().toISOString(),
          ok: r.ok,
          event: def.meta as string,
          error: r.error ?? null,
        }),
      ),
    );
  }
  if (wantsTiktok) {
    jobs.push(
      sendTiktokEvent({
        pixelId: config.tiktokPixelId,
        token: tiktokToken as string,
        event: { ...base, eventName: def.tiktok as string },
        testEventCode: config.tiktokTestEventCode || null,
      }).then((r) =>
        recordSendStatus("tiktok", {
          at: new Date().toISOString(),
          ok: r.ok,
          event: def.tiktok as string,
          error: r.error ?? null,
        }),
      ),
    );
  }
  await Promise.allSettled(jobs);
}

/**
 * Ghi sự kiện chuyển đổi phía server. Trả về eventId để client bắn pixel cùng id (khử trùng lặp).
 * Dùng: `const eventId = await trackServerEvent("cv_created", { userId })`
 */
export async function trackServerEvent(
  name: TrackEventName,
  opts: {
    userId?: string | null;
    eventId?: string | null;
    value?: number | null;
    path?: string | null;
    props?: Record<string, string | number | boolean> | null;
    contentName?: string | null;
  } = {},
): Promise<string> {
  const eventId = opts.eventId || newId();
  try {
    const ctx = await readRequestContext();
    let path = opts.path ?? null;
    if (!path && ctx?.url) {
      try {
        path = new URL(ctx.url).pathname;
      } catch {
        path = null;
      }
    }
    const hit: HitInput = {
      name,
      eventId,
      path: path ?? "/(server)",
      value: opts.value ?? null,
      props: opts.props ?? null,
    };
    if (ctx) {
      await recordHit({ ...ctx, userId: opts.userId ?? null }, hit);
      await forwardAdsEvent(ctx, name, eventId, {
        userId: opts.userId,
        value: opts.value,
        contentName: opts.contentName,
      });
    } else {
      await recordHit(
        {
          ip: null,
          userAgent: null,
          country: null,
          consent: { analytics: false, marketing: false },
          vidCookie: null,
          sidCookie: null,
          serverJob: true,
        },
        hit,
      );
    }
  } catch (e) {
    console.error("[tracking] trackServerEvent lỗi:", e instanceof Error ? e.message : e);
  }
  return eventId;
}
