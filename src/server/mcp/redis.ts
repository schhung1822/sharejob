import "server-only";
import type IORedis from "ioredis";
import { redisConnection } from "@/server/queue";

/**
 * Redis cho endpoint /mcp (cache key, hạn mức, đếm IP) và phiên bản cache tri thức.
 *
 * Kết nối chung (`redisConnection`) dùng `maxRetriesPerRequest: null` cho BullMQ: khi Redis mất kết nối,
 * lệnh bị xếp hàng VÔ THỜI HẠN. Nếu dùng thẳng, mọi request /mcp sẽ treo cho tới khi Redis sống lại.
 * Vì vậy: đang mất kết nối → coi như không có Redis (người gọi tự dùng bộ nhớ tiến trình), và mọi lệnh
 * đều có thời hạn.
 */

const TIMEOUT_MS = 500;
/** Trạng thái ioredis còn gửi lệnh được ngay (hoặc đang kết nối lần đầu). */
const USABLE = new Set(["ready", "connect", "connecting", "wait"]);

export function mcpRedis(): IORedis | null {
  const r = redisConnection();
  return r && USABLE.has(r.status) ? r : null;
}

/** Chờ lệnh Redis tối đa `ms`; quá hạn → ném lỗi `redis_timeout` (người gọi tự xử lý). */
export function redisCall<T>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("redis_timeout")), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}
