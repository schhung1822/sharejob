import "server-only";
import { EMPLOYER_MIN_DOC_VERSION } from "@/lib/employer-verify";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";

/**
 * Chính sách bảo mật VÀ Điều khoản dịch vụ đã công bố có đủ mới để nhận hồ sơ xác minh doanh nghiệp không? Cần cả hai bản
 * từ `EMPLOYER_MIN_DOC_VERSION` trở lên (Chính sách nêu việc thu thập người liên hệ, địa chỉ trụ sở và các cam kết; Điều
 * khoản mục 4b.10 nêu quy trình xác minh): thiếu hoặc cũ hơn thì KHÔNG nhận hồ sơ, tránh ghi nhận cam kết với văn bản chưa
 * nói gì về việc này. Bản ghi cam kết gắn phiên bản Chính sách bảo mật.
 */
export async function loadEmployerDocs(): Promise<{ ok: true; privacyVersion: string } | { ok: false }> {
  const [privacy, terms] = await Promise.all([getPublishedDoc("PRIVACY"), getPublishedDoc("TERMS")]);
  if (!privacy || !terms) return { ok: false };
  if (!isDocVersionAtLeast(privacy.version, EMPLOYER_MIN_DOC_VERSION)) return { ok: false };
  if (!isDocVersionAtLeast(terms.version, EMPLOYER_MIN_DOC_VERSION)) return { ok: false };
  return { ok: true, privacyVersion: privacy.version };
}
