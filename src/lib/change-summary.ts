/**
 * Tách tóm tắt thay đổi của văn bản pháp lý theo từng phiên bản. Bản mặc định viết dồn thành một đoạn dài, nối nhau
 * bằng "Còn lại như bản x.y.z:". Đoạn đầu là thay đổi mới nhất (`version` = null), các đoạn sau ghi rõ bản gốc.
 * Không bỏ chữ nào ngoài chính câu nối đó; tóm tắt do quản trị viên viết kiểu khác thì giữ nguyên một đoạn.
 */
export type SummaryPart = { version: string | null; text: string };

const JOINT = /Còn lại như bản (\d+\.\d+\.\d+):\s*/g;

export function splitChangeSummary(summary: string | null | undefined): SummaryPart[] {
  const pieces = (summary ?? "").split(JOINT);
  const parts: SummaryPart[] = [];
  // split() với một nhóm bắt trả về [đoạn đầu, phiên bản, đoạn, phiên bản, đoạn, ...]
  for (let i = 0; i < pieces.length; i += 2) {
    const text = pieces[i]!.trim();
    if (text) parts.push({ version: i ? pieces[i - 1]! : null, text });
  }
  return parts;
}
