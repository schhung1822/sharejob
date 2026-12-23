import { clientIp } from "@/lib/client-ip";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getTrackingConfig } from "@/server/tracking/config";
import { recordHit, SESSION_TIMEOUT_MS, VISITOR_MAX_AGE } from "@/server/tracking/collect";
import {
  COOKIE_CONSENT,
  COOKIE_SESSION,
  COOKIE_VISITOR,
  isExcludedPath,
  isTrackEvent,
  parseConsent,
  parseConsentScope,
} from "@/server/tracking/events";
import { forwardAdsEvent } from "@/server/tracking/server-events";
import { hostOf } from "@/server/tracking/channel";
import { hitRateLimit } from "@/server/rate-limit";
import { hmac } from "@/lib/crypto";
import { appBaseUrl } from "@/server/mcp/url";

/** Bộ thu sự kiện first-party. Không lưu IP; chỉ đặt cookie định danh khi người dùng đồng ý Phân tích. */

export const dynamic = "force-dynamic";

const MAX_BYTES = 4096;
const str = (n: number) => z.string().trim().max(n).optional();

const bodySchema = z.object({
  name: z
    .string()
    .regex(/^[a-z][a-z0-9_]{1,39}$/)
    .refine((n) => isTrackEvent(n), "Sự kiện không hợp lệ"),
  eventId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{8,64}$/)
    .optional(),
  path: z
    .string()
    .max(500)
    .regex(/^\/(?!\/)/, "Đường dẫn phải bắt đầu bằng /"),
  title: str(200),
  referrer: str(500),
  utm: z
    .object({ source: str(100), medium: str(100), campaign: str(150), term: str(150), content: str(150) })
    .optional(),
  clickIdType: z.enum(["gclid", "fbclid", "ttclid"]).optional(),
  engagementMs: z.number().int().min(0).max(3_600_000).optional(),
  value: z.number().finite().min(-1e9).max(1e9).optional(),
  props: z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
});

/** Hạn mức mỗi IP (đã băm) mỗi phút - endpoint công khai, mỗi lượt ghi 1 dòng DB và có thể gọi Meta/TikTok. */
const RATE_PER_MINUTE = 120;

/** Đọc body tối đa `max` byte (kể cả khi không có Content-Length / chunked). null = quá lớn. */
async function readLimited(req: NextRequest, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(req: NextRequest) {
  const raw = await readLimited(req, MAX_BYTES);
  if (raw === null) return new NextResponse(null, { status: 413 });
  const ip = clientIp(req.headers);
  if (ip) {
    const rl = await hitRateLimit(`t:${hmac(`ratelimit|${ip}`).slice(0, 32)}`, "minute", RATE_PER_MINUTE);
    if (!rl.ok) return new NextResponse(null, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const body = parsed.data;
  if (isExcludedPath(body.path)) return new NextResponse(null, { status: 204 });

  const config = await getTrackingConfig();
  if (!config.firstPartyEnabled) return new NextResponse(null, { status: 204 });

  const consent = parseConsent(req.cookies.get(COOKIE_CONSENT)?.value);
  let userId: string | null = null;
  if (consent.analytics || consent.marketing) {
    const session = await auth().catch(() => null);
    userId = session?.user?.id || null;
  }
  const ctx = {
    ip,
    userAgent: req.headers.get("user-agent"),
    country:
      req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || req.headers.get("x-country-code"),
    consent,
    consentScope: parseConsentScope(req.cookies.get(COOKIE_CONSENT)?.value),
    vidCookie: req.cookies.get(COOKIE_VISITOR)?.value ?? null,
    sidCookie: req.cookies.get(COOKIE_SESSION)?.value ?? null,
    userId,
    siteHost: hostOf(process.env.APP_URL) ?? req.nextUrl.hostname,
  };

  const result = await recordHit(ctx, {
    name: body.name,
    eventId: body.eventId,
    path: body.path,
    title: body.title,
    referrer: body.referrer,
    utm: body.utm,
    clickIdType: body.clickIdType,
    engagementMs: body.engagementMs,
    value: body.value,
    props: body.props,
  }).catch((e) => {
    console.error("[tracking] ghi sự kiện lỗi:", e instanceof Error ? e.message : e);
    return null;
  });

  if (consent.marketing && body.eventId && isTrackEvent(body.name)) {
    const origin = (await appBaseUrl()) || req.nextUrl.origin;
    await forwardAdsEvent(
      {
        ...ctx,
        url: `${origin}${body.path}`,
        referrer: body.referrer ?? null,
        fbp: req.cookies.get("_fbp")?.value ?? null,
        fbc: req.cookies.get("_fbc")?.value ?? null,
        ttp: req.cookies.get("_ttp")?.value ?? null,
      },
      body.name,
      body.eventId,
      { userId, value: body.value ?? null, config },
    ).catch(() => undefined);
  }

  const res = new NextResponse(null, { status: 204 });
  const secure = req.nextUrl.protocol === "https:";
  if (result?.setVisitorCookie) {
    res.cookies.set(COOKIE_VISITOR, result.setVisitorCookie, {
      maxAge: VISITOR_MAX_AGE,
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure,
    });
  }
  if (result?.setSessionCookie) {
    res.cookies.set(COOKIE_SESSION, result.setSessionCookie, {
      maxAge: SESSION_TIMEOUT_MS / 1000,
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure,
    });
  }
  if (!consent.analytics) {
    // Rút đồng ý → xoá cookie định danh
    if (req.cookies.get(COOKIE_VISITOR)) res.cookies.delete(COOKIE_VISITOR);
    if (req.cookies.get(COOKIE_SESSION)) res.cookies.delete(COOKIE_SESSION);
  }
  return res;
}
