import "server-only";
import { redisConnection } from "@/server/queue";

/**
 * Bộ đếm lượt thử cho đăng nhập / xác thực (chống dò mật khẩu, mã 2FA).
 * Redis khi có (nguyên tử, dùng chung giữa web và nhiều tiến trình); không có Redis (dev/test) → bộ nhớ.
 * Lỗi Redis không chặn đăng nhập: bộ đếm trả 0 (các lớp khác như khoá tài khoản vẫn hoạt động).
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

/** Số lượt đã ghi trong cửa sổ hiện tại. */
export async function countAttempts(key: string): Promise<number> {
  const redis = redisConnection();
  if (redis) {
    try {
      return Number((await redis.get(key)) ?? 0);
    } catch {
      return 0;
    }
  }
  return memGet(key)?.n ?? 0;
}

/** Ghi thêm 1 lượt; cửa sổ tính từ lượt đầu tiên. Trả số lượt sau khi ghi. */
export async function addAttempt(key: string, windowSec: number): Promise<number> {
  const redis = redisConnection();
  if (redis) {
    try {
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, windowSec);
      return n;
    } catch {
      return 0;
    }
  }
  const n = (memGet(key)?.n ?? 0) + 1;
  memSet(key, n, windowSec, true);
  return n;
}

export async function clearAttempts(key: string): Promise<void> {
  const redis = redisConnection();
  if (redis) {
    await redis.del(key).catch(() => undefined);
    return;
  }
  mem.delete(key);
}

/** Đánh dấu "đã dùng" một lần (nguyên tử). Trả false nếu khoá đã được đánh dấu trước đó. */
export async function claimOnce(key: string, ttlSec: number): Promise<boolean> {
  const redis = redisConnection();
  if (redis) {
    try {
      return (await redis.set(key, "1", "EX", ttlSec, "NX")) === "OK";
    } catch {
      return true;
    }
  }
  if (memGet(key)) return false;
  memSet(key, 1, ttlSec);
  return true;
}
