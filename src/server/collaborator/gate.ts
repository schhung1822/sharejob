import "server-only";
import { REFERRAL_MIN_COOKIE_VERSION, REFERRAL_MIN_DOC_VERSION } from "@/lib/collaborator";
import { loadApplicationDocs } from "@/server/jobapply/docs";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";
import { getSetting, type Settings } from "@/server/settings";

export type CollaboratorGate =
  | { open: true; cfg: Settings<"collaborator">; termsVersion: string; privacyVersion: string }
  | { open: false; cfg: Settings<"collaborator"> };

/**
 * Chương trình cộng tác viên chỉ mở khi Admin bật công tắc VÀ Điều khoản + Chính sách bảo mật đang công bố đã nói về
 * việc giới thiệu (từ REFERRAL_MIN_DOC_VERSION). Đóng thì không tạo link, không ghi nhận giới thiệu mới.
 */
export async function loadCollaboratorGate(): Promise<CollaboratorGate> {
  const cfg = await getSetting("collaborator");
  if (!cfg.enabled) return { open: false, cfg };
  const [docs, cookie] = await Promise.all([loadApplicationDocs(), getPublishedDoc("COOKIE")]);
  if (
    !docs.ok ||
    !cookie ||
    !isDocVersionAtLeast(cookie.version, REFERRAL_MIN_COOKIE_VERSION) ||
    !isDocVersionAtLeast(docs.termsVersion, REFERRAL_MIN_DOC_VERSION) ||
    !isDocVersionAtLeast(docs.privacyVersion, REFERRAL_MIN_DOC_VERSION)
  )
    return { open: false, cfg };
  return { open: true, cfg, termsVersion: docs.termsVersion, privacyVersion: docs.privacyVersion };
}
