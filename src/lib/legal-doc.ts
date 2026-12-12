/**
 * Tiêu đề và dòng "Phiên bản ..." ở đầu văn bản pháp lý đã được hiện ở khối đầu trang nên bỏ khỏi phần thân.
 * Văn bản admin soạn không có hai dòng này thì giữ nguyên.
 */
export function stripLegalHeader(content: string): string {
  return content
    .replace(/^\s*#\s+[^\n]*\n+/, "")
    .replace(/^\s*Phiên bản [^\n]*\n+/, "")
    .trim();
}
