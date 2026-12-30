import "server-only";
import { Queue, type JobsOptions } from "bullmq";
import IORedis from "ioredis";
import { errorSummary } from "@/lib/utils";

/**
 * Hàng đợi BullMQ. Tên job và payload khai báo trong JobMap.
 * - Có REDIS_URL: đẩy vào Redis, `pnpm worker` xử lý.
 * - Không có REDIS_URL hoặc QUEUE_INLINE=true: chạy ngay trong tiến trình web (dev/test).
 * Payload chỉ chứa id - không đưa PII vào Redis.
 */
export type JobMap = {
  "cv.analyze": { cvId: string };
  "cv.build": { cvId: string };
  "message.send": { logId: string; vars?: Record<string, string> }; // vars: chỉ dữ liệu không phải PII (link, tên CV...)
  "campaign.dispatch": { campaignId: string };
  "privacy.erase": { userId: string; requestId?: string };
  "maintenance.daily": Record<string, never>;
  "collaborator.job-alerts": Record<string, never>;
  "knowledge.extract": { sourceId: string };
};
export type JobName = keyof JobMap;

export const QUEUE_NAME = "ai-cv";

const g = globalThis as unknown as { __aicvQueue?: Queue; __aicvRedis?: IORedis };

export function redisConnection(): IORedis | null {
  if (!process.env.REDIS_URL || process.env.QUEUE_INLINE === "true") return null;
  if (!g.__aicvRedis) g.__aicvRedis = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
  return g.__aicvRedis;
}

function queue(): Queue | null {
  const connection = redisConnection();
  if (!connection) return null;
  if (!g.__aicvQueue) g.__aicvQueue = new Queue(QUEUE_NAME, { connection });
  return g.__aicvQueue;
}

export async function enqueue<N extends JobName>(name: N, data: JobMap[N], opts: JobsOptions = {}) {
  const q = queue();
  if (q) {
    await q.add(name, data, {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
      ...opts,
    });
    return;
  }
  // Chế độ inline (dev/test): không retry, mất lịch hẹn khi khởi động lại tiến trình
  const delay = typeof opts.delay === "number" && opts.delay > 0 ? opts.delay : 0;
  scheduleInline(Date.now() + delay, () => {
    void (async () => {
      try {
        const { runJob } = await import("@/server/jobs");
        await runJob(name, data);
      } catch (e) {
        console.error(`[queue:inline] ${name} lỗi: ${errorSummary(e)}`);
      }
    })();
  });
}

/** setTimeout tối đa ~24,8 ngày (2^31-1 ms); vượt quá thì Node chạy NGAY - chia nhỏ để hẹn giờ xa vẫn đúng. */
const MAX_TIMEOUT = 2_147_483_647;
function scheduleInline(at: number, fn: () => void) {
  const wait = at - Date.now();
  if (wait > MAX_TIMEOUT) setTimeout(() => scheduleInline(at, fn), MAX_TIMEOUT);
  else setTimeout(fn, Math.max(0, wait));
}

export async function queueStats() {
  const q = queue();
  if (!q) return { mode: "inline" as const };
  const counts = await q.getJobCounts("waiting", "active", "delayed", "failed", "completed");
  return { mode: "redis" as const, ...counts };
}
