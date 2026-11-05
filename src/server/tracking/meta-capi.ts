import "server-only";
import { metaHashedIdentifiers } from "./identifiers";

/** Meta Conversions API - POST https://graph.facebook.com/{version}/{pixel_id}/events */

export type AdsEventInput = {
  eventName: string;
  eventId: string;
  eventTime: number; // unix giây
  url?: string | null;
  referrer?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  ttp?: string | null;
  ttclid?: string | null;
  value?: number | null;
  currency?: string;
  contentName?: string | null;
  identifiers?: { email?: string | null; phone?: string | null; externalId?: string | null } | null;
};

export function buildMetaPayload(e: AdsEventInput, testEventCode?: string | null) {
  const user_data: Record<string, unknown> = {};
  if (e.ip) user_data.client_ip_address = e.ip;
  if (e.userAgent) user_data.client_user_agent = e.userAgent;
  if (e.fbp) user_data.fbp = e.fbp;
  if (e.fbc) user_data.fbc = e.fbc;
  if (e.identifiers) Object.assign(user_data, metaHashedIdentifiers(e.identifiers));
  const custom_data: Record<string, unknown> = {};
  if (typeof e.value === "number") {
    custom_data.value = e.value;
    custom_data.currency = e.currency ?? "VND";
  }
  if (e.contentName) custom_data.content_name = e.contentName;
  const body: Record<string, unknown> = {
    data: [
      {
        event_name: e.eventName,
        event_time: e.eventTime,
        event_id: e.eventId,
        action_source: "website",
        ...(e.url ? { event_source_url: e.url } : {}),
        user_data,
        ...(Object.keys(custom_data).length ? { custom_data } : {}),
      },
    ],
  };
  if (testEventCode) body.test_event_code = testEventCode;
  return body;
}

export async function sendMetaEvent(opts: {
  pixelId: string;
  token: string;
  apiVersion: string;
  event: AdsEventInput;
  testEventCode?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const url = `https://graph.facebook.com/${encodeURIComponent(opts.apiVersion)}/${encodeURIComponent(opts.pixelId)}/events`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // access_token trong body (không đặt trên URL để tránh lọt vào log)
      body: JSON.stringify({ ...buildMetaPayload(opts.event, opts.testEventCode), access_token: opts.token }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const j = JSON.parse(text) as { error?: { message?: string } };
        if (j.error?.message) msg = `${msg}: ${j.error.message}`;
      } catch {
        /* bỏ qua */
      }
      return { ok: false, error: msg.slice(0, 300) };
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
