"use server";

import { ActionError, runAction } from "@/lib/action";
import { HANDBOOK_IMAGE_MAX_UPLOAD, HANDBOOK_IMAGE_TOO_BIG } from "@/lib/handbook-image";
import { audit } from "@/server/audit";
import { assertAdmin } from "@/server/auth/session";
import { addHandbookImage, recentHandbookImages } from "@/server/handbook/images";
import { hitRateLimit } from "@/server/rate-limit";

const UPLOADS_PER_DAY = 300;

/** Tải một ảnh vào kho ảnh cẩm nang. Ảnh chỉ công khai khi một bài đã đăng dùng tới. */
export async function uploadHandbookImage(fd: FormData) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new ActionError("Bạn chưa chọn ảnh.");
    if (file.size > HANDBOOK_IMAGE_MAX_UPLOAD) throw new ActionError(HANDBOOK_IMAGE_TOO_BIG);
    const rate = await hitRateLimit(`handbook-image:${admin.id}`, "day", UPLOADS_PER_DAY, { refundOnReject: true });
    if (!rate.ok) throw new ActionError("Bạn đã tải nhiều ảnh trong hôm nay. Mai bạn tải tiếp nhé.");
    const image = await addHandbookImage(new Uint8Array(await file.arrayBuffer()), admin.id);
    await audit({
      actorId: admin.id,
      action: "handbook.image.upload",
      targetType: "handbook-image",
      targetId: image.id,
    });
    return { src: image.src };
  });
}

/** Ảnh đã tải lên gần đây, mới nhất trước. */
export async function listHandbookImages() {
  return runAction(async () => {
    await assertAdmin("content.manage");
    return { images: await recentHandbookImages() };
  });
}
