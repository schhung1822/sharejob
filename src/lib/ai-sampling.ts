/**
 * Mô hình Claude có nhận tham số lấy mẫu (`temperature`) hay không.
 *
 * Từ Claude Opus 4.7 trở đi (Opus 4.7/4.8/5/5.5, Sonnet 5/5.5, Haiku 5.5, Fable, Mythos) Anthropic gỡ `temperature`,
 * `top_p`, `top_k`: gửi lên là bị 400 `invalid_request_error`, kể cả đúng giá trị mặc định. Chỉ các đời cũ (đến 4.6 và
 * Claude 3.x) còn nhận. Ngược lại mặc định cho tên lạ: KHÔNG gửi. Gửi thừa thì lỗi, bỏ thiếu thì chỉ lấy mẫu mặc định.
 *
 * Phần thuần (không import gì của máy chủ) để dùng ở cả adapter và màn Admin.
 */

const TAIL = String.raw`(?:-\d{8}|-latest)?`;
/** claude-opus-4-6, claude-sonnet-4-20250514, claude-haiku-4-5-20251001, claude-opus-5-5 ... */
const NEW_STYLE = new RegExp(String.raw`^claude-(opus|sonnet|haiku|fable|mythos)-(\d{1,2})(?:-(\d{1,2}))?${TAIL}$`);
/** claude-3-opus-20240229, claude-3-5-sonnet-latest ... */
const OLD_STYLE = new RegExp(String.raw`^claude-(\d{1,2})(?:-(\d{1,2}))?-(opus|sonnet|haiku)${TAIL}$`);

/**
 * Claude mặc định bật suy luận (không gửi `thinking` vẫn suy luận): Fable/Mythos và Opus, Sonnet, Haiku từ đời 5 trở lên.
 * Opus 4.7/4.8 và các đời cũ không suy luận nếu không bật. Tên lạ: coi như không (không đoán).
 */
export function anthropicThinksByDefault(model: string): boolean {
  const modern = NEW_STYLE.exec(model.trim().toLowerCase());
  if (!modern) return false;
  if (modern[1] === "fable" || modern[1] === "mythos") return true;
  return Number(modern[2]) >= 5;
}

/**
 * Phần suy luận của Claude đời mới tính vào `max_tokens`: đặt 100-4000 là hết hạn mức ngay trong lúc suy luận,
 * câu trả lời rỗng hoặc cụt giữa chừng (đây là lý do "Kiểm tra kết nối" ép 100 token từng báo lỗi). `max_tokens` chỉ là
 * trần, chỉ tính tiền token thật sự dùng, nên nâng sàn lên không làm đắt thêm. Áp ở adapter để cả bản ghi cũ (4000)
 * cũng được sửa mà không cần lưu lại trong Admin.
 */
export const ANTHROPIC_THINKING_MIN_TOKENS = 16_000;

export function anthropicMaxTokens(model: string, configured: number): number {
  return anthropicThinksByDefault(model) ? Math.max(configured, ANTHROPIC_THINKING_MIN_TOKENS) : configured;
}

/** Tên model đúng dạng của Claude (claude-opus-5-5, claude-sonnet-4-6, claude-3-5-sonnet-latest...). */
export function looksLikeClaudeModelId(model: string): boolean {
  const id = model.trim().toLowerCase();
  return NEW_STYLE.test(id) || OLD_STYLE.test(id);
}

export function anthropicAcceptsTemperature(model: string): boolean {
  const id = model.trim().toLowerCase();
  const modern = NEW_STYLE.exec(id);
  if (modern) {
    if (modern[1] === "fable" || modern[1] === "mythos") return false;
    const major = Number(modern[2]);
    const minor = Number(modern[3] ?? 0);
    return major < 4 || (major === 4 && minor <= 6);
  }
  const legacy = OLD_STYLE.exec(id);
  if (legacy) return Number(legacy[1]) <= 3;
  return false;
}
