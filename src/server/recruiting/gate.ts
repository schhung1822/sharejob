import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { RECRUIT_MIN_DOC_VERSION } from "@/lib/recruiting";
import { isFilled } from "@/lib/setting-filled";
import { loadApplicationDocs } from "@/server/jobapply/docs";
import { getSetting } from "@/server/settings";

export type RecruitingGate = {
  /** Điều khoản và Chính sách bảo mật đang công bố đã nói về tuyển hộ, đăng hộ và nhận hồ sơ thay */
  docsReady: boolean;
  termsVersion: string;
  privacyVersion: string;
  /** Doanh nghiệp đăng ký tuyển hộ được */
  requestOpen: boolean;
  /** Quản trị viên đăng tin hộ được, và ứng viên nộp được hồ sơ vào tin sharejob.vn nhận thay */
  onBehalfOpen: boolean;
};

export async function loadRecruitingGate(): Promise<RecruitingGate> {
  const [cfg, docs, site] = await Promise.all([getSetting("recruiting"), loadApplicationDocs(), getSetting("site")]);
  const docsReady =
    docs.ok &&
    isDocVersionAtLeast(docs.termsVersion, RECRUIT_MIN_DOC_VERSION) &&
    isDocVersionAtLeast(docs.privacyVersion, RECRUIT_MIN_DOC_VERSION);
  return {
    docsReady,
    termsVersion: docs.ok ? docs.termsVersion : "",
    privacyVersion: docs.ok ? docs.privacyVersion : "",
    requestOpen: docsReady && cfg.requestEnabled,
    // Hồ sơ nhận thay báo về email hỗ trợ: chưa điền thì CV vào mà không ai biết
    onBehalfOpen: docsReady && cfg.onBehalfEnabled && isFilled(site.supportEmail),
  };
}
