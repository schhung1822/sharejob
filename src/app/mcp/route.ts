import { after } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { clientIp } from "@/lib/client-ip";
import { DENY_REASONS, resolveKey, type DenyReason, type ResolvedKey } from "@/server/mcp/keys";
import { hitRateLimit } from "@/server/rate-limit";
import { buildMcpServer } from "@/server/mcp/server";
import { extractMeta, ipHashOf, outcome, recordUsage, uaName, type UsageInput } from "@/server/mcp/usage";
import { appBaseUrl } from "@/server/mcp/url";
import { getSetting } from "@/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Endpoint MCP (Streamable HTTP, stateless, trả JSON) - xem docs/mcp.md §5.
 * TUYỆT ĐỐI không log req.url / query string / key / nội dung tham số. Lỗi chỉ log mã ngắn.
 */

const MAX_BODY_BYTES = 1_000_000;
/** Số thông điệp tối đa trong 1 batch JSON-RPC (SDK cho 100; MCP 2025-06-18 đã bỏ batch). */
const MAX_BATCH = 20;
/** Số lần xác thực thất bại tối đa mỗi phút theo IP (và theo key bị từ chối) - quá thì 429, không ghi nhật ký. */
const AUTH_FAIL_PER_MINUTE = 30;

const BASE_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, authorization, mcp-protocol-version, mcp-session-id",
  "Access-Control-Expose-Headers": "retry-after",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
  "X-Content-Type-Options": "nosniff",
};

const DENY_STATUS: Record<DenyReason, number> = {
  missing_key: 401,
  invalid_key: 401,
  revoked: 401,
  expired: 401,
  suspended: 403,
  email_unverified: 403,
  phone_unverified: 403,
  user_inactive: 403,
  disabled: 503,
};

function respond(body: string | null, status: number, extra: Record<string, string> = {}): Response {
  const headers = new Headers(BASE_HEADERS);
  if (body !== null) headers.set("Content-Type", "application/json");
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(body, { status, headers });
}

function rpcError(status: number, code: number, message: string, extra: Record<string, string> = {}): Response {
  return respond(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }), status, extra);
}

/** Chạy việc nền sau khi trả response (không bị Next huỷ). Ngoài ngữ cảnh request → chạy luôn. */
function background(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task().catch(() => undefined);
  }
}

/* ---------------- đọc body ---------------- */

async function readBody(req: Request): Promise<{ text: string } | { tooLarge: true }> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return { tooLarge: true };
  if (!req.body) return { text: "" };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return { tooLarge: true };
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return { text: new TextDecoder().decode(buf) };
}

/* ---------------- handlers ---------------- */

export function OPTIONS() {
  return respond(null, 204);
}

function methodNotAllowed() {
  return rpcError(405, -32000, "Chỉ hỗ trợ POST.", { Allow: "POST, OPTIONS" });
}

export function GET() {
  return methodNotAllowed();
}

export function DELETE() {
  return methodNotAllowed();
}

export async function POST(req: Request): Promise<Response> {
  const started = Date.now();
  try {
    return await handlePost(req, started);
  } catch {
    console.error("[mcp]", "internal_error");
    return rpcError(500, -32603, "Máy chủ MCP gặp sự cố. Thử lại sau ít phút.");
  }
}

async function handlePost(req: Request, started: number): Promise<Response> {
  const body = await readBody(req);
  if ("tooLarge" in body) return rpcError(413, -32600, "Yêu cầu quá lớn (tối đa 1MB).");

  let parsed: unknown = undefined;
  let parseError = false;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    parseError = true;
  }
  const meta = parseError
    ? { method: "unknown", tool: null, client: null, toolCalls: 0, messages: 1 }
    : extractMeta(parsed);

  const cfg = await getSetting("mcp");
  let rawKey = new URL(req.url).searchParams.get("key");
  if (!rawKey && cfg.allowHeaderAuth) {
    const m = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)\s*$/i);
    rawKey = m ? m[1] : null;
  }
  const auth = await resolveKey(rawKey);

  const ip = clientIp(req.headers);
  const log = (key: ResolvedKey, rest: Pick<UsageInput, "status" | "errorCode">) =>
    background(() =>
      recordUsage({
        keyId: key.keyId,
        userId: key.userId,
        method: meta.method,
        tool: meta.tool,
        client: meta.client ?? uaName(req.headers.get("user-agent")),
        clientFromInit: Boolean(meta.client),
        ip,
        latencyMs: Date.now() - started,
        ...rest,
      }),
    );

  if (!auth.ok) {
    if (auth.reason === "disabled") return rpcError(DENY_STATUS.disabled, -32001, DENY_REASONS.disabled);
    // Chặn dò key / spam bằng key bị từ chối: đếm theo IP và theo key; quá ngưỡng → 429, không ghi nhật ký
    // (mỗi request bị từ chối có key sẽ thành 1 dòng McpUsageLog).
    const ipHash = ipHashOf(ip);
    const [byIp, byKey] = await Promise.all([
      ipHash ? hitRateLimit(`authfail:${ipHash}`, "minute", AUTH_FAIL_PER_MINUTE) : null,
      auth.key ? hitRateLimit(`denied:${auth.key.keyId}`, "minute", AUTH_FAIL_PER_MINUTE) : null,
    ]);
    if (byIp && !byIp.ok)
      return rpcError(429, -32002, "Quá nhiều yêu cầu bị từ chối. Thử lại sau ít phút.", {
        "Retry-After": String(byIp.retryAfterSec),
      });
    if (auth.key && byKey?.ok !== false) log(auth.key, { status: "denied", errorCode: auth.reason });
    return rpcError(DENY_STATUS[auth.reason], -32001, DENY_REASONS[auth.reason]);
  }
  const key = auth.key;

  if (Array.isArray(parsed) && parsed.length > MAX_BATCH) {
    log(key, { status: "error", errorCode: "batch_too_large" });
    return rpcError(400, -32600, `Mỗi yêu cầu gửi tối đa ${MAX_BATCH} thông điệp JSON-RPC.`);
  }

  // Hạn mức: phút cho mọi thông điệp (batch tính theo số thông điệp), ngày chỉ cho tools/call
  const perMinute = key.perMinuteLimit ?? cfg.perMinuteLimit;
  const minute = await hitRateLimit(key.keyId, "minute", perMinute, { amount: meta.messages });
  if (!minute.ok) {
    // Client spam liên tục: chỉ ghi vài dòng đầu mỗi phút, không để nhật ký phình theo tốc độ spam.
    if (minute.count <= perMinute + AUTH_FAIL_PER_MINUTE)
      log(key, { status: "rate_limited", errorCode: "minute_limit" });
    return rpcError(
      429,
      -32002,
      `Bạn gọi quá nhanh (tối đa ${perMinute} lượt/phút). Thử lại sau ${minute.retryAfterSec} giây.`,
      { "Retry-After": String(minute.retryAfterSec) },
    );
  }
  if (meta.toolCalls > 0) {
    const daily = key.dailyLimit ?? cfg.dailyLimit;
    const day = await hitRateLimit(key.keyId, "day", daily, { amount: meta.toolCalls, refundOnReject: true });
    if (!day.ok) {
      log(key, { status: "rate_limited", errorCode: "daily_limit" });
      return rpcError(
        429,
        -32002,
        `Bạn đã dùng hết ${daily} lượt gọi công cụ hôm nay. Hạn mức làm mới lúc 0 giờ (giờ Việt Nam).`,
        { "Retry-After": String(day.retryAfterSec) },
      );
    }
  }

  if (parseError) {
    log(key, { status: "error", errorCode: "parse_error" });
    return rpcError(400, -32700, "Nội dung yêu cầu không phải JSON hợp lệ.");
  }

  const server = await buildMcpServer({
    keyId: key.keyId,
    userId: key.userId,
    baseUrl: await appBaseUrl(),
    // Ghi nhận nhu cầu tìm việc chạy sau khi trả response
    defer: background,
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  let text: string;
  let status: number;
  let contentType: string | null;
  try {
    await server.connect(transport);
    // Request "sạch": không mang query (key), Authorization hay cookie vào SDK.
    const headers = new Headers(req.headers);
    headers.delete("authorization");
    headers.delete("cookie");
    headers.set("accept", "application/json, text/event-stream");
    headers.set("content-type", "application/json");
    const clean = new Request(new URL("/mcp", req.url), { method: "POST", headers });
    const res = await transport.handleRequest(clean, { parsedBody: parsed });
    status = res.status;
    contentType = res.headers.get("content-type");
    text = res.body ? await res.text() : "";
  } finally {
    await server.close().catch(() => undefined);
  }

  const result = outcome(status, text);
  log(key, result);
  return respond(text || null, status, contentType && text ? { "Content-Type": contentType } : {});
}
