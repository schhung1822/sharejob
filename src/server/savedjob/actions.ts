"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { assertUser } from "@/server/auth/session";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { saveJob, unsaveJob } from "./repo";

/** Lưu hoặc bỏ lưu một tin. Chỉ tác động tới dòng của chính người gọi. */

const inputSchema = z.object({ postingId: z.string().min(1).max(40), saved: z.boolean() });
/** Chống bấm tự động liên tục: đủ rộng cho người dùng thật, kể cả lưu bớt hàng loạt. */
const DAILY_LIMIT = 500;

export async function setSavedJobAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { postingId, saved } = inputSchema.parse(input);
    const quota = await hitRateLimit(`saved-job:${viewer.id}`, "day", DAILY_LIMIT);
    if (!quota.ok) throw new ActionError("Bạn thao tác quá nhiều trong hôm nay. Bạn quay lại vào ngày mai nhé.");
    if (saved) await saveJob(viewer.id, postingId, (await getSetting("jobs")).savedJobsMax);
    else await unsaveJob(viewer.id, postingId);
    revalidatePath("/app/viec-da-luu");
    return { saved };
  });
}
