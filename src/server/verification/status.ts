import "server-only";
import { db } from "@/lib/db";
import { decrypt, decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import { getSetting } from "@/server/settings";
import { invalidateKeyCache } from "@/server/mcp/keys";
import { pendingOtp } from "./otp";

export type VerificationStatus = {
  emailVerified: boolean;
  emailMasked: string;
  phoneVerified: boolean;
  phoneMasked: string | null;
  /** Mã đang chờ nhập (sau khi tải lại trang vẫn hiện ô nhập mã + đếm ngược). */
  emailPending: { resendInSec: number } | null;
  phonePending: { resendInSec: number; phoneMasked: string } | null;
};

export async function getVerificationStatus(userId: string): Promise<VerificationStatus> {
  const [user, emailPending, phonePending] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailEnc: true, emailVerifiedAt: true, phoneVerifiedAt: true, verifiedPhoneEnc: true },
    }),
    pendingOtp(userId, "EMAIL"),
    pendingOtp(userId, "ZNS"),
  ]);
  const phone = decryptOptional(user.verifiedPhoneEnc);
  const emailVerified = Boolean(user.emailVerifiedAt);
  return {
    emailVerified,
    emailMasked: maskEmail(decrypt(user.emailEnc)),
    phoneVerified: Boolean(user.phoneVerifiedAt && phone),
    phoneMasked: phone ? maskPhone(phone) : null,
    emailPending: !emailVerified && emailPending ? { resendInSec: emailPending.resendInSec } : null,
    phonePending: phonePending
      ? { resendInSec: phonePending.resendInSec, phoneMasked: maskPhone(decrypt(phonePending.targetEnc)) }
      : null,
  };
}

/**
 * User cũ đăng nhập bằng Google trước khi có tính năng xác minh: email Google đã được Google xác minh.
 * Gọi khi mở trang Kết nối AI. Trả true nếu vừa đặt.
 */
export async function autoVerifySignInEmail(userId: string): Promise<boolean> {
  const cfg = await getSetting("verification");
  if (!cfg.trustSignInEmail) return false;
  const r = await db.user.updateMany({
    where: { id: userId, emailVerifiedAt: null, googleSub: { not: null } },
    data: { emailVerifiedAt: new Date() },
  });
  if (r.count > 0) await invalidateKeyCache({ userId });
  return r.count > 0;
}
