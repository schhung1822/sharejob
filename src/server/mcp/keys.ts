import "server-only";
import type { McpKeyStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { decrypt, encrypt, hmac, randomToken } from "@/lib/crypto";
import { getSetting } from "@/server/settings";
import { mcpRedis, redisCall } from "./redis";

/**
 * Lõi khoá MCP - dùng chung cho trang ứng viên, Admin và endpoint /mcp.
 * - Key dạng `mcp_<32 ký tự base64url>`; DB lưu HMAC (tra cứu) + bản mã hoá (chủ tài khoản xem lại).
 * - Không bao giờ log key hay URL chứa key.
 * - Kết quả xác thực được cache 60 giây (Redis nếu có, không thì bộ nhớ tiến trình);
 *   mọi thao tác đổi trạng thái key/user phải gọi invalidateKeyCache().
 */

export const KEY_PREFIX = "mcp_";
const KEY_RE = /^mcp_[A-Za-z0-9_-]{32}$/;
const CACHE_TTL_SEC = 60;

export function isWellFormedKey(key: string): boolean {
  return KEY_RE.test(key);
}

export function hashKey(key: string): string {
  return hmac(`mcp-key:${key}`);
}

export function generateKey(): { key: string; prefix: string; keyHash: string; keyEnc: string } {
  const key = `${KEY_PREFIX}${randomToken(24)}`; // 24 byte → 32 ký tự base64url
  return { key, prefix: key.slice(0, 12), keyHash: hashKey(key), keyEnc: encrypt(key) };
}

export function revealKey(keyEnc: string): string {
  return decrypt(keyEnc);
}

/** Lý do từ chối - mã ổn định để log + thông điệp tiếng Việt trả cho ứng dụng AI. */
export const DENY_REASONS = {
  missing_key: "Thiếu khoá MCP. Thêm ?key=<khoá của bạn> vào URL kết nối.",
  invalid_key: "Khoá MCP không đúng hoặc đã bị xoá.",
  revoked: "Khoá MCP đã bị thu hồi. Tạo khoá mới tại trang Kết nối AI.",
  suspended: "Khoá MCP đang bị tạm khoá. Liên hệ hỗ trợ để biết thêm.",
  expired: "Khoá MCP đã hết hạn. Tạo lại khoá tại trang Kết nối AI.",
  user_inactive: "Tài khoản không còn hoạt động.",
  email_unverified: "Bạn cần xác minh email tại trang Kết nối AI trước khi dùng MCP.",
  phone_unverified: "Bạn cần xác minh số điện thoại tại trang Kết nối AI trước khi dùng MCP.",
  disabled: "Tính năng kết nối AI (MCP) đang tạm tắt.",
} as const;
export type DenyReason = keyof typeof DENY_REASONS;

export type ResolvedKey = {
  keyId: string;
  userId: string;
  status: McpKeyStatus;
  expiresAt: number | null;
  dailyLimit: number | null;
  perMinuteLimit: number | null;
  userActive: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
};

/* ---------------- cache ---------------- */

/**
 * Sau khi vô hiệu, khoá cache giữ "bia mộ" vài giây: request đã đọc DB TRƯỚC khi đổi trạng thái
 * (vd ngay trước khi thu hồi) không thể ghi đè lại giá trị cũ vào cache trong 60 giây (ghi chỉ khi chưa có khoá).
 */
const TOMBSTONE = "__stale__";
const TOMBSTONE_TTL_SEC = 5;

type MemEntry = { at: number; value: ResolvedKey | null; tomb?: boolean };
const g = globalThis as unknown as { __mcpKeyCache?: Map<string, MemEntry> };
const memCache = (g.__mcpKeyCache ??= new Map());

const cacheKey = (keyHash: string) => `mcp:key:${keyHash}`;

function memLive(hit: MemEntry | undefined, now = Date.now()): MemEntry | undefined {
  if (!hit) return undefined;
  const ttl = (hit.tomb ? TOMBSTONE_TTL_SEC : CACHE_TTL_SEC) * 1000;
  return now - hit.at > ttl ? undefined : hit;
}

async function cacheGet(keyHash: string): Promise<ResolvedKey | null | undefined> {
  const redis = mcpRedis();
  if (redis) {
    try {
      const raw = await redisCall(redis.get(cacheKey(keyHash)));
      if (raw === null || raw === TOMBSTONE) return undefined;
      return raw === "null" ? null : (JSON.parse(raw) as ResolvedKey);
    } catch {
      return undefined;
    }
  }
  const hit = memLive(memCache.get(keyHash));
  return !hit || hit.tomb ? undefined : hit.value;
}

async function cacheSet(keyHash: string, value: ResolvedKey | null) {
  const redis = mcpRedis();
  if (redis) {
    try {
      // NX: không ghi đè "bia mộ" của một lần vô hiệu vừa xảy ra.
      await redisCall(
        redis.set(cacheKey(keyHash), value ? JSON.stringify(value) : "null", "EX", CACHE_TTL_SEC, "NX"),
      );
    } catch {
      /* bỏ qua - cache chỉ để tăng tốc */
    }
    return;
  }
  if (memLive(memCache.get(keyHash))?.tomb) return;
  if (memCache.size > 5000) memCache.clear();
  memCache.set(keyHash, { at: Date.now(), value });
}

/**
 * Vô hiệu cache của 1 key (theo id) hoặc mọi key của 1 user. Gọi sau khi đổi trạng thái key / user / xác minh.
 * Redis đang mất kết nối → chỉ vô hiệu được bộ nhớ tiến trình; tiến trình khác thấy thay đổi sau tối đa 60 giây.
 */
export async function invalidateKeyCache(where: { keyId?: string; userId?: string }) {
  const keys = await db.mcpKey.findMany({
    where: where.keyId ? { id: where.keyId } : { userId: where.userId },
    select: { keyHash: true },
  });
  const redis = mcpRedis();
  const now = Date.now();
  for (const k of keys) {
    memCache.set(k.keyHash, { at: now, value: null, tomb: true });
    if (redis)
      await redisCall(redis.set(cacheKey(k.keyHash), TOMBSTONE, "EX", TOMBSTONE_TTL_SEC)).catch(() => undefined);
  }
}

/* ---------------- xác thực ---------------- */

async function loadKey(keyHash: string): Promise<ResolvedKey | null> {
  const row = await db.mcpKey.findUnique({
    where: { keyHash },
    select: {
      id: true,
      userId: true,
      status: true,
      expiresAt: true,
      dailyLimit: true,
      perMinuteLimit: true,
      user: { select: { status: true, emailVerifiedAt: true, phoneVerifiedAt: true } },
    },
  });
  if (!row) return null;
  return {
    keyId: row.id,
    userId: row.userId,
    status: row.status,
    expiresAt: row.expiresAt ? row.expiresAt.getTime() : null,
    dailyLimit: row.dailyLimit,
    perMinuteLimit: row.perMinuteLimit,
    userActive: row.user.status === "ACTIVE",
    emailVerified: Boolean(row.user.emailVerifiedAt),
    phoneVerified: Boolean(row.user.phoneVerifiedAt),
  };
}

/**
 * Xác thực key cho endpoint /mcp. Không ném lỗi.
 * Trả `{ ok: false, reason, key? }` - `key` có khi key tồn tại (để ghi nhật ký theo key).
 */
export async function resolveKey(
  rawKey: string | null | undefined,
): Promise<{ ok: true; key: ResolvedKey } | { ok: false; reason: DenyReason; key?: ResolvedKey }> {
  const cfg = await getSetting("mcp");
  if (!cfg.enabled) return { ok: false, reason: "disabled" };
  const key = (rawKey ?? "").trim();
  if (!key) return { ok: false, reason: "missing_key" };
  if (!isWellFormedKey(key)) return { ok: false, reason: "invalid_key" };
  const keyHash = hashKey(key);
  let resolved = await cacheGet(keyHash);
  if (resolved === undefined) {
    resolved = await loadKey(keyHash);
    await cacheSet(keyHash, resolved);
  }
  if (!resolved) return { ok: false, reason: "invalid_key" };
  if (resolved.status === "REVOKED") return { ok: false, reason: "revoked", key: resolved };
  if (resolved.status === "SUSPENDED") return { ok: false, reason: "suspended", key: resolved };
  if (resolved.expiresAt && resolved.expiresAt < Date.now()) return { ok: false, reason: "expired", key: resolved };
  if (!resolved.userActive) return { ok: false, reason: "user_inactive", key: resolved };
  if (cfg.requireEmailVerified && !resolved.emailVerified)
    return { ok: false, reason: "email_unverified", key: resolved };
  if (cfg.requirePhoneVerified && !resolved.phoneVerified)
    return { ok: false, reason: "phone_unverified", key: resolved };
  return { ok: true, key: resolved };
}

/** Trạng thái đủ điều kiện tạo key của 1 user (dùng cho trang ứng viên + admin). */
export async function keyEligibility(userId: string) {
  const [cfg, user] = await Promise.all([
    getSetting("mcp"),
    db.user.findUnique({
      where: { id: userId },
      select: { status: true, emailVerifiedAt: true, phoneVerifiedAt: true },
    }),
  ]);
  const emailOk = !cfg.requireEmailVerified || Boolean(user?.emailVerifiedAt);
  const phoneOk = !cfg.requirePhoneVerified || Boolean(user?.phoneVerifiedAt);
  return {
    enabled: cfg.enabled,
    emailVerified: Boolean(user?.emailVerifiedAt),
    phoneVerified: Boolean(user?.phoneVerifiedAt),
    requireEmail: cfg.requireEmailVerified,
    requirePhone: cfg.requirePhoneVerified,
    eligible: cfg.enabled && user?.status === "ACTIVE" && emailOk && phoneOk,
  };
}

export const KEY_STATUS_LABELS: Record<McpKeyStatus, string> = {
  ACTIVE: "Đang hoạt động",
  SUSPENDED: "Tạm khoá",
  REVOKED: "Đã thu hồi",
};
