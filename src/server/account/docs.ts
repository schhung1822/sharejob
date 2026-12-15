import "server-only";
import { COLLABORATOR_MIN_DOC_VERSION } from "@/lib/account-role";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { getPublishedDoc } from "@/server/legal";

/**
 * Điều khoản dịch vụ và Chính sách bảo mật đã công bố có đủ mới để nhận đăng ký cộng tác viên không?
 * Cần cả hai đã công bố và từ `COLLABORATOR_MIN_DOC_VERSION` trở lên. Đủ thì trả bản Điều khoản để gắn vào bằng chứng
 * xác nhận tuổi; thiếu hoặc cũ hơn thì trả null (không nhận đăng ký).
 */
export async function loadCollaboratorDocs(): Promise<{ version: string; contentHash: string } | null> {
  const [terms, privacy] = await Promise.all([getPublishedDoc("TERMS"), getPublishedDoc("PRIVACY")]);
  if (!terms || !privacy) return null;
  if (
    !isDocVersionAtLeast(terms.version, COLLABORATOR_MIN_DOC_VERSION) ||
    !isDocVersionAtLeast(privacy.version, COLLABORATOR_MIN_DOC_VERSION)
  )
    return null;
  return { version: terms.version, contentHash: terms.contentHash };
}
