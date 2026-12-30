import "server-only";
import { ActionError } from "@/lib/action";
import { hitRateLimit } from "@/server/rate-limit";

/** Số lần một tài khoản được gửi tệp CV cho máy chủ đọc mỗi ngày (chấm hoặc nộp) - chống lạm dụng CPU, không cần cấu hình. */
export const FILE_READS_PER_DAY = 30;

/** Số ẢNH chụp CV một tài khoản được gửi cho máy chủ nhận dạng chữ mỗi ngày (OCR tốn CPU hơn đọc PDF / Word nhiều). */
export const IMAGE_READS_PER_DAY = 15;

export async function assertImageReadQuota(userId: string, images: number): Promise<void> {
  const quota = await hitRateLimit(`cv:ocr:${userId}`, "day", IMAGE_READS_PER_DAY, {
    amount: images,
    refundOnReject: true,
  });
  if (!quota.ok)
    throw new ActionError(
      "Bạn đã gửi quá nhiều ảnh để đọc hôm nay. Bạn tải tệp PDF hoặc Word, hoặc thử lại vào ngày mai nhé.",
    );
}

export async function assertFileReadQuota(userId: string): Promise<void> {
  const quota = await hitRateLimit(`cv:file:${userId}`, "day", FILE_READS_PER_DAY, { refundOnReject: true });
  if (!quota.ok) throw new ActionError("Bạn đã tải tệp quá nhiều lần hôm nay. Bạn thử lại vào ngày mai nhé.");
}
