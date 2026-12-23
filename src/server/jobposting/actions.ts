"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { checkScreeningQuestion } from "@/lib/hiring";
import { parsePostingInput } from "@/lib/job-posting";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { ID_NUMBER_MESSAGE, findIdNumberPath } from "@/lib/sensitive-id";
import { assertUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { getPublishedDoc, recordConsent } from "@/server/legal";
import { getJobCatalog } from "@/server/jobboard";
import { getSetting } from "@/server/settings";
import { trackSharedEvent } from "@/server/tracking/server-events";
import { readLogoChange } from "./logo";
import { extendPostingCheck } from "@/lib/posting-lifecycle";
import { closePosting, deletePosting, extendPosting, getOwnPosting, readOwnLogo, savePosting } from "./repo";

/** Thao tác của người đăng tin trên tin của chính họ. */

const idSchema = z.string().min(1).max(40);
/** Ô chứa đường dẫn: dãy số dài trong URL (id fanpage...) không phải số giấy tờ. */
const URL_FIELDS = new Set(["companyWebsite", "sourceUrl"]);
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
    // Mọi tin nhận hồ sơ qua sharejob.vn: schema đã bắt buộc mã số thuế, tên pháp lý và cam kết xử lý hồ sơ (`receiverDuty`);
    // mô tả công việc phải đủ số ký tự tối thiểu theo cài đặt
    const value = parsePostingInput(input, cfg.descriptionMinChars);
    const hit = findIdNumberPath(value, SKIP_ID_CHECK);
    if (hit !== null) throw new ActionError(ID_NUMBER_MESSAGE, { [hit.split(".")[0]]: ID_NUMBER_MESSAGE });
    const catalog = await getJobCatalog();
    if (!catalog.fields.some((f) => f.slug === value.fieldSlug))
      throw new ActionError("Ngành này không còn trong danh mục.", { fieldSlug: "Chọn lại ngành." });
    if (!value.provinceSlugs.every((s) => catalog.provinces.some((p) => p.slug === s)))
      throw new ActionError("Nơi làm việc không còn trong danh mục.", { provinceSlugs: "Chọn lại nơi làm việc." });
    const { screeningMax } = await loadHiringGate();
    if (screeningMax > 0) {
      const questions = value.screeningQuestions;
      if (questions.length > screeningMax)
        throw new ActionError(`Mỗi tin tối đa ${screeningMax} câu hỏi sàng lọc.`, {
          screeningQuestions: "Bớt câu hỏi.",
        });
      for (const [i, q] of questions.entries()) {
        const problem = checkScreeningQuestion(q);
        if (problem) throw new ActionError(`Câu hỏi ${i + 1}: ${problem}`, { screeningQuestions: problem });
      }
    }
    // Chuẩn hoá logo trước khi lưu: logo lỗi thì không lưu dở tin
    let logo = await readLogoChange(fd);
    // Nhân bản tin: tin mới mang theo logo của tin gốc (của chính người này) trừ khi họ chọn logo khác hoặc bỏ logo
    const copyLogoFrom = fd.get("copyLogoFrom");
    if (!id && logo.kind === "keep" && typeof copyLogoFrom === "string" && copyLogoFrom) {
      const data = await readOwnLogo(viewer.id, idSchema.parse(copyLogoFrom));
      if (data) logo = { kind: "set", data };
    }
    const saved = await savePosting(viewer.id, value, id, cfg.maxPendingPerUser, logo, screeningMax > 0);
    // Bằng chứng đồng ý công khai (giữ lại cả khi tin bị sửa hay xoá), gắn phiên bản Chính sách bảo mật lúc đó
    await recordConsent(viewer.id, "JOB_POSTING_PUBLIC", true, await getPublishedDoc("PRIVACY"), undefined, saved.id);
    // Người đăng cam kết xử lý hồ sơ ứng viên (Điều khoản mục 4b.7, 4c): mỗi lần gửi tin
    await recordConsent(viewer.id, "APPLICATION_RECEIVER", true, await getPublishedDoc("TERMS"), undefined, saved.id);
    await audit({
      actorId: viewer.id,
      action: "jobposting.submit",
      targetType: "jobPosting",
      targetId: saved.id,
      ...(logo.kind === "keep" ? {} : { meta: { logo: logo.kind } }),
    });
    revalidatePath("/app/tin-tuyen-dung");
    // Đo lường chuyển đổi cho tin mới (sửa tin không tính): chỉ tên sự kiện và mã sự kiện, không nội dung tin
    const eventId = id
      ? null
      : await trackSharedEvent("job_posting_submitted", { userId: viewer.id, path: "/app/tin-tuyen-dung" });
    return { ...saved, eventId };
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

/**
 * Gia hạn tin đang hiển thị (hoặc vừa hết hạn) thêm `jobs.postingDays` ngày, không cần duyệt lại vì nội dung không đổi.
 * Chỉ chủ tin, doanh nghiệp đã xác minh, trong cửa sổ `extendWindowDays` / `extendGraceDays` (xem posting-lifecycle).
 */
export async function extendJobPostingAction(id: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const postingId = idSchema.parse(id);
    const cfg = await getSetting("jobs");
    const posting = await getOwnPosting(viewer.id, postingId);
    if (!posting) throw new ActionError("Không tìm thấy tin này.");
    const check = extendPostingCheck(
      { status: posting.status, deadline: posting.deadline, employerVerified: posting.employer.verifiedAt !== null },
      new Date(),
      cfg,
    );
    if (!check.ok) throw new ActionError(check.reason);
    // posting.deadline chắc chắn khác null khi check.ok
    await extendPosting(viewer.id, postingId, posting.deadline as Date, check.newDeadline);
    await audit({
      actorId: viewer.id,
      action: "jobposting.extend",
      targetType: "jobPosting",
      targetId: postingId,
      meta: { to: check.newDeadline.toISOString() },
    });
    revalidatePath("/app/tin-tuyen-dung");
    return { deadline: check.newDeadline.toISOString() };
  }, "Đã gia hạn tin.");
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
