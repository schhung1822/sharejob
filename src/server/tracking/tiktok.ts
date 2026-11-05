import "server-only";
import { tiktokHashedIdentifiers } from "./identifiers";
import type { AdsEventInput } from "./meta-capi";

/** TikTok Events API v1.3 - POST https://business-api.tiktok.com/open_api/v1.3/event/track/ */

export function buildTiktokPayload(pixelId: string, e: AdsEventInput, testEventCode?: string | null) {
  const user: Record<string, unknown> = {};
  if (e.ip) user.ip = e.ip;
  if (e.userAgent) user.user_agent = e.userAgent;
  if (e.ttp) user.ttp = e.ttp;
  if (e.ttclid) user.ttclid = e.ttclid;
  if (e.identifiers) Object.assign(user, tiktokHashedIdentifiers(e.identifiers));
  const properties: Record<string, unknown> = {};
  if (typeof e.value === "number") {
    properties.value = e.value;
    properties.currency = e.currency ?? "VND";
  }
  if (e.contentName) properties.content_name = e.contentName;
  const body: Record<string, unknown> = {
    event_source: "web",
    event_source_id: pixelId,
    data: [
      {
        event: e.eventName,
        event_time: e.eventTime,
        event_id: e.eventId,
        user,
        page: { ...(e.url ? { url: e.url } : {}), ...(e.referrer ? { referrer: e.referrer } : {}) },
        ...(Object.keys(properties).length ? { properties } : {}),
      },
    ],
  };
  if (testEventCode) body.test_event_code = testEventCode;
  return body;
}

export async function sendTiktokEvent(opts: {
  pixelId: string;
  token: string;
  event: AdsEventInput;
  testEventCode?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch("https://business-api.tiktok.com/open_api/v1.3/event/track/", {
      method: "POST",
      headers: { "content-type": "application/json", "Access-Token": opts.token },
      body: JSON.stringify(buildTiktokPayload(opts.pixelId, opts.event, opts.testEventCode)),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let j: { code?: number; message?: string } = {};
    try {
      j = JSON.parse(text);
    } catch {
      /* bỏ qua */
    }
    if (!res.ok || (typeof j.code === "number" && j.code !== 0)) {
      return { ok: false, error: `HTTP ${res.status}${j.message ? `: ${j.message}` : ""}`.slice(0, 300) };
    }
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error && e.name === "AbortError" ? "Quá thời gian chờ" : String(e).slice(0, 200),
    };
  } finally {
    clearTimeout(t);
  }
}
