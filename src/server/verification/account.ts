import "server-only";
import { db } from "@/lib/db";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { PHONE_OTP_TEMPLATE_KEY, PHONE_VERIFY_MIN_DOC_VERSION, phoneVerifyAppliesTo } from "@/lib/phone-verify";
import type { AccountRole } from "@/lib/account-role";
import { isFilled } from "@/lib/setting-filled";
import { getPublishedDoc } from "@/server/legal";
import { loadTemplate } from "@/server/messaging/send";
import { getSetting } from "@/server/settings";
import { otpTemplateProblem } from "./template-check";

/**
 * Xác minh số điện thoại ở khu ứng viên / cộng tác viên (đợt 4). Chỉ MỞ khi đủ cả bốn điều kiện:
 *  1. Admin đã bật `accountVerification.phoneEnabled` (mặc định tắt cho tới khi Zalo OA và mẫu ZNS phone_otp dùng được);
 *  2. Chính sách bảo mật đã công bố từ `PHONE_VERIFY_MIN_DOC_VERSION` (bản có nêu mục đích xác minh tài khoản): thiếu hoặc
 *     cũ hơn thì KHÔNG gửi mã và không nhắc xác minh, tránh ghi nhận đồng ý với văn bản chưa nói gì về việc này;
 *  3. Tên pháp nhân (Admin › Cài đặt) đã điền thật: câu đồng ý nêu tên bên xử lý, và mã băm của đúng câu đó được lưu làm
 *     bằng chứng, nên không để chữ giữ chỗ "[Tên pháp nhân]" lọt vào bằng chứng;
 *  4. Mẫu ZNS `phone_otp` gửi được (cùng phép kiểm tra với lúc gửi thật): nếu không thì người dùng bị mời vào một bước
 *     chắc chắn báo lỗi.
 * Môi trường dev bỏ qua điều kiện 3 và 4: `deliverOtp` in mã ra console thay vì báo lỗi, còn cài đặt thử thường chưa điền.
 * Luồng xác minh của Kết nối AI không đi qua cổng này (xem `sendPhoneOtp`, mục đích "mcp").
 */
export type PhoneAccountGate =
  | { open: true; privacyVersion: string }
  | { open: false; reason: "disabled" | "docs" | "company" | "template"; privacyVersion: string | null };

/** Dev: bỏ qua điều kiện tên pháp nhân và mẫu ZNS (xem mô tả cổng). Chạy thật (production) thì luôn kiểm tra. */
export function phoneDeploymentChecksSkipped(): boolean {
  return process.env.NODE_ENV !== "production";
}

export async function loadPhoneAccountGate(): Promise<PhoneAccountGate> {
  const [cfg, privacy] = await Promise.all([getSetting("accountVerification"), getPublishedDoc("PRIVACY")]);
  const skipDeployChecks = phoneDeploymentChecksSkipped();
  if (!cfg.phoneEnabled) return { open: false, reason: "disabled", privacyVersion: privacy?.version ?? null };
  if (!privacy || !isDocVersionAtLeast(privacy.version, PHONE_VERIFY_MIN_DOC_VERSION))
    return { open: false, reason: "docs", privacyVersion: privacy?.version ?? null };
  if (!skipDeployChecks) {
    const company = await getSetting("company");
    if (!isFilled(company.name)) return { open: false, reason: "company", privacyVersion: privacy.version };
    const template = await loadTemplate({ key: PHONE_OTP_TEMPLATE_KEY });
    if (otpTemplateProblem(template, "ZNS"))
      return { open: false, reason: "template", privacyVersion: privacy.version };
  }
  return { open: true, privacyVersion: privacy.version };
}

/** Tài khoản đã có số điện thoại xác minh còn hiệu lực chưa? (cả hai cột cùng có giá trị) */
export async function hasVerifiedPhone(userId: string): Promise<boolean> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { phoneVerifiedAt: true, verifiedPhoneHash: true },
  });
  return Boolean(u?.phoneVerifiedAt && u.verifiedPhoneHash);
}

/**
 * Có nên đưa người vừa chọn vai trò `role` sang bước xác minh số điện thoại không?
 * Có khi: cổng đang mở, vai trò thuộc diện xác minh và tài khoản chưa có số đã xác minh. Bước này luôn bỏ qua được.
 */
export async function shouldPromptPhone(userId: string, role: AccountRole): Promise<boolean> {
  if (!phoneVerifyAppliesTo(role)) return false;
  const gate = await loadPhoneAccountGate();
  if (!gate.open) return false;
  return !(await hasVerifiedPhone(userId));
}
