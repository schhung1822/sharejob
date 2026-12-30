"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { ACCOUNT_AVATAR_MAX_PER_DAY, ACCOUNT_AVATAR_MAX_UPLOAD_BYTES, ACCOUNT_AVATAR_TOO_BIG } from "@/lib/avatar";
import { assertUser } from "@/server/auth/session";
import { hitRateLimit } from "@/server/rate-limit";
import { avatarUploadOpen, clearAvatar, saveAvatar } from "./avatar";

/** Ảnh đại diện của tài khoản: mọi action chỉ tác động tới tài khoản của chính người gọi. */

/** Tải ảnh riêng lên. Ô tệp tên `file`; máy chủ tự nhận dạng, cắt vuông, nén lại và bỏ metadata. */
export async function uploadAvatarAction(form: FormData) {
  return runAction(async () => {
    const viewer = await assertUser();
    if (!(await avatarUploadOpen()))
      throw new ActionError("Tải ảnh đại diện riêng chưa mở. Bạn vẫn dùng được ảnh của tài khoản Google.");
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new ActionError("Bạn chọn một ảnh để tải lên nhé.");
    if (file.size > ACCOUNT_AVATAR_MAX_UPLOAD_BYTES) throw new ActionError(ACCOUNT_AVATAR_TOO_BIG);
    const quota = await hitRateLimit(`account-avatar:${viewer.id}`, "day", ACCOUNT_AVATAR_MAX_PER_DAY);
    if (!quota.ok) throw new ActionError("Bạn đã đổi ảnh nhiều lần trong hôm nay. Bạn quay lại vào ngày mai nhé.");
    await saveAvatar(viewer.id, new Uint8Array(await file.arrayBuffer()));
    revalidatePath("/app", "layout");
    revalidatePath("/admin", "layout");
    return { kind: "custom" as const };
  }, "Đã đổi ảnh đại diện.");
}

const modeSchema = z.object({ mode: z.enum(["google", "none"]) });

/**
 * Bỏ ảnh riêng: `google` quay về ảnh của tài khoản Google, `none` không hiện ảnh nào. Luôn làm được, kể cả khi việc tải
 * ảnh riêng đang đóng (xoá ảnh là quyền của người dùng).
 */
export async function setAvatarModeAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { mode } = modeSchema.parse(input);
    await clearAvatar(viewer.id, mode === "none");
    revalidatePath("/app", "layout");
    revalidatePath("/admin", "layout");
    return { kind: mode };
  }, "Đã cập nhật ảnh đại diện.");
}
