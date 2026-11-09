import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/**
 * Định dạng kết quả tool MCP: markdown tiếng Việt gọn, có giới hạn độ dài.
 * File thuần (không DB) để test được.
 */

/** Giới hạn ký tự cho 1 kết quả tool (AI đọc nhanh, không tràn ngữ cảnh). */
export const MAX_OUTPUT_CHARS = 7000;

/** "★★★★☆ (4/5)" */
export function stars(n: number): string {
  const v = Math.max(0, Math.min(5, Math.round(n)));
  return `${"★".repeat(v)}${"☆".repeat(5 - v)} (${v}/5)`;
}

/** Cắt chuỗi gọn trên 1 dòng (bỏ xuống dòng thừa). */
export function clip(text: string | null | undefined, max: number): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/** Cắt đoạn văn nhiều dòng (giữ xuống dòng). */
export function clipBlock(text: string | null | undefined, max: number): string {
  const t = (text ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function joinList(items: Array<string | null | undefined>, sep = ", "): string {
  return items
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .join(sep);
}

/** "Còn N mục, thu hẹp bằng tham số ..." */
export function moreNote(remaining: number, hint: string): string {
  return remaining > 0 ? `\n_Còn ${remaining} mục nữa. ${hint}_` : "";
}

/** Giữ kết quả ≤ MAX_OUTPUT_CHARS, cắt ở ranh giới dòng. */
export function finalize(md: string, max = MAX_OUTPUT_CHARS): string {
  const t = md.replace(/\n{3,}/g, "\n\n").trim();
  if (t.length <= max) return t;
  const note = "\n\n_(Kết quả đã được rút gọn. Thu hẹp bằng tham số để xem chi tiết hơn.)_";
  const cut = t.slice(0, max - note.length);
  const nl = cut.lastIndexOf("\n");
  return `${nl > max / 2 ? cut.slice(0, nl) : cut}${note}`;
}

export function textResult(md: string): CallToolResult {
  return { content: [{ type: "text", text: finalize(md) }] };
}

/** Lỗi đầu vào / không tìm thấy - kèm gợi ý tool nên gọi. */
export function errorResult(message: string, hint?: string): CallToolResult {
  return { content: [{ type: "text", text: finalize(hint ? `${message}\n${hint}` : message) }], isError: true };
}

/** Link tuyệt đối về site (baseUrl không có "/" cuối). */
export function siteUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}
