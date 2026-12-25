/**
 * Ảnh của cẩm nang (ảnh bìa và ảnh trong bài): chỉ hai nguồn - ảnh có sẵn trong public/handbook và ảnh quản trị viên tải
 * lên (bảng HandbookImage). Không nhận ảnh từ trang khác: trình duyệt người đọc sẽ gửi địa chỉ IP tới trang đó và ảnh có
 * thể mất hoặc bị đổi bất cứ lúc nào. Hàm thuần, dùng được ở cả trình duyệt và máy chủ.
 */

export const HANDBOOK_IMAGE_MAX_UPLOAD = 6 * 1024 * 1024;
export const HANDBOOK_IMAGE_TOO_BIG = "Ảnh tối đa 6 MB. Bạn chọn ảnh nhỏ hơn hoặc nén ảnh rồi thử lại nhé.";
export const HANDBOOK_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
/** Ảnh tải lên mà không bài nào dùng thì tự xoá sau số ngày này. */
export const HANDBOOK_IMAGE_KEEP_DAYS = 30;

const ROOT = "/api/cam-nang/anh/";
const UPLOADED = /^\/api\/cam-nang\/anh\/([a-z0-9]{10,40})(?:\?s=(\d{1,5})x(\d{1,5}))?$/;
const BUNDLED = /^\/handbook\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:webp|jpe?g|png)$/i;

export type ArticleImageRef = { id: string | null; width: number | null; height: number | null };

/** Địa chỉ ảnh ghi trong bài. Kích thước nằm ngay trên địa chỉ để trang chừa đúng chỗ trước khi ảnh tải xong. */
export function handbookImageSrc(image: { id: string; width: number; height: number }): string {
  return `${ROOT}${image.id}?s=${image.width}x${image.height}`;
}

/** Đọc địa chỉ ảnh; null = không phải ảnh dùng được trong cẩm nang. */
export function parseArticleImage(src: unknown): ArticleImageRef | null {
  if (typeof src !== "string") return null;
  const m = UPLOADED.exec(src);
  if (m) {
    const [width, height] = [Number(m[2] ?? 0), Number(m[3] ?? 0)];
    return width && height ? { id: m[1]!, width, height } : { id: m[1]!, width: null, height: null };
  }
  return BUNDLED.test(src) && !src.includes("..") ? { id: null, width: null, height: null } : null;
}

/** Bản nhỏ của ảnh tải lên (thẻ bài viết, danh sách chọn ảnh); ảnh có sẵn thì trả nguyên. */
export function articleImageThumb(src: string): string {
  const id = parseArticleImage(src)?.id;
  return id ? `${ROOT}${id}?nho=1` : src;
}

/** Bề ngang của bản nhỏ (srcset). */
export const HANDBOOK_THUMB_WIDTH = 640;

/** Mã các ảnh tải lên được nhắc tới trong một đoạn chữ (nội dung bài, ảnh bìa). */
export function handbookImageIds(text: string): string[] {
  return [...new Set([...text.matchAll(/\/api\/cam-nang\/anh\/([a-z0-9]{10,40})/g)].map((m) => m[1]!))];
}

/** Bề ngang tối đa khi hiển thị trong bài: không phóng to quá cỡ thật, ảnh dọc không cao quá một màn hình. */
export function articleImageMaxWidth({ width, height }: ArticleImageRef): number | null {
  return width && height ? Math.min(width, Math.round((640 * width) / height)) : null;
}
