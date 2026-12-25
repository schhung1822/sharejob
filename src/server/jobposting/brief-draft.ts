"use server";

import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import {
  BRIEF_SOURCE_MAX,
  assembleBrief,
  dropCompanyName,
  dropPersonLines,
  jobBriefOutputSchema,
  titleForScrub,
} from "@/lib/job-brief";
import { fenceText } from "@/lib/job-draft";
import { JOB_LEVEL_LABELS } from "@/lib/jobboard";
import { richTextToPlain } from "@/lib/rich-text";
import { fillPrompt, getActivePrompt } from "@/server/ai/prompts";
import { AllProvidersFailed, callAi } from "@/server/ai/router";
import { buildAiSafeInput } from "@/server/ai/safe-input";
import { assertAdmin } from "@/server/auth/session";
import { canDraftBrief } from "@/server/jobposting/brief-availability";
import { scrubSourceText } from "@/server/jobposting/source-page";
import { hitRateLimit, refundRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";

const inputSchema = z.object({ postingId: z.string().regex(/^[a-z0-9]{10,40}$/i, "Tin không hợp lệ.") });

/**
 * Quản trị viên nhờ AI viết nháp ghi chú tuyển cho cộng tác viên. AI chỉ nhận nội dung tin ĐANG HIỂN THỊ công khai: tên vị
 * trí, cấp bậc, số năm, mô tả, yêu cầu, quyền lợi; đã bỏ tên công ty, dòng có liên hệ và đường dẫn. Không đọc hồ sơ ứng
 * viên, lời mời, nhận xét hay dữ liệu cộng tác viên. Không lưu gì ở đây.
 */
export async function draftJobBriefAction(input: unknown) {
  return runAction<{ brief: string }>(async () => {
    const admin = await assertAdmin("referrals.manage");
    const { postingId } = inputSchema.parse(input);
    if (!(await canDraftBrief())) throw new ActionError("Phần viết nháp chưa mở.");
    const posting = await db.jobPosting.findFirst({
      where: {
        id: postingId,
        status: "PUBLISHED",
        OR: [{ deadline: null }, { deadline: { gt: new Date() } }],
        referralJob: { is: { closedAt: null } },
      },
      select: {
        title: true,
        level: true,
        experienceYears: true,
        description: true,
        requirements: true,
        benefits: true,
        employer: { select: { name: true } },
      },
    });
    if (!posting) throw new ActionError("Tin này không đang mở tuyển hộ.");

    const key = `job-brief:${admin.id}`;
    const { aiDraftMaxPerDay } = await getSetting("jobs");
    const limit = await hitRateLimit(key, "day", aiDraftMaxPerDay, { refundOnReject: true });
    if (!limit.ok) throw new ActionError("Hôm nay bạn đã dùng hết lượt viết nháp. Ngày mai thử lại nhé.");
    try {
      const clean = (text: string) =>
        scrubSourceText(dropPersonLines(dropCompanyName(richTextToPlain(text), posting.employer.name))).trim() ||
        "(none)";
      const job = [
        `Title: ${clean(titleForScrub(posting.title))}`,
        `Level: ${JOB_LEVEL_LABELS[posting.level as keyof typeof JOB_LEVEL_LABELS] ?? ""}`,
        `Years of experience required: ${posting.experienceYears ?? 0}`,
        `Duties:\n${clean(posting.description)}`,
        `Requirements:\n${clean(posting.requirements)}`,
        `Benefits:\n${clean(posting.benefits)}`,
      ]
        .join("\n")
        .slice(0, BRIEF_SOURCE_MAX);
      const prompt = await getActivePrompt("job_brief");
      const { data } = await callAi(
        buildAiSafeInput({
          task: "job_brief",
          system: prompt.system,
          user: fillPrompt(prompt.content, { job: fenceText(job) }),
        }),
        jobBriefOutputSchema,
      );
      const brief = assembleBrief(data, `${job}\n${posting.experienceYears ?? 0} năm`);
      if (!brief) throw new ActionError("Bản nháp chưa dùng được. Bạn thử lại hoặc tự viết ghi chú nhé.");
      return { brief };
    } catch (e) {
      await refundRateLimit(key, "day");
      if (e instanceof AllProvidersFailed) throw new ActionError("AI đang bận. Bạn thử lại sau ít phút.");
      throw e;
    }
  });
}
