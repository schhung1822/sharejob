import Link from "next/link";
import { Add01Icon, PaintBoardIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDate, formatNumber } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { parseTemplate } from "@/server/cv/templates-repo";
import { TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABELS, type TemplateCategory } from "@/server/cv/types";
import { cn } from "@/lib/utils";
import { TemplateRowActions, TemplateThumb } from "./row-actions";

export const metadata = { title: "Mẫu CV" };
export const dynamic = "force-dynamic";

export default async function AdminTemplatesPage({ searchParams }: { searchParams: Promise<{ nhom?: string }> }) {
  await requireAdmin("templates.manage");
  const { nhom } = await searchParams;
  const group = (TEMPLATE_CATEGORIES as readonly string[]).includes(nhom ?? "") ? (nhom as TemplateCategory) : null;
  const [rows, usage] = await Promise.all([
    db.cvTemplate.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
    db.cvDocument.groupBy({ by: ["templateId"], _count: { _all: true } }),
  ]);
  const count = new Map(usage.map((u) => [u.templateId, u._count._all]));
  const all = rows.map((r, index) => {
    const t = parseTemplate(r);
    // Ảnh xem trước tải riêng (lazy) qua /api/mau-cv/[id]/xem-truoc - trang không nhúng 20 bản HTML CV
    return { t, updatedAt: r.updatedAt, index, preview: `/api/mau-cv/${r.id}/xem-truoc?v=${r.updatedAt.getTime()}` };
  });
  const templates = group ? all.filter((x) => x.t.manifest.category === group) : all;
  const chips: Array<{ key: TemplateCategory | null; label: string; n: number }> = [
    { key: null, label: "Tất cả", n: all.length },
    ...TEMPLATE_CATEGORIES.map((c) => ({
      key: c,
      label: TEMPLATE_CATEGORY_LABELS[c],
      n: all.filter((x) => x.t.manifest.category === c).length,
    })),
  ];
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
      <nav aria-label="Nhóm mẫu" className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <Link
            key={c.label}
            href={c.key ? `/admin/mau-cv?nhom=${c.key}` : "/admin/mau-cv"}
            aria-current={group === c.key ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-4xl border px-4 text-sm font-medium transition-colors",
              group === c.key
                ? "border-primary/40 bg-primary/10 text-primary"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {c.label} <span className="font-mono text-xs tabular">{c.n}</span>
          </Link>
        ))}
      </nav>
      {all.length === 0 ? (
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
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {templates.map(({ t, preview, updatedAt, index: i }) => (
            <li key={t.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
              <Link
                prefetch={false}
                href={`/admin/mau-cv/${t.id}`}
                className="overflow-hidden rounded-xl border bg-white"
                aria-label={`Sửa mẫu ${t.name}`}
              >
                <TemplateThumb src={preview} />
              </Link>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link
                    prefetch={false}
                    href={`/admin/mau-cv/${t.id}`}
                    className="truncate font-semibold hover:underline"
                  >
                    {t.name}
                  </Link>
                  <span className="truncate font-mono text-xs text-muted-foreground">{t.slug}</span>
                </div>
                {t.isActive ? (
                  <Badge className="bg-success/15 text-success-foreground">Đang bật</Badge>
                ) : (
                  <Badge variant="secondary">Đang tắt</Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                <Badge variant="outline">{TEMPLATE_CATEGORY_LABELS[t.manifest.category]}</Badge>
                <Badge variant="outline" className="font-mono">
                  {t.manifest.region}
                </Badge>
                {t.manifest.atsFriendly ? <Badge variant="secondary">ATS</Badge> : null}
              </div>
              <p className="line-clamp-2 text-sm text-muted-foreground">{t.description ?? "Không có mô tả"}</p>
              {t.manifest.standardNote ? (
                <p className="line-clamp-2 text-xs text-muted-foreground">{t.manifest.standardNote}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t.manifest.columns} cột · {t.manifest.supportsPhoto ? "có ảnh" : "không ảnh"} ·{" "}
                {formatNumber(count.get(t.id) ?? 0)} CV · sửa {formatDate(updatedAt)}
              </p>
              <TemplateRowActions
                id={t.id}
                name={t.name}
                isActive={t.isActive}
                first={i === 0}
                last={i === all.length - 1}
                used={count.get(t.id) ?? 0}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
