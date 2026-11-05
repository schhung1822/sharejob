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
} from "@/server/tracking/events";
import { forwardAdsEvent } from "@/server/tracking/server-events";
import { hostOf } from "@/server/tracking/channel";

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
  path: z.string().max(500),
  title: str(200),
  referrer: str(500),
  utm: z
    .object({ source: str(100), medium: str(100), campaign: str(150), term: str(150), content: str(150) })
    .optional(),
  clickIdType: z.enum(["gclid", "fbclid", "ttclid"]).optional(),
  engagementMs: z.number().int().min(0).max(3_600_000).optional(),
  value: z.number().finite().optional(),
  props: z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
});

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return new NextResponse(null, { status: 413 });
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
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
  const ctx = {
    ip,
    userAgent: req.headers.get("user-agent"),
    country:
      req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || req.headers.get("x-country-code"),
    consent,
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
    const origin = process.env.APP_URL ?? req.nextUrl.origin;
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
