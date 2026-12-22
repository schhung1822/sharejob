import "server-only";
import { stripLinks } from "@/lib/job-draft";
import {
  SOURCE_TEXT_MAX,
  SOURCE_TEXT_MIN,
  extractSourceText,
  isContactLine,
  normalizeForScrub,
} from "@/lib/job-source";
import { redact } from "@/lib/redact";
import { looksLikeCandidateCv } from "@/server/knowledge/ingest-match";
import { SourceFetchError, fetchSourcePage } from "./source-fetch";

// Dòng còn sót email hoặc số điện thoại sau khi che: bỏ cả dòng (cùng mẫu với buildAiSafeInput, nơi sẽ từ chối cả yêu cầu)
const LEFTOVER = [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, /(?<!\d)(?:\+?84|0)\d{9,10}(?!\d)/];

/**
 * Chữ công khai của trang đã bỏ thông tin liên hệ, sẵn sàng đưa cho AI viết nháp tin. Trang là dữ liệu bên ngoài nên:
 *  1. chuẩn hoá ký tự (bỏ ký tự vô hình, đổi dạng toàn chiều rộng) để không bị lách;
 *  2. BỎ CẢ DÒNG có dấu hiệu liên hệ, định danh hay tên người (email, số dài, nhãn Zalo / MST / STK / CMND, kính ngữ + tên...);
 *  3. che và thay đường dẫn, email, số còn sót ở các dòng giữ lại.
 * Không bảo đảm tuyệt đối với tên riêng không có kính ngữ: đó là lý do người đăng chỉ được dán trang của chính công ty.
 */
export function scrubSourceText(text: string): string {
  const kept = normalizeForScrub(text)
    .split("\n")
    .filter((line) => !isContactLine(line))
    .join("\n");
  const masked = stripLinks(redact(kept).text);
  const lines = masked.split("\n").filter((line) => !LEFTOVER.some((re) => re.test(line)));
  return lines.join("\n").slice(0, SOURCE_TEXT_MAX).trim();
}

/** Tải trang, rút chữ, che liên hệ. Lỗi người dùng gặp được là `SourceFetchError` (lời nhắn tiếng Việt). */
export async function readSourcePage(url: string): Promise<string> {
  const html = await fetchSourcePage(url);
  const extracted = extractSourceText(html).text;
  // Trang là CV hay hồ sơ cá nhân của một người (người đăng dán nhầm hoặc cố ý): không đưa cho AI
  if (looksLikeCandidateCv(extracted) || looksLikeCandidateCv(redact(extracted).text))
    throw new SourceFetchError(
      "Trang này giống CV hoặc hồ sơ cá nhân nên không đọc được. Bạn chỉ dán link website hoặc tin tuyển dụng của công ty.",
    );
  const text = scrubSourceText(extracted);
  if (text.length < SOURCE_TEXT_MIN)
    throw new SourceFetchError(
      "Trang này gần như không có chữ để đọc (nội dung có thể tải bằng JavaScript hoặc cần đăng nhập). Bạn sao chép nội dung rồi dán vào ô Ý chính.",
    );
  return text;
}
