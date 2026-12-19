"use server";

import { ActionError, runAction } from "@/lib/action";
import {
  assembleDraft,
  jobDraftInputSchema,
  jobDraftOutputSchema,
  stripLinks,
  type JobDraft,
} from "@/lib/job-draft";
import { JOB_LEVEL_LABELS, JOB_TYPE_LABELS, resolveProvinces } from "@/lib/jobboard";
import { hasDatabase } from "@/lib/runtime";
import { fillPrompt, getActivePrompt } from "@/server/ai/prompts";
import { AllProvidersFailed, callAi } from "@/server/ai/router";
import { buildAiSafeInput } from "@/server/ai/safe-input";
import { assertUser } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { draftPolicyPublished } from "@/server/jobposting/draft-availability";
import { hitRateLimit, refundRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";

/**
 * Người đăng tin nhờ AI viết nháp mô tả, yêu cầu, quyền lợi. Chỉ thông tin về công việc đi tới AI (tên vị trí, ngành,
 * cấp bậc, hình thức, nơi làm việc, số năm kinh nghiệm, ý chính người đăng gõ), đã che email / số điện thoại.
 * Không gửi tên công ty, mã số thuế, người liên hệ hay bất kỳ dữ liệu ứng viên nào. Không lưu gì ở đây.
 */
export async function draftJobContentAction(input: unknown) {
  return runAction<JobDraft>(async () => {
    const viewer = await assertUser();
    if (!viewer.admin && !viewer.roles.includes("EMPLOYER"))
      throw new ActionError("Chỉ tài khoản doanh nghiệp dùng được phần viết nháp.");
    const value = jobDraftInputSchema.parse(input);
    if (!hasDatabase()) throw new ActionError("Phần viết nháp chưa sẵn sàng.");
    const cfg = await getSetting("jobs");
    if (!cfg.aiDraftEnabled || !cfg.postingEnabled) throw new ActionError("Phần viết nháp đang tắt.");
    if (!(await draftPolicyPublished())) throw new ActionError("Phần viết nháp chưa mở.");

    const key = `job-draft:${viewer.id}`;
    const limit = await hitRateLimit(key, "day", cfg.aiDraftMaxPerDay, { refundOnReject: true });
    if (!limit.ok) throw new ActionError("Hôm nay bạn đã dùng hết lượt viết nháp. Ngày mai thử lại nhé.");

    try {
      const catalog = await getJobCatalog();
      const job = [
        `Title: ${stripLinks(value.title)}`,
        `Field: ${catalog.fields.find((f) => f.slug === value.fieldSlug)?.name ?? ""}`,
        `Level: ${JOB_LEVEL_LABELS[value.level]}`,
        `Type: ${JOB_TYPE_LABELS[value.type]}`,
        `Location: ${resolveProvinces(value.provinceSlugs, catalog.provinces)
          .map((p) => p.name)
          .join(", ")}`,
        `Years of experience required: ${value.experienceYears || "0"}`,
        `NOTES from the employer:\n"""\n${stripLinks(value.notes) || "(none)"}\n"""`,
      ].join("\n");
      const prompt = await getActivePrompt("job_draft");
      const { data } = await callAi(
        buildAiSafeInput({ task: "job_draft", system: prompt.system, user: fillPrompt(prompt.content, { job }) }),
        jobDraftOutputSchema,
      );
      const draft = assembleDraft(data, value);
      if (!draft.description && !draft.requirements)
        throw new ActionError("Bản nháp chưa dùng được. Bạn ghi thêm vài ý chính rồi thử lại.");
      return draft;
    } catch (e) {
      await refundRateLimit(key, "day"); // lỗi hệ thống không làm người dùng mất lượt
      if (e instanceof AllProvidersFailed) throw new ActionError("AI đang bận. Bạn thử lại sau ít phút.");
      throw e;
    }
  });
}
