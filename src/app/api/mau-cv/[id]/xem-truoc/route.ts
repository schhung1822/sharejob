import { db } from "@/lib/db";
import { getViewer } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { clampDesign, parseTemplate, renderWithTemplate } from "@/server/cv/templates-repo";
import { SAMPLE_CONTENT } from "@/server/cv/sample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ảnh xem trước một mẫu CV với dữ liệu mẫu (không có dữ liệu ứng viên) - dùng cho lưới /admin/mau-cv.
 * Tách khỏi trang để trang nhẹ và iframe chỉ tải khi cuộn tới. `?v=<updatedAt>` để trình duyệt cache lâu.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer || !can(viewer.admin?.role, "templates.manage")) return new Response("Không có quyền.", { status: 403 });
  const { id } = await params;
  const row = await db.cvTemplate.findUnique({ where: { id } });
  if (!row) return new Response("Không tìm thấy mẫu.", { status: 404 });
  const t = parseTemplate(row);
  const html = renderWithTemplate(t, SAMPLE_CONTENT, clampDesign(t, {}), 0, { embedFonts: false });
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, max-age=31536000, immutable",
      // Nội dung mẫu do admin soạn: không cho chạy script, không gọi ra ngoài trừ ảnh/font
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline' https:; font-src https: data:; img-src https: data: blob:; sandbox allow-same-origin",
      "x-content-type-options": "nosniff",
    },
  });
}
