import "server-only";
import { verify as verifyTotp } from "otplib";
import { addAttempt, claimOnce, clearAttempts, countAttempts } from "./attempts";

/**
 * Kiểm tra mã TOTP 6 số của quản trị viên - dùng chung cho đăng nhập mật khẩu, xác thực lại
 * (thao tác nhạy cảm) và xác nhận bật 2FA.
 * - Chống dò mã: sai MAX_TOTP_FAILURES lần trong TOTP_FAIL_WINDOW_SEC → tạm chặn (theo người dùng).
 * - Chống dùng lại (RFC 6238 §5.2): mỗi bước thời gian (30 giây) chỉ được dùng thành công một lần.
 */
export const MAX_TOTP_FAILURES = 5;
export const TOTP_FAIL_WINDOW_SEC = 15 * 60;
const USED_TTL_SEC = 5 * 60; // dài hơn cửa sổ chấp nhận (±30 giây)

export type TotpCheck = "ok" | "format" | "invalid" | "replay" | "throttled";

/** Kiểm tra mã TOTP (secret đã giải mã). Không ném lỗi - trả kết quả để nơi gọi hiển thị đúng thông báo. */
export async function checkTotp(userId: string, secret: string, code: string | null | undefined): Promise<TotpCheck> {
  const token = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return "format";
  const failKey = `auth:totp:fail:${userId}`;
  if ((await countAttempts(failKey)) >= MAX_TOTP_FAILURES) return "throttled";
  const r = await verifyTotp({ secret, token, epochTolerance: 30 });
  if (!r.valid) {
    await addAttempt(failKey, TOTP_FAIL_WINDOW_SEC);
    return "invalid";
  }
  const timeStep = "timeStep" in r ? r.timeStep : Math.floor(Date.now() / 30_000) + r.delta;
  if (!(await claimOnce(`auth:totp:used:${userId}:${timeStep}`, USED_TTL_SEC))) return "replay";
  await clearAttempts(failKey);
  return "ok";
}

export const TOTP_MESSAGES: Record<Exclude<TotpCheck, "ok">, string> = {
  format: "Mã xác thực gồm 6 chữ số.",
  invalid: "Mã xác thực không đúng hoặc đã hết hạn.",
  replay: "Mã này vừa được dùng. Bạn chờ mã mới (tối đa 30 giây) rồi thử lại.",
  throttled: "Nhập sai mã quá nhiều lần. Bạn thử lại sau 15 phút.",
};
