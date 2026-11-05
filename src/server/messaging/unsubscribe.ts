import "server-only";
import { timingSafeEqual } from "node:crypto";
import { hmac } from "@/lib/crypto";

/**
 * Token huỷ đăng ký: base64url({u: userId, c: kênh}) + "." + chữ ký HMAC.
 * Không chứa email/SĐT. Không hết hạn (link huỷ phải luôn dùng được).
 */
export type UnsubChannel = "EMAIL" | "ZNS" | "ALL";

function sign(payload: string): string {
  return hmac(`unsub:${payload}`).slice(0, 32);
}

export function createUnsubscribeToken(userId: string, channel: UnsubChannel): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, c: channel })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyUnsubscribeToken(
  token: string | null | undefined,
): { userId: string; channel: UnsubChannel } | null {
  if (!token || typeof token !== "string" || token.length > 400) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { u?: unknown; c?: unknown };
    if (typeof data.u !== "string" || !["EMAIL", "ZNS", "ALL"].includes(String(data.c))) return null;
    return { userId: data.u, channel: data.c as UnsubChannel };
  } catch {
    return null;
  }
}

export function unsubscribeUrls(siteUrl: string, userId: string, channel: UnsubChannel) {
  const token = createUnsubscribeToken(userId, channel);
  const base = siteUrl.replace(/\/+$/, "");
  return {
    page: `${base}/huy-dang-ky?t=${encodeURIComponent(token)}`,
    oneClick: `${base}/api/unsubscribe?t=${encodeURIComponent(token)}`,
  };
}
