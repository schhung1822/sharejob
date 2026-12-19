"use server";

import { ActionError, runAction } from "@/lib/action";
import { containsIdNumber } from "@/lib/sensitive-id";
import { assertUser } from "@/server/auth/session";
import { cvFileDocsReady } from "@/server/jobapply/docs";
import { loadJobSuggestions } from "@/server/jobapply/suggest";
import { getSetting } from "@/server/settings";
import { parseWordList, reviewCvText } from "./review";
import { readCvForReview } from "./upload";
import { assertFileReadQuota } from "./upload-quota";

/**
 * Chấm một tệp CV ứng viên tải lên (FormData `file`): đọc chữ, chấm bằng quy tắc, gợi ý việc đang tuyển.
 * Không lưu tệp hay nội dung, không ghi log nội dung, không gọi AI.
 */
export async function reviewCvFileAction(formData: FormData) {
  return runAction(async () => {
    const viewer = await assertUser();
    const cfg = await getSetting("cvReview");
    if (!cfg.enabled || !cfg.fileUploadEnabled || !(await cvFileDocsReady()))
      throw new ActionError("Chức năng chấm tệp CV chưa mở.");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new ActionError("Bạn chọn tệp CV trước nhé.");
    await assertFileReadQuota(viewer.id);
    const { text, pages } = await readCvForReview(file);
    const rules = { resultWords: parseWordList(cfg.resultWords), weakStarters: parseWordList(cfg.weakStarters) };
    return {
      review: reviewCvText(text, rules, pages),
      hasIdNumber: containsIdNumber(text),
      jobs: await loadJobSuggestions(viewer.id, text),
    };
  });
}
