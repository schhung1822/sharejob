import "server-only";
import { COMPANY_PAGE_MIN_PRIVACY_VERSION, COMPANY_PAGE_MIN_TERMS_VERSION } from "@/lib/company-page";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";

/**
 * Trang công ty: soạn và lưu nháp chỉ cần công tắc trong Admin bật (chỉ người soạn xem được). GỬI DUYỆT để hiển thị công
 * khai và TẢI ẢNH (ảnh có thể có người) còn cần Điều khoản và Chính sách bảo mật đã công bố có nêu trang này, để đồng ý gắn với đúng văn bản.
 */
export async function loadCompanyPageGate() {
  const [cfg, terms, privacy] = await Promise.all([
    getSetting("jobs"),
    getPublishedDoc("TERMS"),
    getPublishedDoc("PRIVACY"),
  ]);
  const docsReady =
    Boolean(terms && isDocVersionAtLeast(terms.version, COMPANY_PAGE_MIN_TERMS_VERSION)) &&
    Boolean(privacy && isDocVersionAtLeast(privacy.version, COMPANY_PAGE_MIN_PRIVACY_VERSION));
  return {
    enabled: cfg.companyPageEnabled,
    canSubmit: cfg.companyPageEnabled && docsReady,
    privacyVersion: privacy?.version ?? null,
    termsVersion: terms?.version ?? null,
    aboutMin: cfg.companyPageAboutMinChars,
    maxPhotos: cfg.companyPageMaxPhotos,
  };
}
