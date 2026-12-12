import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";

/**
 * Điều khoản dịch vụ và Chính sách bảo mật đã công bố có đủ mới để nhận hồ sơ ứng tuyển không?
 * Cần cả hai đã công bố và phiên bản từ `APPLICATION_MIN_DOC_VERSION` (src/lib/job-application.ts) trở lên (bản có mục 4b.7, 4c về hồ sơ ứng viên và
 * mục chia sẻ CV): thiếu một trong hai hoặc cũ hơn thì KHÔNG nhận hồ sơ, tránh ghi nhận đồng ý với văn bản chưa nói gì về việc này.
 */
export async function loadApplicationDocs(): Promise<
  { ok: true; termsVersion: string; privacyVersion: string } | { ok: false }
> {
  const [terms, privacy] = await Promise.all([getPublishedDoc("TERMS"), getPublishedDoc("PRIVACY")]);
  if (!terms || !privacy) return { ok: false };
  if (!isDocVersionAtLeast(terms.version) || !isDocVersionAtLeast(privacy.version)) return { ok: false };
  return { ok: true, termsVersion: terms.version, privacyVersion: privacy.version };
}
