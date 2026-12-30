import "server-only";
import { classifyWords, type ClassifyRules } from "@/lib/cv-classify";
import { cvImportDocsReady } from "@/lib/cv-import";
import { hasDatabase } from "@/lib/runtime";
import { getPublishedDoc } from "@/server/legal";
import { getSetting } from "@/server/settings";

/**
 * Đọc tệp CV để điền hồ sơ và ghi nhãn phân loại chỉ chạy khi Admin bật công tắc VÀ Điều khoản, Chính sách bảo mật đang
 * công bố đã nêu hai việc này. Hai việc đều chạy bằng quy tắc trên máy chủ, không gửi gì cho nhà cung cấp AI
 * (ảnh chụp dùng OCR cài sẵn trên máy chủ).
 */
export type CvImportGate = {
  /** Ứng viên tải được tệp PDF / Word để điền form Hồ sơ */
  open: boolean;
  /** Nhận cả ảnh chụp CV */
  images: boolean;
  /** Ghi nhãn cấp bậc, nhóm ứng viên khi lưu hồ sơ */
  classify: boolean;
  rules: ClassifyRules;
};

export async function loadCvImportGate(): Promise<CvImportGate> {
  const cfg = await getSetting("cvImport");
  const rules: ClassifyRules = {
    juniorMaxYears: cfg.juniorMaxYears,
    seniorMinYears: Math.max(cfg.seniorMinYears, cfg.juniorMaxYears + 1),
    internWords: classifyWords(cfg.internWords),
    seniorWords: classifyWords(cfg.seniorWords),
    leadWords: classifyWords(cfg.leadWords),
    managerWords: classifyWords(cfg.managerWords),
    workerWords: classifyWords(cfg.workerWords),
    technicianWords: classifyWords(cfg.technicianWords),
  };
  if (!hasDatabase()) return { open: false, images: false, classify: false, rules };
  const [terms, privacy] = await Promise.all([getPublishedDoc("TERMS"), getPublishedDoc("PRIVACY")]);
  const docs = cvImportDocsReady(terms?.version ?? null, privacy?.version ?? null);
  return {
    open: docs && cfg.enabled,
    images: docs && cfg.enabled && cfg.imageEnabled,
    classify: docs && cfg.classifyEnabled,
    rules,
  };
}
