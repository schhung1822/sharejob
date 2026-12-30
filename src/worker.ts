/**
 * Worker BullMQ: `pnpm worker`
 * Chạy với điều kiện react-server để dùng chung module server (xem package.json).
 */
import { Queue, Worker } from "bullmq";
import { QUEUE_NAME, redisConnection } from "@/server/queue";
import { runJob } from "@/server/jobs";
import type { JobName } from "@/server/queue";
import { errorSummary as brief } from "@/lib/utils";

const connection = redisConnection();
if (!connection) {
  console.error("Worker cần REDIS_URL (và QUEUE_INLINE khác true).");
  process.exit(1);
}

const concurrency = Math.min(32, Math.max(1, Math.floor(Number(process.env.WORKER_CONCURRENCY) || 4)));

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    await runJob(job.name as JobName, job.data);
  },
  { connection, concurrency },
);

// Log lỗi bằng errorSummary: message lỗi Prisma/nhà cung cấp có thể kèm tham số truy vấn (PII)
worker.on("completed", (job) => console.log(`[worker] xong ${job.name} #${job.id}`));
worker.on("failed", (job, err) =>
  console.error(`[worker] lỗi ${job?.name} #${job?.id} (lần ${job?.attemptsMade ?? "?"}): ${brief(err)}`),
);
// Bắt buộc có listener "error": EventEmitter không có listener sẽ ném lỗi và làm sập tiến trình (vd mất Redis)
worker.on("error", (err) => console.error(`[worker] lỗi kết nối/worker: ${brief(err)}`));

// Bảo trì hằng ngày lúc 02:15 giờ VN (không retry: tránh gửi cảnh báo trùng)
const scheduler = new Queue(QUEUE_NAME, { connection });
scheduler
  .upsertJobScheduler(
    "maintenance-daily",
    { pattern: "15 2 * * *", tz: "Asia/Ho_Chi_Minh" },
    { name: "maintenance.daily", data: {}, opts: { attempts: 1, removeOnComplete: 30, removeOnFail: 90 } },
  )
  .catch((e: unknown) => console.error(`[worker] không đặt được lịch bảo trì: ${brief(e)}`));
// Email báo việc mới cho cộng tác viên đã tự bật: 09:00 giờ VN (ban ngày, không gửi lúc bảo trì đêm); không retry để không gửi đôi
scheduler
  .upsertJobScheduler(
    "collaborator-job-alerts",
    { pattern: "0 9 * * *", tz: "Asia/Ho_Chi_Minh" },
    { name: "collaborator.job-alerts", data: {}, opts: { attempts: 1, removeOnComplete: 30, removeOnFail: 90 } },
  )
  .catch((e: unknown) => console.error(`[worker] không đặt được lịch báo việc: ${brief(e)}`));

console.log(`[worker] đang chạy hàng đợi "${QUEUE_NAME}" (concurrency ${concurrency})`);

let stopping = false;
const shutdown = async (signal: string) => {
  if (stopping) return;
  stopping = true;
  console.log(`[worker] nhận ${signal}, chờ job đang chạy xong...`);
  // Hết thời gian chờ thì thoát: job dở sẽ bị BullMQ coi là "stalled" và chạy lại ở worker khác
  const force = setTimeout(() => {
    console.error("[worker] quá thời gian chờ, thoát.");
    process.exit(1);
  }, 25_000);
  force.unref();
  try {
    await worker.close();
    await scheduler.close();
    await connection.quit();
  } catch (e) {
    console.error(`[worker] lỗi khi dừng: ${brief(e)}`);
  }
  process.exit(0);
};
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
