import type { NextRequest } from "next/server";
import { clientIp } from "@/lib/client-ip";
import { TILE_THEMES, buildTileUrl, isTileInServiceArea, parseTileY, type TileTheme } from "@/server/jobboard/tiles";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

const TILES_PER_MINUTE = 1200;
const MAX_TILE_BYTES = 1_500_000;

function fail(status: number): Response {
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}

/**
 * Ảnh nền bản đồ tải qua máy chủ của mình (tuỳ chọn, mặc định tắt - Admin › Cài đặt › Bản đồ): trình duyệt
 * người dùng không kết nối tới nhà cung cấp bản đồ, nên nhà cung cấp không nhận được địa chỉ IP của họ.
 * Chỉ bật với nhà cung cấp cho phép tải từ máy chủ.
 * Không phải proxy mở: chỉ gọi đúng mẫu địa chỉ admin cấu hình (https, đã kiểm tra khi lưu) với z/x/y là số trong lưới.
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ theme: string; z: string; x: string; y: string }> },
): Promise<Response> {
  const p = await ctx.params;
  const tail = parseTileY(p.y);
  const z = Number(p.z);
  const x = Number(p.x);
  if (
    !(TILE_THEMES as readonly string[]).includes(p.theme) ||
    !tail ||
    !/^\d{1,2}$/.test(p.z) ||
    !/^\d{1,7}$/.test(p.x)
  )
    return fail(400);
  if (!isTileInServiceArea(z, x, tail.y)) return fail(400);

  const [cfg, site] = await Promise.all([getSetting("map"), getSetting("site")]);
  if (!cfg.proxyTiles) return fail(404);

  const limit = await hitRateLimit(`tile:${clientIp(req.headers) ?? "unknown"}`, "minute", TILES_PER_MINUTE);
  if (!limit.ok) {
    return new Response(null, {
      status: 429,
      headers: { "retry-after": String(limit.retryAfterSec), "cache-control": "no-store" },
    });
  }

  const template = (p.theme as TileTheme) === "dark" && cfg.tileUrlDark ? cfg.tileUrlDark : cfg.tileUrl;
  const url = buildTileUrl(template, z, x, tail.y, tail.retina);
  if (!url) return fail(502);

  try {
    const upstream = await fetch(url, {
      // Nhà cung cấp ảnh nền yêu cầu ứng dụng tự nêu tên khi tải từ máy chủ
      headers: { accept: "image/*", "user-agent": `${site.name} map tiles (${site.url})` },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    const type = upstream.headers.get("content-type") ?? "";
    const length = Number(upstream.headers.get("content-length") ?? 0);
    if (!upstream.ok || !type.startsWith("image/") || length > MAX_TILE_BYTES || !upstream.body) return fail(502);
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "content-type": type,
        // Ảnh nền hiếm khi đổi: cho trình duyệt giữ 7 ngày để không gọi lại máy chủ mỗi lần xem
        "cache-control": "public, max-age=604800, stale-while-revalidate=2592000",
      },
    });
  } catch {
    return fail(502);
  }
}
