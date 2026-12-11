"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { jobPostingInputSchema } from "@/lib/job-posting";
import { ID_NUMBER_MESSAGE, findIdNumberPath } from "@/lib/sensitive-id";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getPublishedDoc, recordConsent } from "@/server/legal";
import { getJobCatalog } from "@/server/jobboard";
import { getSetting } from "@/server/settings";
import { closePosting, deletePosting, savePosting } from "./repo";

/** Thao tác của người đăng tin trên tin của chính họ. */

const idSchema = z.string().min(1).max(40);
/** Ô chứa đường dẫn: dãy số dài trong URL (id fanpage...) không phải số giấy tờ. */
const URL_FIELDS = new Set(["companyWebsite", "sourceUrl", "applyUrl"]);

export async function saveJobPostingAction(input: unknown, id?: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cfg = await getSetting("jobs");
    if (!cfg.postingEnabled) throw new ActionError("Hiện trang chưa nhận tin tuyển dụng. Bạn quay lại sau nhé.");
    const value = jobPostingInputSchema.parse(input);
    const hit = findIdNumberPath(value, URL_FIELDS);
    if (hit !== null) throw new ActionError(ID_NUMBER_MESSAGE, { [hit.split(".")[0]]: ID_NUMBER_MESSAGE });
    const catalog = await getJobCatalog();
    if (!catalog.fields.some((f) => f.slug === value.fieldSlug))
      throw new ActionError("Ngành này không còn trong danh mục.", { fieldSlug: "Chọn lại ngành." });
    if (!value.provinceSlugs.every((s) => catalog.provinces.some((p) => p.slug === s)))
      throw new ActionError("Nơi làm việc không còn trong danh mục.", { provinceSlugs: "Chọn lại nơi làm việc." });
    const saved = await savePosting(
      viewer.id,
      value,
      id === undefined ? undefined : idSchema.parse(id),
      cfg.maxPendingPerUser,
    );
    // Bằng chứng đồng ý công khai (giữ lại cả khi tin bị sửa hay xoá), gắn phiên bản Chính sách bảo mật lúc đó
    await recordConsent(viewer.id, "JOB_POSTING_PUBLIC", true, await getPublishedDoc("PRIVACY"));
    await audit({ actorId: viewer.id, action: "jobposting.submit", targetType: "jobPosting", targetId: saved.id });
    revalidatePath("/app/tin-tuyen-dung");
    return saved;
  }, "Đã gửi tin. Tin sẽ hiển thị sau khi được duyệt.");
}

export async function closeJobPostingAction(id: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const postingId = idSchema.parse(id);
    await closePosting(viewer.id, postingId);
    await audit({ actorId: viewer.id, action: "jobposting.close", targetType: "jobPosting", targetId: postingId });
    revalidatePath("/app/tin-tuyen-dung");
  }, "Đã đóng tin.");
}

export async function deleteJobPostingAction(id: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const postingId = idSchema.parse(id);
    await deletePosting(viewer.id, postingId);
    await audit({ actorId: viewer.id, action: "jobposting.delete", targetType: "jobPosting", targetId: postingId });
    revalidatePath("/app/tin-tuyen-dung");
  }, "Đã xoá tin.");
}
