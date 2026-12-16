"use client";

import { useRouter } from "next/navigation";
import { PhoneStep } from "@/components/verification/verify-client";

/**
 * Ô xác minh số điện thoại của trang xác minh tài khoản. Là client component riêng vì cần hàm chuyển trang sau khi xác
 * minh xong - server component không truyền được hàm xuống. `nextHref` null = ở lại trang và làm mới.
 */
export function PhoneVerifyForm({
  nextHref,
  ...props
}: {
  nextHref: string | null;
  verified: boolean;
  masked: string | null;
  pending: { resendInSec: number; phoneMasked: string } | null;
  suggestedPhone: string | null;
  otpLength: number;
  companyName: string;
  requirePhone: boolean;
  consentText: string;
  consentHash: string;
  canChange: boolean;
}) {
  const router = useRouter();
  return <PhoneStep {...props} purpose="account" onVerified={nextHref ? () => router.push(nextHref) : undefined} />;
}
