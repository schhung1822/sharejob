import "server-only";
import { headers } from "next/headers";
import { getSetting } from "@/server/settings";

/**
 * Địa chỉ gốc của bản đang chạy (domain deploy), KHÔNG hard-code.
 * Thứ tự: APP_URL (deploy/install.sh tự đặt) → Cài đặt › Website (site.url) → host của request.
 *
 * Host của request (Host / X-Forwarded-Host) do client tự gửi → KHÔNG dùng cho link trong email / tin nhắn /
 * kết quả MCP (host-header injection). Chỉ dùng khi:
 * - trùng host với site.url (vô hại), hoặc
 * - người gọi truyền `{ allowRequestHost: true }` (chỉ để HIỂN THỊ cho admin trên trang Cài đặt khi
 *   site.url chưa cấu hình / còn là localhost mặc định).
 */
export type BaseUrlOptions = { allowRequestHost?: boolean };

const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|\[::1\])$/i;

/** Chuẩn hoá "https://host[:port][/path]" → bỏ "/" cuối; không phải http(s) hợp lệ → null. */
export function normalizeBaseUrl(raw: string | null | undefined): string | null {
  const t = (raw ?? "").trim();
  if (!t) return null;
  try {
    const u = new URL(t);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname || u.username || u.password) return null;
    return `${u.protocol}//${u.host}${u.pathname}`.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Chọn địa chỉ gốc (thuần, để test). */
export function pickBaseUrl(input: {
  env?: string | null;
  siteUrl?: string | null;
  requestBase?: string | null;
  allowRequestHost?: boolean;
}): string {
  const env = normalizeBaseUrl(input.env);
  if (env) return env;
  const site = normalizeBaseUrl(input.siteUrl);
  const req = normalizeBaseUrl(input.requestBase);
  if (site && req && new URL(site).host.toLowerCase() === new URL(req).host.toLowerCase()) return site;
  if (input.allowRequestHost && req && (!site || LOCAL_HOST_RE.test(new URL(site).hostname))) return req;
  return site ?? (input.allowRequestHost && req ? req : "");
}

async function requestBase(): Promise<string | null> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host");
    if (!host) return null;
    const proto =
      h.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https");
    return `${proto}://${host}`;
  } catch {
    return null; // ngoài request (job)
  }
}

export async function appBaseUrl(opts: BaseUrlOptions = {}): Promise<string> {
  const env = normalizeBaseUrl(process.env.APP_URL);
  if (env) return env;
  const [site, req] = await Promise.all([getSetting("site"), requestBase()]);
  return pickBaseUrl({ siteUrl: site.url, requestBase: req, allowRequestHost: opts.allowRequestHost });
}

/** Endpoint MCP, vd https://ai-cv.example.com/mcp */
export async function mcpEndpointUrl(opts: BaseUrlOptions = {}): Promise<string> {
  return `${await appBaseUrl(opts)}/mcp`;
}

/** URL kết nối đầy đủ để dán vào Claude / ChatGPT / Gemini... */
export function mcpConnectionUrl(endpoint: string, key: string): string {
  return `${endpoint}?key=${encodeURIComponent(key)}`;
}
