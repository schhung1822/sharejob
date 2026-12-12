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
import { readLogoChange } from "./logo";
import { closePosting, deletePosting, savePosting } from "./repo";

/** Thao tác của người đăng tin trên tin của chính họ. */

const idSchema = z.string().min(1).max(40);
/** Ô chứa đường dẫn: dãy số dài trong URL (id fanpage...) không phải số giấy tờ. */
const URL_FIELDS = new Set(["companyWebsite", "sourceUrl", "applyUrl"]);
/** Mã số thuế đã được schema kiểm tra chặt (đúng 10 hoặc 13 số): không chạy bộ dò số giấy tờ trên ô này. */
const SKIP_ID_CHECK = new Set([...URL_FIELDS, "taxCode"]);

/** Dữ liệu form dạng JSON; quá lớn thì bỏ qua không đọc (giới hạn thực tế của form chỉ vài chục KB). */
const MAX_FORM_JSON = 100_000;

/**
 * Lưu tin (tạo mới hoặc sửa). Nhận FormData để kèm logo:
 * `data` = JSON của form, `id` = mã tin khi sửa, `logoChange` = keep | set | remove, `logo` = file ảnh khi `set`.
 */
export async function saveJobPostingAction(fd: FormData) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cfg = await getSetting("jobs");
    if (!cfg.postingEnabled) throw new ActionError("Hiện trang chưa nhận tin tuyển dụng. Bạn quay lại sau nhé.");
    const raw = fd.get("data");
    let input: unknown;
    try {
      if (typeof raw !== "string" || raw.length > MAX_FORM_JSON) throw new Error("form");
      input = JSON.parse(raw);
    } catch {
      throw new ActionError("Dữ liệu gửi lên chưa đúng. Bạn tải lại trang rồi thử lại nhé.");
    }
    const rawId = fd.get("id");
    const id = typeof rawId === "string" && rawId ? idSchema.parse(rawId) : undefined;
    // Schema đã bắt buộc `receiverDuty` khi `acceptApplications` = true
    const parsed = jobPostingInputSchema.parse(input);
    // Nhận hồ sơ qua sharejob.vn chỉ có hiệu lực khi công tắc tổng bật; tắt thì tin phải có email hoặc đường dẫn nhận hồ sơ
    const value = { ...parsed, acceptApplications: parsed.acceptApplications && cfg.applicationsEnabled };
    if (!value.acceptApplications && !value.applyEmail && !value.applyUrl) {
      const message = "Cho ứng viên biết cách nộp hồ sơ: nhập email hoặc đường dẫn nhận hồ sơ.";
      throw new ActionError(message, { applyEmail: message });
    }
    const hit = findIdNumberPath(value, SKIP_ID_CHECK);
    if (hit !== null) throw new ActionError(ID_NUMBER_MESSAGE, { [hit.split(".")[0]]: ID_NUMBER_MESSAGE });
    const catalog = await getJobCatalog();
    if (!catalog.fields.some((f) => f.slug === value.fieldSlug))
      throw new ActionError("Ngành này không còn trong danh mục.", { fieldSlug: "Chọn lại ngành." });
    if (!value.provinceSlugs.every((s) => catalog.provinces.some((p) => p.slug === s)))
      throw new ActionError("Nơi làm việc không còn trong danh mục.", { provinceSlugs: "Chọn lại nơi làm việc." });
    // Chuẩn hoá logo trước khi lưu: logo lỗi thì không lưu dở tin
    const logo = await readLogoChange(fd);
    const saved = await savePosting(viewer.id, value, id, cfg.maxPendingPerUser, logo);
    // Bằng chứng đồng ý công khai (giữ lại cả khi tin bị sửa hay xoá), gắn phiên bản Chính sách bảo mật lúc đó
    await recordConsent(viewer.id, "JOB_POSTING_PUBLIC", true, await getPublishedDoc("PRIVACY"), undefined, saved.id);
    // Người đăng cam kết xử lý hồ sơ ứng viên (Điều khoản mục 4b.7, 4c): mỗi lần gửi tin có nhận hồ sơ qua sharejob.vn
    if (value.acceptApplications)
      await recordConsent(viewer.id, "APPLICATION_RECEIVER", true, await getPublishedDoc("TERMS"), undefined, saved.id);
    await audit({
      actorId: viewer.id,
      action: "jobposting.submit",
      targetType: "jobPosting",
      targetId: saved.id,
      ...(logo.kind === "keep" ? {} : { meta: { logo: logo.kind } }),
    });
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
