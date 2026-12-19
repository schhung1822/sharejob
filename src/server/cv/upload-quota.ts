import "server-only";
import { ActionError } from "@/lib/action";
import { hitRateLimit } from "@/server/rate-limit";

/** Số lần một tài khoản được gửi tệp CV cho máy chủ đọc mỗi ngày (chấm hoặc nộp) - chống lạm dụng CPU, không cần cấu hình. */
export const FILE_READS_PER_DAY = 30;

export async function assertFileReadQuota(userId: string): Promise<void> {
  const quota = await hitRateLimit(`cv:file:${userId}`, "day", FILE_READS_PER_DAY, { refundOnReject: true });
  if (!quota.ok) throw new ActionError("Bạn đã tải tệp quá nhiều lần hôm nay. Bạn thử lại vào ngày mai nhé.");
}
