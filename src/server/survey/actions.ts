"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ACCOUNT_ROLES, ROLE_INFO, destinationForRole } from "@/lib/account-role";
import { ActionError, runAction } from "@/lib/action";
import { RESUME_COOKIE, safeResumePath } from "@/lib/resume-path";
import { assertUser } from "@/server/auth/session";
import { deleteOwnSurveys, skipSurvey, submitSurvey } from "./repo";

/**
 * Server action của khảo sát (người dùng). Mỗi hàm kiểm tra đăng nhập và vai trò trước; người chưa có vai trò đó
 * (kể cả quản trị viên đang xem thử) không ghi được câu trả lời.
 */

const roleSchema = z.enum(ACCOUNT_ROLES, { error: "Vai trò không hợp lệ." });
const answersSchema = z.record(z.string().max(60), z.union([z.string().max(400), z.array(z.string().max(60)).max(30)]));
const submitSchema = z.object({
  role: roleSchema,
  answers: answersSchema,
  firstTime: z.boolean().optional(),
  /** Ô đồng ý đã tích */
  consent: z.boolean(),
  /** Mã băm nội dung form lúc người dùng mở trang (`surveyFormVersion`) */
  formVersion: z.string().regex(/^[a-f0-9]{64}$/, "Nội dung khảo sát không hợp lệ. Bạn tải lại trang."),
});
const skipSchema = z.object({ role: roleSchema, firstTime: z.boolean().optional() });

/** Xong khảo sát lần đầu thì đi tiếp như khi vừa chọn vai trò (việc đang dở, hoặc nhập hồ sơ); sửa lại thì về trang đầu của khu. */
async function nextPage(
  viewer: Awaited<ReturnType<typeof assertUser>>,
  role: z.infer<typeof roleSchema>,
  firstTime: boolean,
) {
  if (!firstTime) return ROLE_INFO[role].home;
  const resume = safeResumePath((await cookies()).get(RESUME_COOKIE)?.value);
  return destinationForRole(role, { resume, isNewRole: true, hasProfile: viewer.hasProfile });
}

export async function submitSurveyAction(input: z.input<typeof submitSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { role, answers, firstTime, consent, formVersion } = submitSchema.parse(input);
    if (!viewer.roles.includes(role)) throw new ActionError("Bạn chưa có vai trò này.");
    await submitSurvey(viewer.id, role, answers, { consent, formVersion });
    revalidatePath(ROLE_INFO[role].home);
    return { redirectTo: await nextPage(viewer, role, Boolean(firstTime)) };
  }, "Đã lưu câu trả lời. Cảm ơn bạn.");
}

export async function skipSurveyAction(input: z.input<typeof skipSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { role, firstTime } = skipSchema.parse(input);
    if (!viewer.roles.includes(role)) throw new ActionError("Bạn chưa có vai trò này.");
    await skipSurvey(viewer.id, role);
    return { redirectTo: await nextPage(viewer, role, Boolean(firstTime)) };
  });
}

const deleteSchema = z.object({ role: roleSchema.optional() });

/** Quyền dữ liệu: xoá câu trả lời khảo sát của chính mình (của một vai trò, hoặc tất cả) - cũng là rút đồng ý. */
export async function deleteMySurveysAction(input?: z.input<typeof deleteSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { role } = deleteSchema.parse(input ?? {});
    const count = await deleteOwnSurveys(viewer.id, role);
    revalidatePath("/app/quyen-du-lieu");
    return { count };
  });
}
