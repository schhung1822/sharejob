import "server-only";
import { toDateInputValue } from "@/lib/format";
import { mcpRedis, redisCall } from "@/server/mcp/redis";

/**
 * Bộ giới hạn tần suất chung theo cửa sổ phút / ngày (giờ Việt Nam).
 * - Dùng cho MCP (`keyId` = id khoá MCP; phút: mọi request, ngày: `tools/call`) và các hạn mức khác
 *   (`keyId` có tiền tố riêng, vd "cv:create:<userId>").
 * - Ngày tính theo giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7, không đổi giờ).
 * - Redis: INCRBY + EXPIRE (khoá `mcp:rl:m:{keyId}:{phút}`, `mcp:rl:d:{keyId}:{yyyymmdd}` - giữ tiền tố cũ
 *   để không mất bộ đếm đang chạy khi deploy).
 * - Không có Redis / Redis đang mất kết nối / lỗi → Map trong bộ nhớ tiến trình (dọn định kỳ), chỉ log mã lỗi.
 *   Không "cho qua" khi Redis lỗi: hạn mức vẫn có hiệu lực trong từng tiến trình.
 */

const VN_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;

export type RateWindow = "minute" | "day";
export type RateResult = { ok: boolean; count: number; limit: number; retryAfterSec: number };

/** yyyymmdd theo giờ Việt Nam. */
export function vnDateKey(now: Date = new Date()): string {
  return toDateInputValue(now).replace(/-/g, "");
}

/** Số giây tới 0 giờ (giờ Việt Nam) kế tiếp. */
export function secondsUntilVnMidnight(now: Date = new Date()): number {
  const vn = now.getTime() + VN_OFFSET_MS;
  return Math.max(1, Math.ceil((DAY_MS - (vn % DAY_MS)) / 1000));
}

function windowInfo(window: RateWindow, now: Date) {
  if (window === "minute") {
    const minute = Math.floor(now.getTime() / 60_000);
    return {
      bucket: String(minute),
      ttlSec: 120,
      retryAfterSec: Math.max(1, 60 - Math.floor((now.getTime() % 60_000) / 1000)),
      expiresAt: (minute + 1) * 60_000,
    };
  }
  const retry = secondsUntilVnMidnight(now);
  return { bucket: vnDateKey(now), ttlSec: 2 * 86_400, retryAfterSec: retry, expiresAt: now.getTime() + retry * 1000 };
}

export function rateKey(window: RateWindow, keyId: string, now: Date = new Date()): string {
  return `mcp:rl:${window === "minute" ? "m" : "d"}:${keyId}:${windowInfo(window, now).bucket}`;
}

/* ---------------- bộ nhớ tiến trình ---------------- */

type MemEntry = { count: number; expiresAt: number };
const g = globalThis as unknown as { __mcpRateMem?: { map: Map<string, MemEntry>; sweptAt: number } };
const mem = (g.__mcpRateMem ??= { map: new Map(), sweptAt: 0 });

function sweep(nowMs: number) {
  if (nowMs - mem.sweptAt < 60_000 && mem.map.size < 20_000) return;
  mem.sweptAt = nowMs;
  for (const [k, v] of mem.map) if (v.expiresAt <= nowMs) mem.map.delete(k);
}

function memoryIncr(key: string, amount: number, expiresAt: number, nowMs: number): number {
  sweep(nowMs);
  const cur = mem.map.get(key);
  if (!cur || cur.expiresAt <= nowMs) {
    mem.map.set(key, { count: amount, expiresAt });
    return amount;
  }
  cur.count += amount;
  return cur.count;
}

/** Chỉ dùng trong test. */
export function resetMemoryRateLimits() {
  mem.map.clear();
  mem.sweptAt = 0;
}

/* ---------------- API ---------------- */

/**
 * Ghi nhận `amount` lượt trong cửa sổ và kiểm tra hạn mức.
 * - Mặc định lượt bị từ chối vẫn được đếm (hạn mức phút: client spam tiếp vẫn bị chặn tới hết cửa sổ).
 * - `refundOnReject`: lượt bị từ chối được hoàn lại (hạn mức ngày: chỉ lượt thật sự chạy mới tốn quota,
 *   khớp với số "đã dùng hôm nay" trên trang ứng viên/Admin).
 */
export async function hitRateLimit(
  keyId: string,
  window: RateWindow,
  limit: number,
  opts: { amount?: number; now?: Date; refundOnReject?: boolean } = {},
): Promise<RateResult> {
  const now = opts.now ?? new Date();
  const amount = Math.max(1, opts.amount ?? 1);
  const info = windowInfo(window, now);
  const key = rateKey(window, keyId, now);
  let count: number | null = null;
  const redis = mcpRedis();
  if (redis) {
    try {
      const res = await redisCall(redis.multi().incrby(key, amount).expire(key, info.ttlSec).exec());
      const v = res?.[0]?.[1];
      const n = typeof v === "number" ? v : Number(v);
      if (Number.isFinite(n)) count = n;
    } catch {
      console.error("[mcp]", "rate_limit_redis_error");
    }
  }
  const inRedis = count !== null;
  if (count === null) count = memoryIncr(key, amount, info.expiresAt, now.getTime());
  const ok = count <= limit;
  if (!ok && opts.refundOnReject) {
    // Hoàn lại đúng nơi đã cộng.
    if (inRedis && redis)
      await redisCall(redis.decrby(key, amount)).catch(() => console.error("[mcp]", "rate_limit_redis_error"));
    else memoryIncr(key, -amount, info.expiresAt, now.getTime());
    count -= amount;
  }
  return { ok, count, limit, retryAfterSec: ok ? 0 : info.retryAfterSec };
}

/**
 * Trả lại lượt đã ghi nhận bằng `hitRateLimit` khi việc đó cuối cùng không xảy ra (vd tạo PDF lỗi nên hồ sơ chưa nộp),
 * để người dùng không mất lượt vì lỗi hệ thống. Làm tốt nhất có thể: lỗi Redis chỉ được log.
 */
export async function refundRateLimit(
  keyId: string,
  window: RateWindow,
  amount = 1,
  now: Date = new Date(),
): Promise<void> {
  const n = Math.max(1, amount);
  const key = rateKey(window, keyId, now);
  const redis = mcpRedis();
  if (redis) {
    try {
      await redisCall(redis.decrby(key, n));
      return;
    } catch {
      console.error("[mcp]", "rate_limit_redis_error");
    }
  }
  const cur = mem.map.get(key);
  if (cur && cur.expiresAt > now.getTime()) cur.count = Math.max(0, cur.count - n);
}

/** Số lượt đã dùng trong cửa sổ hiện tại (không tăng) - vd hiển thị "lượt gọi công cụ hôm nay". */
export async function peekRateCount(keyId: string, window: RateWindow, now: Date = new Date()): Promise<number> {
  const key = rateKey(window, keyId, now);
  const redis = mcpRedis();
  if (redis) {
    try {
      return Number((await redisCall(redis.get(key))) ?? 0) || 0;
    } catch {
      /* rơi xuống bộ nhớ */
    }
  }
  const cur = mem.map.get(key);
  return cur && cur.expiresAt > now.getTime() ? cur.count : 0;
}
