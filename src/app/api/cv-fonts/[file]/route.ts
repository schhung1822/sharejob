import { readFile } from "node:fs/promises";
import { resolveCvFontFile } from "@/server/cv/fonts";

export const runtime = "nodejs";

/**
 * Phông của ảnh xem trước mẫu CV (tệp woff2 nguồn mở trong @fontsource). Chỉ phục vụ đúng tên tệp nằm trong danh sách
 * phông của CV (`resolveCvFontFile`), không đọc đường dẫn nào khác; không có dữ liệu người dùng. Cache lâu vì tên tệp
 * gắn với phiên bản phông.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const path = resolveCvFontFile(file);
  if (!path) return new Response("Không tìm thấy.", { status: 404 });
  try {
    const data = await readFile(path);
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": "font/woff2",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Không tìm thấy.", { status: 404 });
  }
}
