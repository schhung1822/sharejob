import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { can } from "@/server/auth/rbac";
import { getViewer } from "@/server/auth/session";

export const dynamic = "force-dynamic";

const SLUG = /^[a-z0-9-]{1,100}$/;
/**
 * Ảnh logo giữ trong cache trình duyệt / CDN tối đa 7 ngày (địa chỉ có ?v= nên đổi logo là có địa chỉ mới). Không đặt
 * 1 năm: tin có logo vi phạm bị gỡ thì ảnh không nên còn lưu ở máy người xem lâu như vậy.
 */
const PUBLIC_CACHE = "public, max-age=604800, immutable";

function notFound(): Response {
  return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}

/**
 * Logo công ty của một tin tuyển dụng (ảnh WebP đã chuẩn hoá khi tải lên - xem src/server/jobposting/logo.ts).
 * Ai xem được: mọi người với tin đang hiển thị (đã duyệt, còn hạn, tài khoản đăng tin đang hoạt động - cùng điều kiện
 * với trang việc làm); chủ tin (xem trước trong form sửa tin); quản trị viên có quyền jobs.view (duyệt tin).
 * Còn lại 404, kể cả khi tin có logo.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await ctx.params;
  // Chế độ xem giao diện (chưa có cơ sở dữ liệu): không có logo tải lên
  if (!hasDatabase() || !SLUG.test(slug)) return notFound();

  const posting = await db.jobPosting.findUnique({
    where: { slug },
    select: {
      id: true,
      status: true,
      deadline: true,
      logoAt: true,
      employer: { select: { ownerId: true, owner: { select: { status: true } } } },
    },
  });
  if (!posting?.logoAt) return notFound();

  const visible =
    posting.status === "PUBLISHED" &&
    posting.deadline !== null &&
    posting.deadline > new Date() &&
    posting.employer.owner.status === "ACTIVE";
  if (!visible) {
    const viewer = await getViewer();
    const allowed =
      viewer !== null &&
      (viewer.id === posting.employer.ownerId || (viewer.admin !== null && can(viewer.admin.role, "jobs.view")));
    if (!allowed) return notFound();
  }

  // Dữ liệu ảnh chỉ đọc sau khi đã qua kiểm tra quyền
  const logo = await db.jobPostingLogo.findUnique({ where: { postingId: posting.id }, select: { data: true } });
  if (!logo) return notFound();

  // ?v= khớp phiên bản logo hiện tại mới cho cache dài; địa chỉ cũ (trang đã cache từ trước khi đổi logo) chỉ cache ngắn
  const current = req.nextUrl.searchParams.get("v") === String(posting.logoAt.getTime());
  return new Response(new Uint8Array(logo.data), {
    status: 200,
    headers: {
      "content-type": "image/webp",
      "content-length": String(logo.data.length),
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
      // Ảnh không có gì để chạy; thêm sandbox phòng trường hợp ai đó mở thẳng địa chỉ ảnh
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": visible ? (current ? PUBLIC_CACHE : "public, max-age=60") : "private, no-store",
    },
  });
}
