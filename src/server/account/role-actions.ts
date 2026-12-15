"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { ACCOUNT_ROLES, destinationForRole } from "@/lib/account-role";
import { SURVEY_PATH } from "@/lib/survey";
import { ActionError, runAction } from "@/lib/action";
import { RESUME_COOKIE, safeResumePath } from "@/lib/resume-path";
import { assertUser } from "@/server/auth/session";
import { surveyReminder } from "@/server/survey/repo";
import { addRole, setActiveRole } from "./roles";

const roleSchema = z.enum(ACCOUNT_ROLES, { error: "Vai trò không hợp lệ." });
const chooseSchema = z.object({ role: roleSchema, confirmAdult: z.boolean().optional() });

/** Trang chọn vai trò: thêm vai trò (nếu chưa có) rồi trả về nơi cần tới. */
export async function chooseRoleAction(input: z.input<typeof chooseSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { role, confirmAdult } = chooseSchema.parse(input);
    const isNewRole = !viewer.roles.includes(role);
    if (isNewRole) {
      await addRole(viewer.id, role, { confirmAdult });
    } else {
      await setActiveRole(viewer.id, role);
    }
    // Vai trò mới: mời trả lời khảo sát trước (bỏ qua được); xong thì đi tiếp đúng như bên dưới
    if (isNewRole && (await surveyReminder(viewer.id, role)) === "todo")
      return { redirectTo: `${SURVEY_PATH[role]}?lan-dau=1` };
    const resume = safeResumePath((await cookies()).get(RESUME_COOKIE)?.value);
    return { redirectTo: destinationForRole(role, { resume, isNewRole, hasProfile: viewer.hasProfile }) };
  });
}

/** Menu "Chuyển khu": chỉ ghi nhớ khu đang dùng, không thêm vai trò. */
export async function switchRoleAction(role: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const next = roleSchema.parse(role);
    // Quản trị viên xem được mọi khu
    if (!viewer.admin && !viewer.roles.includes(next)) throw new ActionError("Bạn chưa có vai trò này.");
    await setActiveRole(viewer.id, next);
    return { role: next };
  });
}
