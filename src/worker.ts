/**
 * Worker BullMQ: `pnpm worker`
 * Chạy với điều kiện react-server để dùng chung module server (xem package.json).
 */
import { Queue, Worker } from "bullmq";
import { QUEUE_NAME, redisConnection } from "@/server/queue";
import { runJob } from "@/server/jobs";
import type { JobName } from "@/server/queue";

const connection = redisConnection();
if (!connection) {
  console.error("Worker cần REDIS_URL (và QUEUE_INLINE khác true).");
  process.exit(1);
}

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    await runJob(job.name as JobName, job.data);
  },
  { connection, concurrency: Number(process.env.WORKER_CONCURRENCY ?? 4) },
);

worker.on("completed", (job) => console.log(`[worker] xong ${job.name} #${job.id}`));
worker.on("failed", (job, err) => console.error(`[worker] lỗi ${job?.name} #${job?.id}: ${err.message}`));

// Bảo trì hằng ngày lúc 02:15 giờ VN
void new Queue(QUEUE_NAME, { connection }).upsertJobScheduler(
  "maintenance-daily",
  { pattern: "15 2 * * *", tz: "Asia/Ho_Chi_Minh" },
  { name: "maintenance.daily", data: {} },
);

console.log(`[worker] đang chạy hàng đợi "${QUEUE_NAME}"`);

const shutdown = async () => {
  await worker.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
