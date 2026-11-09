import "server-only";
import { mcpRedis, redisCall } from "@/server/mcp/redis";

/**
 * Bộ đếm lượt thử cho đăng nhập / xác thực (chống dò mật khẩu, mã 2FA).
 * Redis khi có (nguyên tử, dùng chung giữa web và nhiều tiến trình); không có Redis (dev/test) → bộ nhớ.
 *
 * KHÔNG dùng `redisConnection()` của hàng đợi: kết nối đó có `maxRetriesPerRequest: null` (cho BullMQ) nên
 * khi Redis chết mọi lệnh chờ vô hạn → đăng nhập quản trị / mọi bước 2FA bị treo. `mcpRedis()` trả null khi
 * Redis đang mất kết nối và `redisCall()` giới hạn mỗi lệnh 500ms; lỗi/timeout → dùng bộ nhớ của tiến trình
 * (vẫn chặn dò mã trong tiến trình đó, không chặn đăng nhập).
 */
const g = globalThis as unknown as { __aicvAuthMem?: Map<string, { n: number; exp: number }> };
const mem = (g.__aicvAuthMem ??= new Map());

function memGet(key: string) {
  const v = mem.get(key);
  if (!v) return null;
  if (v.exp <= Date.now()) {
    mem.delete(key);
    return null;
  }
  return v;
}

function memSet(key: string, n: number, ttlSec: number, keepExpiry = false) {
  if (mem.size > 10_000) mem.clear();
  const cur = memGet(key);
  mem.set(key, { n, exp: keepExpiry && cur ? cur.exp : Date.now() + ttlSec * 1000 });
}

function memAdd(key: string, windowSec: number): number {
  const n = (memGet(key)?.n ?? 0) + 1;
  memSet(key, n, windowSec, true);
  return n;
}

function memClaim(key: string, ttlSec: number): boolean {
  if (memGet(key)) return false;
  memSet(key, 1, ttlSec);
  return true;
}

/** Số lượt đã ghi trong cửa sổ hiện tại. */
export async function countAttempts(key: string): Promise<number> {
  const redis = mcpRedis();
  if (redis) {
    try {
      return Number((await redisCall(redis.get(key))) ?? 0);
    } catch {
      /* Redis lỗi → bộ nhớ */
    }
  }
  return memGet(key)?.n ?? 0;
}

/** Ghi thêm 1 lượt; cửa sổ tính từ lượt đầu tiên. Trả số lượt sau khi ghi. */
export async function addAttempt(key: string, windowSec: number): Promise<number> {
  const redis = mcpRedis();
  if (redis) {
    try {
      const n = await redisCall(redis.incr(key));
      if (n === 1) await redisCall(redis.expire(key, windowSec));
      return n;
    } catch {
      /* Redis lỗi → bộ nhớ */
    }
  }
  return memAdd(key, windowSec);
}

export async function clearAttempts(key: string): Promise<void> {
  mem.delete(key);
  const redis = mcpRedis();
  if (redis) await redisCall(redis.del(key)).catch(() => undefined);
}

/** Đánh dấu "đã dùng" một lần (nguyên tử). Trả false nếu khoá đã được đánh dấu trước đó. */
export async function claimOnce(key: string, ttlSec: number): Promise<boolean> {
  const redis = mcpRedis();
  if (redis) {
    try {
      return (await redisCall(redis.set(key, "1", "EX", ttlSec, "NX"))) === "OK";
    } catch {
      /* Redis lỗi → bộ nhớ (chống dùng lại trong cùng tiến trình) */
    }
  }
  return memClaim(key, ttlSec);
}
