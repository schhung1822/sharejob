import { db } from "@/lib/db";
import { getViewer } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { clampDesign, parseTemplate, renderWithTemplate } from "@/server/cv/templates-repo";
import { SAMPLE_CONTENT } from "@/server/cv/sample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ảnh xem trước một mẫu CV với DỮ LIỆU MẪU (không có dữ liệu ứng viên) - dùng cho lưới /admin/mau-cv
 * và bước chọn mẫu khi tạo CV. Tách khỏi trang để trang nhẹ, iframe chỉ tải khi cuộn tới.
 * `?v=<updatedAt>&accent=#rrggbb&lang=vi|en` - mỗi tổ hợp được trình duyệt cache lâu.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Chỉ người đã đăng nhập; mẫu đang tắt chỉ quản trị viên có quyền mẫu CV xem được
  const viewer = await getViewer();
  if (!viewer) return new Response("Bạn cần đăng nhập.", { status: 401 });
  const { id } = await params;
  const row = await db.cvTemplate.findUnique({ where: { id } });
  if (!row) return new Response("Không tìm thấy mẫu.", { status: 404 });
  if (!row.isActive && !can(viewer.admin?.role, "templates.manage"))
    return new Response("Không tìm thấy mẫu.", { status: 404 });
  const url = new URL(req.url);
  const accent = url.searchParams.get("accent") ?? "";
  const lang = url.searchParams.get("lang") === "en" ? "en" : "vi";
  const t = parseTemplate(row);
  const design = clampDesign(t, /^#[0-9a-fA-F]{6}$/.test(accent) ? { accentColor: accent } : {});
  const html = renderWithTemplate(t, { ...SAMPLE_CONTENT, lang }, design, 0, { fontUrls: true });
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, max-age=31536000, immutable",
      // Nội dung mẫu do admin soạn: không cho chạy script, không tải gì từ bên ngoài (giống khi xuất PDF)
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; font-src 'self' data:; img-src data: blob:; form-action 'none'; base-uri 'none'; sandbox allow-same-origin",
      "x-content-type-options": "nosniff",
    },
  });
}
