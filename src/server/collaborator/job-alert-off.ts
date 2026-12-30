import "server-only";
import { timingSafeEqual } from "node:crypto";
import { hmac } from "@/lib/crypto";

/**
 * Link tắt email báo việc, dùng được khi không đăng nhập: base64url(mã tài khoản) + "." + chữ ký HMAC. Không chứa email,
 * không hết hạn (link tắt phải luôn dùng được) và chỉ làm được đúng một việc: tắt email báo việc của tài khoản đó.
 * Khác khoá với link huỷ tin giới thiệu (`unsub:`) nên hai loại link không dùng thay nhau được.
 */
const sign = (payload: string) => hmac(`job-alert-off:${payload}`).slice(0, 32);

export const ALERT_OFF_PAGE = "/tat-bao-viec";
export const ALERT_OFF_API = "/api/bao-viec/tat";

export function createAlertOffToken(userId: string): string {
  const payload = Buffer.from(userId).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyAlertOffToken(token: string | null | undefined): string | null {
  if (!token || typeof token !== "string" || token.length > 200) return null;
  const [payload, sig, ...rest] = token.split(".");
  if (!payload || !sig || rest.length) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const userId = Buffer.from(payload, "base64url").toString("utf8");
  return /^[a-z0-9]{10,40}$/.test(userId) ? userId : null;
}

export function alertOffUrls(siteUrl: string, userId: string) {
  const token = encodeURIComponent(createAlertOffToken(userId));
  const base = siteUrl.replace(/\/+$/, "");
  return { page: `${base}${ALERT_OFF_PAGE}?t=${token}`, oneClick: `${base}${ALERT_OFF_API}?t=${token}` };
}
