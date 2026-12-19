import "server-only";
import { decryptOptional } from "@/lib/crypto";

/**
 * Cột `JobApplication.cvTitle`: tên CV (lấy từ JD) lưu thẳng; riêng hồ sơ nộp bằng tệp thì là TÊN TỆP, thường chứa họ tên
 * hay số điện thoại nên được mã hoá như các dữ liệu cá nhân khác. Mọi nơi đọc cột này phải đi qua hàm này.
 */
export function readCvTitle(cvTitle: string, fromUpload: boolean): string {
  if (!fromUpload || !cvTitle) return cvTitle;
  return decryptOptional(cvTitle) ?? "";
}
