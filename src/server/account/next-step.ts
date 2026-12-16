import "server-only";
import { cookies } from "next/headers";
import { ROLE_INFO, destinationForRole, type AccountRole } from "@/lib/account-role";
import { PHONE_VERIFY_PATH } from "@/lib/phone-verify";
import { RESUME_COOKIE, safeResumePath } from "@/lib/resume-path";
import { SURVEY_PATH } from "@/lib/survey";
import { surveyReminder } from "@/server/survey/repo";
import { shouldPromptPhone } from "@/server/verification/account";

/**
 * Nơi tới sau khi một người VỪA thêm vai trò mới, theo thứ tự: xác minh số điện thoại (chỉ khi đã mở và vai trò thuộc
 * diện xác minh) → khảo sát (nếu chưa làm) → trang đầu của khu (hoặc việc đang dở trước khi đăng nhập). Mỗi bước đều bỏ qua
 * được. `skipPhone` dùng khi người dùng đang ở bước xác minh và muốn đi tiếp (làm xong hoặc "Để sau").
 */
export async function nextStepAfterNewRole(
  viewer: { id: string; hasProfile: boolean },
  role: AccountRole,
  opts: { skipPhone?: boolean } = {},
): Promise<string> {
  if (!opts.skipPhone && (await shouldPromptPhone(viewer.id, role)))
    return `${PHONE_VERIFY_PATH}?vai-tro=${ROLE_INFO[role].slug}&lan-dau=1`;
  if ((await surveyReminder(viewer.id, role)) === "todo") return `${SURVEY_PATH[role]}?lan-dau=1`;
  const resume = safeResumePath((await cookies()).get(RESUME_COOKIE)?.value);
  return destinationForRole(role, { resume, isNewRole: true, hasProfile: viewer.hasProfile });
}
