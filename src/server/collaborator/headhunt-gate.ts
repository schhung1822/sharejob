import "server-only";
import { HEADHUNT_MIN_COOKIE_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, HEADHUNT_MIN_TERMS_VERSION } from "@/lib/headhunt";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";
import { getSetting, type Settings } from "@/server/settings";
import { loadCollaboratorGate } from "./gate";

export type HeadhuntGate =
  | {
      open: true;
      cfg: Settings<"headhunt">;
      program: Settings<"collaborator">;
      termsVersion: string;
      privacyVersion: string;
    }
  | { open: false; cfg: Settings<"headhunt"> };

/**
 * Kênh Tuyển hộ chỉ mở khi Admin bật công tắc, chương trình cộng tác viên đang mở, và Điều khoản, Chính sách bảo mật
 * và Chính sách cookie đã công bố bản nói về lời mời, nhận xét và bước duyệt. Đóng thì không tạo lời mời và không ghi nhận hồ sơ mới; việc duyệt,
 * theo dõi hồ sơ đã có và rút đồng ý vẫn chạy.
 */
export async function loadHeadhuntGate(): Promise<HeadhuntGate> {
  const cfg = await getSetting("headhunt");
  if (!cfg?.enabled) return { open: false, cfg };
  const [gate, cookie] = await Promise.all([loadCollaboratorGate(), getPublishedDoc("COOKIE")]);
  if (
    !gate.open ||
    !cookie ||
    !isDocVersionAtLeast(cookie.version, HEADHUNT_MIN_COOKIE_VERSION) ||
    !isDocVersionAtLeast(gate.termsVersion, HEADHUNT_MIN_TERMS_VERSION) ||
    !isDocVersionAtLeast(gate.privacyVersion, HEADHUNT_MIN_PRIVACY_VERSION)
  )
    return { open: false, cfg };
  return {
    open: true,
    cfg,
    program: gate.cfg,
    termsVersion: gate.termsVersion,
    privacyVersion: gate.privacyVersion,
  };
}
