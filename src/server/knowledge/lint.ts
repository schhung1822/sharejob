/**
 * Kiểm tra nhẹ cho câu mẫu bố cục CV (`CvGuideline.sampleLines`).
 * File thuần (không "server-only") để form Admin hiển thị cảnh báo ngay khi gõ.
 *
 * Câu mẫu chỉ nên là khung có chỗ trống `{{bien}}` - không chứa dữ kiện cụ thể
 * (số liệu, năm, tên riêng) vì AI của người dùng có thể chép nguyên câu vào CV (CLAUDE.md §0.2).
 * Hàm chỉ cảnh báo, không chặn lưu.
 */

export type SampleLineWarningCode =
  | "no_placeholder"
  | "bad_placeholder"
  | "percent"
  | "year"
  | "number"
  | "proper_noun";

export type SampleLineWarning = { code: SampleLineWarningCode; message: string };

const PLACEHOLDER = /\{\{\s*[\p{L}\w.]+\s*\}\}/gu;

export function lintSampleLine(line: string): SampleLineWarning[] {
  const text = line.trim();
  if (!text) return [];
  const out: SampleLineWarning[] = [];
  const placeholders = text.match(PLACEHOLDER) ?? [];
  const rest = text.replace(PLACEHOLDER, " ");

  if (/\{|\}/.test(rest)) {
    out.push({ code: "bad_placeholder", message: "Chỗ trống viết chưa đúng - dùng dạng {{ten_bien}}." });
  } else if (!placeholders.length) {
    out.push({ code: "no_placeholder", message: "Chưa có chỗ trống {{bien}} - câu dễ bị chép nguyên vào CV." });
  }

  if (/\d+([.,]\d+)?\s*%/.test(rest)) {
    out.push({ code: "percent", message: "Có số phần trăm cụ thể - thay bằng chỗ trống như {{ket_qua}}." });
  }
  if (/\b(19|20)\d{2}\b/.test(rest)) {
    out.push({ code: "year", message: "Có năm cụ thể - thay bằng chỗ trống như {{thoi_gian}}." });
  }
  const restNoPercentYear = rest.replace(/\d+([.,]\d+)?\s*%/g, " ").replace(/\b(19|20)\d{2}\b/g, " ");
  if (/\d/.test(restNoPercentYear)) {
    out.push({ code: "number", message: "Có con số cụ thể - thay bằng chỗ trống như {{so_lieu}}." });
  }
  // 2+ từ viết hoa chữ cái đầu liên tiếp: thường là tên riêng (công ty, trường, sản phẩm).
  if (/(?:^|[^\p{L}])\p{Lu}[\p{L}&.-]*(?:\s+\p{Lu}[\p{L}&.-]*)+/u.test(rest)) {
    out.push({ code: "proper_noun", message: "Có thể chứa tên riêng - kiểm tra lại, nên thay bằng chỗ trống." });
  }
  return out;
}

/** Cảnh báo cho nhiều câu: trả về theo chỉ số dòng, bỏ dòng không có cảnh báo. */
export function lintSampleLines(lines: string[]): Array<{ index: number; warnings: SampleLineWarning[] }> {
  return lines
    .map((l, index) => ({ index, warnings: lintSampleLine(l) }))
    .filter((r) => r.warnings.length > 0);
}
