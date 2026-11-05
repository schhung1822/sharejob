/** Ước lượng token thô (≈ 4 ký tự/token cho tiếng Anh, 3 cho tiếng Việt có dấu). */
export function estimateTokens(text: string): number {
  const nonAscii = (text.match(/[^\x00-\x7F]/g) ?? []).length;
  const ascii = text.length - nonAscii;
  return Math.ceil(ascii / 4 + nonAscii / 2.5);
}
