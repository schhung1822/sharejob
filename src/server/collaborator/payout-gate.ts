import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { PAYOUT_MIN_PRIVACY_VERSION, PAYOUT_MIN_TERMS_VERSION } from "@/lib/payout";
import { identityCompanyName } from "@/server/identity/gate";
import { getPublishedDoc } from "@/server/legal";
import { getSetting, type Settings } from "@/server/settings";

/**
 * Rút tiền (và việc lưu tài khoản nhận tiền) chỉ MỞ khi đủ cả ba điều kiện:
 *  1. Admin bật `payout.enabled` (mặc định tắt);
 *  2. Điều khoản đã công bố từ PAYOUT_MIN_TERMS_VERSION VÀ Chính sách bảo mật từ PAYOUT_MIN_PRIVACY_VERSION: hai bản đầu
 *     tiên nói về tài khoản ngân hàng và yêu cầu rút, để không ghi nhận đồng ý với văn bản chưa nói gì về việc này;
 *  3. Tên pháp nhân đã điền thật (câu đồng ý nêu tên bên xử lý; dev dùng tên bản thử).
 * Đóng thì không lưu được tài khoản mới và không gửi được yêu cầu rút; xoá tài khoản và huỷ yêu cầu vẫn làm được.
 * Không phụ thuộc công tắc của chương trình: chương trình tạm đóng thì khoản đã có vẫn rút được.
 */
export type PayoutGate =
  | { open: true; cfg: Settings<"payout">; company: string; termsVersion: string; privacyVersion: string }
  | { open: false; cfg: Settings<"payout">; reason: "disabled" | "docs" | "company" };

export async function loadPayoutGate(): Promise<PayoutGate> {
  const cfg = await getSetting("payout");
  if (!cfg.enabled) return { open: false, cfg, reason: "disabled" };
  let terms: { version: string } | null = null;
  let privacy: { version: string } | null = null;
  try {
    [terms, privacy] = await Promise.all([getPublishedDoc("TERMS"), getPublishedDoc("PRIVACY")]);
  } catch {
    // Không đọc được văn bản thì coi như chưa đủ điều kiện, không mở bừa
    return { open: false, cfg, reason: "docs" };
  }
  if (
    !terms ||
    !privacy ||
    !isDocVersionAtLeast(terms.version, PAYOUT_MIN_TERMS_VERSION) ||
    !isDocVersionAtLeast(privacy.version, PAYOUT_MIN_PRIVACY_VERSION)
  )
    return { open: false, cfg, reason: "docs" };
  const company = await identityCompanyName();
  if (!company) return { open: false, cfg, reason: "company" };
  return { open: true, cfg, company, termsVersion: terms.version, privacyVersion: privacy.version };
}

export const PAYOUT_CLOSED_MESSAGES: Record<"disabled" | "docs" | "company", string> = {
  disabled: "Chức năng rút tiền chưa mở. Khoản hoa hồng của bạn vẫn được ghi nhận đầy đủ.",
  docs: "Chức năng rút tiền chưa mở vì Điều khoản dịch vụ và Chính sách bảo mật đang được cập nhật. Bạn quay lại sau nhé.",
  company: "Chức năng rút tiền chưa mở vì sharejob.vn chưa hoàn tất thông tin pháp nhân. Bạn quay lại sau nhé.",
};
