import "server-only";
import { headers } from "next/headers";
import { getSetting } from "@/server/settings";

/**
 * Địa chỉ gốc của bản đang chạy (domain deploy), KHÔNG hard-code.
 * Thứ tự: APP_URL (deploy/install.sh tự đặt) → host của request hiện tại → Cài đặt › Website.
 */
export async function appBaseUrl(): Promise<string> {
  const env = process.env.APP_URL?.trim();
  if (env) return env.replace(/\/+$/, "");
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host");
    if (host) {
      const proto =
        h.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
        (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https");
      return `${proto}://${host}`;
    }
  } catch {
    /* ngoài request (job) */
  }
  return (await getSetting("site")).url.replace(/\/+$/, "");
}

/** Endpoint MCP, vd https://ai-cv.example.com/mcp */
export async function mcpEndpointUrl(): Promise<string> {
  return `${await appBaseUrl()}/mcp`;
}

/** URL kết nối đầy đủ để dán vào Claude / ChatGPT / Gemini... */
export function mcpConnectionUrl(endpoint: string, key: string): string {
  return `${endpoint}?key=${encodeURIComponent(key)}`;
}
