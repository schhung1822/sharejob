import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { SURVEY_MIN_DOC_VERSION } from "@/lib/survey";
import { getPublishedDoc } from "@/server/legal";

/**
 * Chính sách bảo mật đã công bố có đủ mới để nhận câu trả lời khảo sát không?
 * Cần bản đã công bố từ `SURVEY_MIN_DOC_VERSION` trở lên (bản có mục về khảo sát): thiếu hoặc cũ hơn thì KHÔNG nhận và không
 * nhắc khảo sát, tránh ghi nhận đồng ý với văn bản chưa nói gì về việc này.
 */
export async function loadSurveyDocs(): Promise<{ ok: true; privacyVersion: string } | { ok: false }> {
  const privacy = await getPublishedDoc("PRIVACY");
  if (!privacy || !isDocVersionAtLeast(privacy.version, SURVEY_MIN_DOC_VERSION)) return { ok: false };
  return { ok: true, privacyVersion: privacy.version };
}
