import Link from "next/link";
import { Add01Icon, PaintBoardIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDate, formatNumber } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { parseTemplate } from "@/server/cv/templates-repo";
import { TEMPLATE_CATEGORIES, TEMPLATE_LEVELS, type TemplateCategory, type TemplateLevel } from "@/server/cv/types";
import { TemplatesGrid, type GridItem } from "./templates-grid";

export const metadata = { title: "Mẫu CV" };
export const dynamic = "force-dynamic";

export default async function AdminTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ nhom?: string; cap?: string }>;
}) {
  await requireAdmin("templates.manage");
  const { nhom, cap } = await searchParams;
  const group = (TEMPLATE_CATEGORIES as readonly string[]).includes(nhom ?? "") ? (nhom as TemplateCategory) : null;
  const level = (TEMPLATE_LEVELS as readonly string[]).includes(cap ?? "") ? (cap as TemplateLevel) : null;
  const [rows, usage] = await Promise.all([
    db.cvTemplate.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
    db.cvDocument.groupBy({ by: ["templateId"], _count: { _all: true } }),
  ]);
  const count = new Map(usage.map((u) => [u.templateId, u._count._all]));
  // Ảnh xem trước tải riêng (lazy) qua /api/mau-cv/[id]/xem-truoc - trang không nhúng HTML của từng CV
  const items: GridItem[] = rows.map((r) => {
    const t = parseTemplate(r);
    const used = count.get(t.id) ?? 0;
    return {
      id: t.id,
      name: t.name,
      slug: t.slug,
      description: t.description,
      isActive: t.isActive,
      category: t.manifest.category,
      level: t.manifest.level ?? null,
      region: t.manifest.region,
      atsFriendly: t.manifest.atsFriendly,
      standardNote: t.manifest.standardNote,
      meta: `${t.manifest.columns} cột · ${t.manifest.supportsPhoto ? "có ảnh" : "không ảnh"} · ${formatNumber(used)} CV · sửa ${formatDate(r.updatedAt)}`,
      used,
      preview: `/api/mau-cv/${r.id}/xem-truoc?v=${r.updatedAt.getTime()}`,
    };
  });
  return (
    <>
      <PageHeader
        title="Mẫu CV"
        description="Quản lý giao diện CV ứng viên chọn. Mẫu dùng Handlebars, dữ liệu luôn được escape."
        action={
          <PrimaryLink href="/admin/mau-cv/moi" icon={Add01Icon}>
            Thêm mẫu
          </PrimaryLink>
        }
      />
      {items.length === 0 ? (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={PaintBoardIcon}
            title="Chưa có mẫu CV"
            description="Thêm mẫu đầu tiên hoặc chạy pnpm db:seed để có thư viện mẫu mặc định."
            action={
              <Button asChild variant="brand" size="lg">
                <Link href="/admin/mau-cv/moi">Thêm mẫu</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <TemplatesGrid items={items} initialGroup={group} initialLevel={level} />
      )}
    </>
  );
}
