/**
 * Logo công ty tải lên khi đăng tin tuyển dụng - phần dùng chung cho form (trình duyệt) và máy chủ.
 * Máy chủ luôn kiểm tra lại và chuẩn hoá ảnh (src/server/jobposting/logo.ts); kiểm tra ở trình duyệt chỉ để báo lỗi sớm.
 */

/** Dung lượng tối đa của file tải lên. Nhỏ hơn giới hạn thân yêu cầu server action (`bodySizeLimit` ở next.config.ts). */
export const LOGO_MAX_UPLOAD_BYTES = 800 * 1024;
/** Ảnh sau khi chuẩn hoá luôn là ô vuông cỡ này (đủ nét cho ô logo 56px ở màn hình 2x). */
export const LOGO_SIZE = 256;
/** Cạnh dài nhất của ảnh gốc tối thiểu - ảnh nhỏ hơn phóng to lên sẽ vỡ nét. */
export const LOGO_MIN_SIDE = 64;
/** Ảnh sau khi chuẩn hoá phải nhỏ hơn mức này (byte) để trang việc làm tải nhanh. */
export const LOGO_MAX_STORED_BYTES = 60 * 1024;
export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp";
export const LOGO_FORMAT_MESSAGE = "Logo cần là ảnh PNG, JPG hoặc WebP.";
export const LOGO_TOO_BIG_MESSAGE = "Logo tối đa 800 KB. Bạn chọn ảnh nhỏ hơn hoặc nén ảnh rồi thử lại nhé.";

export type LogoFormat = "png" | "jpeg" | "webp";

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b);

/**
 * Nhận dạng định dạng ảnh theo nội dung (chữ ký đầu file), KHÔNG tin đuôi file hay Content-Type do trình duyệt khai.
 * Chỉ PNG, JPEG, WebP. SVG (có thể chứa script), GIF và mọi thứ khác trả null.
 */
export function sniffLogoFormat(bytes: Uint8Array): LogoFormat | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  // WebP: "RIFF" + 4 byte độ dài + "WEBP"
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

/** Địa chỉ ảnh logo của tin. `v` = thời điểm tải logo, đổi logo thì địa chỉ đổi nên trình duyệt tải lại. */
export function jobLogoUrl(slug: string, logoAt: Date): string {
  return `/api/viec-lam/logo/${encodeURIComponent(slug)}?v=${logoAt.getTime()}`;
}
