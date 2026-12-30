import "server-only";
import { cvImportDocsReady } from "@/lib/cv-import";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { hasDatabase } from "@/lib/runtime";
import {
  TALENT_POOL_MIN_PRIVACY_VERSION,
  TALENT_POOL_MIN_TERMS_VERSION,
  talentPoolConsentText,
} from "@/lib/talent-pool";
import { identityCompanyName } from "@/server/identity/gate";
import { getPublishedDoc, hashContent } from "@/server/legal";
import { getSetting } from "@/server/settings";

/**
 * Kho ứng viên chỉ mở khi Admin bật công tắc (mặc định TẮT), Điều khoản và Chính sách bảo mật đã công bố bản nêu việc này,
 * và tên pháp nhân đã điền (tên này nằm trong câu đồng ý). Đóng thì không nhận người mới và quản trị viên không mở được hồ
 * sơ; rời kho vẫn làm được vì đó là rút đồng ý.
 */
export type TalentPoolGate =
  | {
      open: true;
      termsVersion: string;
      privacyVersion: string;
      /** Số tháng hiệu lực của một lần đồng ý (nằm trong câu đồng ý) */
      months: number;
      viewMaxPerDay: number;
      consent: { text: string; hash: string };
    }
  | { open: false; reason: "disabled" | "docs" | "company" };

/**
 * Nhãn phân loại hồ sơ (cấp bậc, nhóm ứng viên - đặc tả F-401) có được hiện và dùng để lọc ở Kho ứng viên không: cùng
 * điều kiện với việc ghi nhãn (công tắc `cvImport.classifyEnabled` + văn bản đã công bố, xem `loadCvImportGate`). Đóng thì
 * nhãn đã ghi từ trước cũng không được đưa ra.
 */
export async function poolLabelsOn(): Promise<boolean> {
  if (!hasDatabase()) return false;
  const [cfg, terms, privacy] = await Promise.all([
    getSetting("cvImport"),
    getPublishedDoc("TERMS"),
    getPublishedDoc("PRIVACY"),
  ]);
  return cfg.classifyEnabled && cvImportDocsReady(terms?.version ?? null, privacy?.version ?? null);
}

export async function loadTalentPoolGate(): Promise<TalentPoolGate> {
  if (!hasDatabase()) return { open: false, reason: "disabled" };
  const cfg = await getSetting("talentPool");
  if (!cfg.enabled) return { open: false, reason: "disabled" };
  const [terms, privacy, company] = await Promise.all([
    getPublishedDoc("TERMS"),
    getPublishedDoc("PRIVACY"),
    identityCompanyName(),
  ]);
  if (
    !terms ||
    !privacy ||
    !isDocVersionAtLeast(terms.version, TALENT_POOL_MIN_TERMS_VERSION) ||
    !isDocVersionAtLeast(privacy.version, TALENT_POOL_MIN_PRIVACY_VERSION)
  )
    return { open: false, reason: "docs" };
  if (!company) return { open: false, reason: "company" };
  const text = talentPoolConsentText(company, cfg.maxMonths);
  return {
    open: true,
    termsVersion: terms.version,
    privacyVersion: privacy.version,
    months: cfg.maxMonths,
    viewMaxPerDay: cfg.viewMaxPerDay,
    consent: { text, hash: hashContent(text) },
  };
}
