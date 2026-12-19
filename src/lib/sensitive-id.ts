/**
 * Phát hiện số giấy tờ tuỳ thân (CCCD/CMND/hộ chiếu) trong văn bản người dùng nhập.
 * Ô văn bản tự do KHÔNG nhận số CCCD (dữ liệu nhạy cảm theo NĐ 356/2025) - mọi ô tự do phải chạy qua đây trước khi lưu.
 * Chỉ có hai ô riêng, đóng sẵn và có đồng ý riêng được nhận số CCCD (hộ kinh doanh ở trang xác minh doanh nghiệp,
 * cộng tác viên ở trang xác minh danh tính); các ô đó không đi qua hàm này.
 *
 * - CCCD 12 số luôn bắt đầu bằng mã tỉnh 0xx → chỉ bắt dãy 12 số bắt đầu bằng 0 (có thể có dấu cách/chấm/gạch),
 *   để không nhầm với số tiền như 100.000.000.000.
 * - CMND 9 số, số định danh, hộ chiếu: chỉ bắt khi đi kèm từ khoá.
 */
const CCCD = /(?<![\d+])0\d{2}[\s.-]?\d{3}[\s.-]?\d{3}[\s.-]?\d{3}(?![\d])/;
// Mỗi \s* phải cách nhau bằng một thành phần bắt buộc: ba \s* liền nhau làm thời gian dò tăng theo lập phương khi gặp
// chuỗi khoảng trắng dài, treo cả máy chủ
const KEYWORD_ID =
  /(?:cccd|cmnd|cmtnd|căn\s*cước|can\s*cuoc|chứng\s*minh\s*(?:nhân\s*dân|thư)|chung\s*minh\s*nhan\s*dan|định\s*danh\s*cá\s*nhân|dinh\s*danh|hộ\s*chiếu|ho\s*chieu|passport|id\s*card|national\s*id)\s*(?:(?:số|so|no\.?|number|#)\s*)?(?:[:\-–]\s*)?[A-Z]?\d{6,}/i;

export const ID_NUMBER_MESSAGE =
  "Không nhập số CCCD/CMND, hộ chiếu hay số giấy tờ tuỳ thân vào ô này. Nhà tuyển dụng cũng không cần các số đó trên CV.";

export function containsIdNumber(text: string): boolean {
  return CCCD.test(text) || KEYWORD_ID.test(text);
}

/** Duyệt mọi chuỗi trong một đối tượng; trả về đường dẫn (VD "experience.0.bullets.1") của chuỗi đầu tiên chứa số giấy tờ. */
export function findIdNumberPath(
  value: unknown,
  skip: ReadonlySet<string> = new Set(),
  path: string[] = [],
): string | null {
  if (typeof value === "string") return containsIdNumber(value) ? path.join(".") : null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findIdNumberPath(value[i], skip, [...path, String(i)]);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (skip.has(k)) continue;
      const hit = findIdNumberPath(v, skip, [...path, k]);
      if (hit !== null) return hit;
    }
  }
  return null;
}
