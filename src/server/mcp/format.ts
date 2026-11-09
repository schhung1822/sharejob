import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { formatDate } from "@/lib/format";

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

/**
 * Ký tự ẩn có thể giấu chỉ dẫn cho AI của người dùng: điều khiển C0/C1 (trừ \t \n), soft hyphen,
 * zero-width / định hướng (bidi), word joiner, BOM, Unicode "tag" (U+E0000-E007F, "ASCII smuggling").
 */
const HIDDEN_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu;

/**
 * Trung hoà nội dung tri thức (admin / AI nhập liệu soạn) trước khi trả cho ứng dụng AI của người dùng:
 * - bỏ ký tự ẩn, chú thích HTML `<!-- -->`, thẻ HTML (nội dung bị ẩn khi client render markdown);
 * - ảnh markdown `![..](url)` → link thường (client tự tải ảnh = rò rỉ dữ liệu hội thoại qua URL);
 * - link markdown có scheme khác http(s) (javascript:, data:...) bị phá cú pháp.
 * Output do chính server dựng không dùng các cú pháp này nên không bị ảnh hưởng.
 */
export function neutralize(text: string): string {
  return text
    .replace(HIDDEN_CHARS, "")
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/<\/?[a-zA-Z][^<>]*>/g, "")
    .replace(/!\[/g, "[")
    .replace(/\]\(\s*(?!https?:)([a-zA-Z][a-zA-Z0-9+.-]*:)/g, "] ($1");
}

/** URL chỉ khi là http(s) hợp lệ (dữ liệu cũ trong DB có thể chưa qua kiểm tra scheme). */
export function safeHttpUrl(url: string | null | undefined): string | null {
  const t = (url ?? "").trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    return u.protocol === "http:" || u.protocol === "https:" ? t : null;
  } catch {
    return null;
  }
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

/**
 * Kết quả tool. `footer` (chú thích pháp lý / nguồn gốc) luôn được giữ nguyên khi phần thân bị rút gọn.
 * `meta` → `_meta` của CallToolResult (vd nguồn gốc nội dung).
 */
export function textResult(md: string, opts: { footer?: string; meta?: Record<string, unknown> } = {}): CallToolResult {
  const f = opts.footer ? neutralize(opts.footer).trim() : "";
  const footer = f ? `\n\n${f}` : "";
  const text = `${finalize(neutralize(md), MAX_OUTPUT_CHARS - footer.length)}${footer}`;
  return { content: [{ type: "text", text }], ...(opts.meta ? { _meta: opts.meta } : {}) };
}

/** Lỗi đầu vào / không tìm thấy - kèm gợi ý tool nên gọi. */
export function errorResult(message: string, hint?: string): CallToolResult {
  return {
    content: [{ type: "text", text: finalize(neutralize(hint ? `${message}\n${hint}` : message)) }],
    isError: true,
  };
}

/** Link tuyệt đối về site (baseUrl không có "/" cuối). */
export function siteUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

/* ---------------- nguồn gốc nội dung (NĐ 142/2026 Điều 18) ---------------- */

export type Provenance = "ai_assisted_human_reviewed" | "ai_generated_unreviewed" | "editorial";

/** Mục tri thức có thể mang nguồn gốc: `sourceId` có = soạn từ nhập liệu AI. */
export type ProvenanceItem = { sourceId: string | null | undefined; updatedAt: Date | string | null | undefined };

/**
 * Nguồn gốc 1 mục tri thức.
 * - Không có sourceId → biên tập viên soạn ("editorial").
 * - Có sourceId: `autoPublish` bật → coi là chưa được duyệt (trừ khi `alwaysReviewed`, vd hồ sơ công ty
 *   không bao giờ tự xuất bản); tắt → đã được biên tập viên duyệt.
 */
export function provenanceOf(item: ProvenanceItem, autoPublish: boolean, alwaysReviewed = false): Provenance {
  if (!item.sourceId) return "editorial";
  return autoPublish && !alwaysReviewed ? "ai_generated_unreviewed" : "ai_assisted_human_reviewed";
}

/** Dòng nhãn nguồn gốc AI (rỗng khi do biên tập viên soạn). */
export function provenanceLine(p: Provenance, reviewedAt: Date | string | null | undefined): string {
  if (p === "ai_generated_unreviewed") return "_Biên soạn tự động bằng AI, chưa được biên tập viên duyệt._";
  if (p === "ai_assisted_human_reviewed")
    return `_Biên soạn với hỗ trợ của AI từ nguồn công khai, đã được biên tập viên duyệt ngày ${formatDate(reviewedAt)}._`;
  return "";
}

/**
 * Gộp nguồn gốc nhiều mục cho `_meta`: có mục chưa duyệt → "ai_generated_unreviewed"; có mục AI đã duyệt →
 * "ai_assisted_human_reviewed"; còn lại "editorial". `reviewedAt` = mốc cập nhật mới nhất của các mục AI.
 * Trả null khi không có mục nào.
 */
export function provenanceMeta(
  entries: Array<{ provenance: Provenance; updatedAt: Date | string | null | undefined }>,
): { provenance: Provenance; reviewedAt: string | null } | null {
  if (!entries.length) return null;
  const ai = entries.filter((e) => e.provenance !== "editorial");
  const provenance: Provenance = ai.some((e) => e.provenance === "ai_generated_unreviewed")
    ? "ai_generated_unreviewed"
    : ai.length
      ? "ai_assisted_human_reviewed"
      : "editorial";
  const times = (provenance === "editorial" ? entries : ai)
    .map((e) => (e.updatedAt ? new Date(e.updatedAt).getTime() : NaN))
    .filter((t) => Number.isFinite(t) && t > 0);
  return {
    provenance,
    reviewedAt:
      provenance === "ai_generated_unreviewed" || !times.length ? null : new Date(Math.max(...times)).toISOString(),
  };
}

/** Chú thích tham khảo cho nội dung về 1 công ty có thật. */
export function companyDisclaimer(o: {
  siteName: string;
  companyName: string;
  aiAssisted: boolean;
  updatedAt: Date | string | null | undefined;
  reportEmail: string;
}): string {
  return `---\n_Thông tin tham khảo do ${o.siteName} tổng hợp từ nguồn công khai${o.aiAssisted ? ", có hỗ trợ của AI" : ""} và được biên tập viên duyệt, cập nhật ngày ${formatDate(o.updatedAt)}. Đây không phải thông tin chính thức, cam kết hay quan điểm của ${o.companyName}; ${o.siteName} không liên kết với ${o.companyName} trừ khi ghi rõ. Quy trình và tiêu chí có thể đã thay đổi - hãy đối chiếu trang tuyển dụng chính thức. Báo sai sót: ${o.reportEmail}._`;
}
