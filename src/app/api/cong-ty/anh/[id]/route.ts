import type { NextRequest } from "next/server";
import { imageIdsOf, readCompanyContent } from "@/lib/company-page";
import { db } from "@/lib/db";
import { hasDatabase } from "@/lib/runtime";
import { can } from "@/server/auth/rbac";
import { getViewer } from "@/server/auth/session";

export const dynamic = "force-dynamic";

/** Ảnh có thể bị gỡ vì vi phạm nên không cho trình duyệt giữ quá 1 ngày (địa chỉ ảnh không đổi, đổi ảnh = mã mới). */
const PUBLIC_CACHE = "public, max-age=86400";

const notFound = () => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

/**
 * Ảnh của trang công ty. Công khai khi ảnh nằm trong bản ĐÃ DUYỆT của doanh nghiệp đang được xác minh; ảnh của bản nháp
 * chỉ chủ công ty và quản trị viên có quyền xem tin tuyển dụng mở được. Còn lại 404.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  if (!hasDatabase() || !/^[a-z0-9]{10,40}$/.test(id)) return notFound();
  const image = await db.companyImage.findUnique({
    where: { id },
    select: {
      profile: {
        select: {
          live: true,
          liveAt: true,
          employer: {
            select: { ownerId: true, managed: true, verifiedAt: true, owner: { select: { status: true } } },
          },
        },
      },
    },
  });
  if (!image) return notFound();
  const { live, liveAt, employer } = image.profile;
  const visible =
    liveAt !== null &&
    !employer.managed &&
    employer.verifiedAt !== null &&
    employer.owner.status === "ACTIVE" &&
    imageIdsOf(readCompanyContent(live)).includes(id);
  if (!visible) {
    const viewer = await getViewer();
    const allowed =
      viewer !== null &&
      (viewer.id === employer.ownerId || (viewer.admin !== null && can(viewer.admin.role, "jobs.view")));
    if (!allowed) return notFound();
  }
  // Dữ liệu ảnh chỉ đọc sau khi đã qua kiểm tra quyền
  const row = await db.companyImage.findUnique({ where: { id }, select: { data: true } });
  if (!row) return notFound();
  return new Response(new Uint8Array(row.data), {
    status: 200,
    headers: {
      "content-type": "image/webp",
      "content-length": String(row.data.length),
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": visible ? PUBLIC_CACHE : "private, no-store",
    },
  });
}
