import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { classifyChannel, hostOf } from "./channel";
import { COOKIE_SOURCE, type SourceTouch } from "./events";

export function parseSourceCookie(raw: string | null | undefined): SourceTouch | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as SourceTouch;
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

const clip = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);

/** Ghi nguồn đăng ký (first-touch) cho user vừa tạo, từ cookie aicv_src. Không ném lỗi. */
export async function recordAcquisition(userId: string) {
  try {
    let touch: SourceTouch | null = null;
    try {
      const c = await cookies();
      touch = parseSourceCookie(c.get(COOKIE_SOURCE)?.value);
    } catch {
      touch = null;
    }
    const clickIdType = touch?.k && ["gclid", "fbclid", "ttclid"].includes(touch.k) ? touch.k : null;
    const data = {
      utmSource: clip(touch?.s, 100),
      utmMedium: clip(touch?.m, 100),
      utmCampaign: clip(touch?.c, 150),
      utmTerm: clip(touch?.t, 150),
      utmContent: clip(touch?.n, 150),
      clickIdType,
      referrerHost: clip(touch?.r, 200),
      landingPath: clip(touch?.l, 300),
      firstSeenAt: touch?.at && !Number.isNaN(Date.parse(touch.at)) ? new Date(touch.at) : null,
    };
    const channel = classifyChannel({
      utmSource: data.utmSource,
      utmMedium: data.utmMedium,
      utmCampaign: data.utmCampaign,
      referrerHost: data.referrerHost,
      clickIdType,
      siteHost: hostOf(process.env.APP_URL),
    });
    await db.acquisition.upsert({
      where: { userId },
      create: { userId, channel, ...data },
      update: {},
    });
  } catch (e) {
    console.error("[tracking] không ghi được nguồn đăng ký:", e instanceof Error ? e.message : e);
  }
}
