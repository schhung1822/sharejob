import "server-only";
import { db } from "@/lib/db";
import { hmac } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { invalidateKeyCache } from "./keys";
import { vnDateKey } from "./rate-limit";
import { mcpRedis, redisCall } from "./redis";

/**
 * Nhật ký gọi MCP (chỉ metadata - KHÔNG lưu tham số, nội dung, key hay URL) + phát hiện chia sẻ key
 * (quá nhiều IP khác nhau trong ngày).
 */

export type UsageStatus = "ok" | "error" | "denied" | "rate_limited";

export type UsageInput = {
  keyId: string;
  userId: string;
  method: string;
  tool?: string | null;
  /** Tên ứng dụng AI. */
  client?: string | null;
  /** true khi `client` lấy từ clientInfo của initialize (mới cập nhật McpKey.lastClient). */
  clientFromInit?: boolean;
  ip?: string | null;
  status: UsageStatus;
  errorCode?: string | null;
  latencyMs: number;
};

export function ipHashOf(ip: string | null | undefined): string | null {
  return ip ? hmac(`ip:${ip}`) : null;
}

const AUTO_SUSPEND_REASON = "Dùng từ quá nhiều địa chỉ IP trong 24 giờ";
/** Không có Redis: chỉ đếm IP trong DB mỗi N request của 1 key. */
const DB_CHECK_EVERY = 20;
/** Sau khi admin mở lại key: không tự khoá lại trong khoảng này. */
const ADMIN_GRACE_MS = 86_400_000;

const g = globalThis as unknown as { __mcpAbuseCounter?: Map<string, number> };
const abuseCounter = (g.__mcpAbuseCounter ??= new Map());

/** Ghi 1 dòng McpUsageLog + cập nhật McpKey. Không ném lỗi (chạy nền sau khi trả response). */
export async function recordUsage(input: UsageInput): Promise<void> {
  try {
    const ipHash = ipHashOf(input.ip);
    const used = input.status === "ok" || input.status === "error";
    const callOk = input.method === "tools/call" && input.status === "ok";
    await Promise.all([
      db.mcpUsageLog.create({
        data: {
          keyId: input.keyId,
          userId: input.userId,
          method: input.method.slice(0, 60),
          tool: input.tool?.slice(0, 60) ?? null,
          client: input.client?.slice(0, 80) ?? null,
          ipHash,
          status: input.status,
          errorCode: input.errorCode?.slice(0, 60) ?? null,
          latencyMs: Math.max(0, Math.round(input.latencyMs)),
        },
      }),
      used
        ? db.mcpKey.update({
            where: { id: input.keyId },
            data: {
              lastUsedAt: new Date(),
              ...(input.clientFromInit && input.client ? { lastClient: input.client.slice(0, 80) } : {}),
              ...(callOk ? { totalCalls: { increment: 1 } } : {}),
            },
            select: { id: true },
          })
        : null,
    ]);
    if (used && ipHash) await checkAbuse(input.keyId, ipHash);
  } catch {
    console.error("[mcp]", "usage_log_failed");
  }
}

/** Số IP khác nhau đã dùng key trong ngày (Redis) / 24 giờ (DB). null = bỏ qua lần này. */
async function distinctIps(keyId: string, ipHash: string): Promise<number | null> {
  const redis = mcpRedis();
  if (redis) {
    const k = `mcp:ips:${keyId}:${vnDateKey()}`;
    try {
      const res = await redisCall(
        redis
          .multi()
          .sadd(k, ipHash)
          .expire(k, 2 * 86_400)
          .scard(k)
          .exec(),
      );
      const v = res?.[2]?.[1];
      return typeof v === "number" ? v : Number(v) || null;
    } catch {
      console.error("[mcp]", "abuse_redis_error");
      // rơi xuống đếm trong DB (thưa hơn)
    }
  }
  const n = (abuseCounter.get(keyId) ?? 0) + 1;
  abuseCounter.set(keyId, n);
  if (abuseCounter.size > 10_000) abuseCounter.clear();
  if (n % DB_CHECK_EVERY !== 1) return null;
  const rows = await db.mcpUsageLog.groupBy({
    by: ["ipHash"],
    where: { keyId, createdAt: { gte: new Date(Date.now() - 86_400_000) }, ipHash: { not: null } },
  });
  return rows.length;
}

/**
 * Vượt `mcp.maxIpsPerDay` và bật `autoSuspendOnAbuse` → tạm khoá key (statusChangedBy "system").
 * Key vừa được quản trị viên mở lại trong 24 giờ thì KHÔNG tự khoá lại: tập IP của ngày vẫn còn đầy,
 * nếu không có ngoại lệ này request kế tiếp sẽ khoá lại ngay sau khi admin mở. Admin vẫn thấy cảnh báo "nghi lạm dụng".
 */
export async function checkAbuse(keyId: string, ipHash: string): Promise<boolean> {
  const count = await distinctIps(keyId, ipHash);
  if (count === null) return false;
  const cfg = await getSetting("mcp");
  if (count <= cfg.maxIpsPerDay || !cfg.autoSuspendOnAbuse) return false;
  const res = await db.mcpKey.updateMany({
    where: {
      id: keyId,
      status: "ACTIVE",
      OR: [
        { statusChangedAt: null },
        { statusChangedAt: { lt: new Date(Date.now() - ADMIN_GRACE_MS) } },
        { statusChangedBy: null },
        { statusChangedBy: "system" },
      ],
    },
    data: {
      status: "SUSPENDED",
      statusChangedBy: "system",
      statusReason: AUTO_SUSPEND_REASON,
      statusChangedAt: new Date(),
    },
  });
  if (res.count === 0) return false;
  await invalidateKeyCache({ keyId }).catch(() => undefined);
  try {
    await audit({
      actorLabel: "system",
      action: "mcp.key.auto_suspend",
      targetType: "mcp_key",
      targetId: keyId,
      meta: { distinctIps: count, threshold: cfg.maxIpsPerDay },
      ip: null, // thao tác hệ thống: không lưu IP của client MCP
    });
  } catch {
    console.error("[mcp]", "audit_failed");
  }
  return true;
}

/* ---------------- metadata để ghi nhật ký (chỉ tên, không tham số) ---------------- */

export type RpcMeta = {
  method: string;
  tool: string | null;
  client: string | null;
  /** Số `tools/call` trong request (batch có thể nhiều) - tính hạn mức ngày. */
  toolCalls: number;
  /** Số thông điệp JSON-RPC trong request (batch = độ dài mảng) - tính hạn mức phút. */
  messages: number;
};

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const METHOD_RE = /^[a-z][a-zA-Z0-9_/.-]{0,59}$/;
const TOOL_RE = /^[a-z0-9_-]{1,64}$/;

/** Lấy method, tên tool, tên client - không bao giờ lấy arguments. */
export function extractMeta(body: unknown): RpcMeta {
  const messages = Array.isArray(body) ? body : [body];
  const meta: RpcMeta = { method: "unknown", tool: null, client: null, toolCalls: 0, messages: messages.length };
  let first = true;
  for (const m of messages) {
    if (!isRecord(m) || typeof m.method !== "string") continue;
    const method = METHOD_RE.test(m.method) ? m.method : "invalid";
    const params = isRecord(m.params) ? m.params : {};
    if (method === "tools/call") meta.toolCalls++;
    if (!first) continue;
    first = false;
    meta.method = method;
    if (method === "tools/call") {
      meta.tool = typeof params.name === "string" && TOOL_RE.test(params.name) ? params.name : "unknown";
    }
    if (method === "initialize" && isRecord(params.clientInfo) && typeof params.clientInfo.name === "string") {
      const name = params.clientInfo.name
        .replace(/[^\p{L}\p{N} ._()/@+-]/gu, "")
        .trim()
        .slice(0, 80);
      meta.client = name || null;
    }
  }
  return meta;
}

/** Tên ứng dụng rút gọn từ user agent (token đầu, vd "claude-user", "python-httpx"). */
export function uaName(ua: string | null): string | null {
  const m = ua?.match(/^([A-Za-z0-9._-]{1,40})/);
  return m ? m[1] : null;
}

/** Trạng thái để ghi nhật ký từ response JSON-RPC. */
export function outcome(httpStatus: number, text: string): { status: "ok" | "error"; errorCode: string | null } {
  if (httpStatus === 202) return { status: "ok", errorCode: null };
  if (httpStatus >= 400) return { status: "error", errorCode: `http_${httpStatus}` };
  try {
    const parsed: unknown = JSON.parse(text);
    for (const msg of Array.isArray(parsed) ? parsed : [parsed]) {
      if (!isRecord(msg)) continue;
      if (isRecord(msg.error)) {
        const code = typeof msg.error.code === "number" ? msg.error.code : 0;
        return { status: "error", errorCode: `rpc_${code}` };
      }
      if (isRecord(msg.result) && msg.result.isError === true) return { status: "error", errorCode: "tool_error" };
    }
  } catch {
    return { status: "error", errorCode: "bad_response" };
  }
  return { status: "ok", errorCode: null };
}
