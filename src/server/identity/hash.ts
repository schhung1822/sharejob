import "server-only";
import { hmac } from "@/lib/crypto";

/**
 * Mã băm một chiều (HMAC-SHA256 có khoá, tách miền "cccd:") của số CCCD, chỉ để phát hiện một số dùng cho nhiều hồ sơ
 * và nhận ra số chủ hộ nhập lại có trùng số đã đối chiếu không. Không có khoá thì không dò ngược được (số CCCD chỉ có
 * khoảng 10^9 giá trị nên băm trần dò ngược được ngay) - vì vậy KHÔNG dùng băm không khoá cho giá trị này.
 */
export function idNumberHash(digits: string): string {
  return hmac(`cccd:${digits}`);
}
