import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { can } from "@/server/auth/rbac";
import { getViewer } from "@/server/auth/session";

export const dynamic = "force-dynamic";

const notFound = () => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

/**
 * Ảnh tải lên của cẩm nang; `?nho=1` là bản nhỏ. Công khai khi có bài ĐÃ ĐĂNG dùng ảnh; ảnh chỉ nằm trong bản nháp hoặc
 * chưa dùng thì chỉ quản trị viên có quyền nội dung mở được. Còn lại 404.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  if (!hasDatabase() || !/^[a-z0-9]{10,40}$/.test(id)) return notFound();
  const used = await db.handbookArticle.findFirst({
    where: { status: "PUBLISHED", OR: [{ coverImage: { contains: id } }, { body: { contains: id } }] },
    select: { id: true },
  });
  if (!used) {
    const viewer = await getViewer();
    if (!viewer?.admin || !can(viewer.admin.role, "content.manage")) return notFound();
  }
  const small = new URL(req.url).searchParams.has("nho");
  const row = await db.handbookImage.findUnique({ where: { id }, select: { data: !small, thumb: small } });
  const bytes = row && (small ? row.thumb : row.data);
  if (!bytes) return notFound();
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "content-type": "image/webp",
      "content-length": String(bytes.length),
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      // Gỡ ảnh khỏi bài thì ảnh phải mất trong vòng một ngày; đổi ảnh = mã mới
      "cache-control": used ? "public, max-age=86400" : "private, max-age=600",
    },
  });
}
