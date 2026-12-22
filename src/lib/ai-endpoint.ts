/**
 * Dựng địa chỉ gọi từ "Base URL" người dùng nhập. Người dùng hay dán nguyên đường dẫn đầy đủ
 * (…/v1/messages, …/chat/completions) hoặc thiếu/thừa `/v1`; nối mù quáng ra …/v1/messages/v1/messages (404).
 * Phần thuần để dùng ở adapter, màn Admin và test.
 */

const trimSlash = (s: string) => s.trim().replace(/\/+$/, "");

/** https://api.anthropic.com | …/v1 | …/v1/messages → …/v1/messages */
export function anthropicMessagesUrl(baseUrl: string): string {
  const base = trimSlash(baseUrl);
  if (base.endsWith("/v1/messages")) return base;
  if (base.endsWith("/v1")) return `${base}/messages`;
  return `${base}/v1/messages`;
}

/** https://api.deepseek.com/v1 | …/v1/chat/completions → …/chat/completions */
export function openaiChatUrl(baseUrl: string): string {
  const base = trimSlash(baseUrl);
  return base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
}
