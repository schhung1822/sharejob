import Link from "next/link";
import { Add01Icon, PaintBoardIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDate, formatNumber } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { clampDesign, parseTemplate, renderWithTemplate } from "@/server/cv/templates-repo";
import { SAMPLE_CONTENT } from "@/server/cv/sample";
import { TemplateRowActions, TemplateThumb } from "./row-actions";

export const metadata = { title: "Mẫu CV" };
export const dynamic = "force-dynamic";

export default async function AdminTemplatesPage() {
  await requireAdmin("templates.manage");
  const [rows, usage] = await Promise.all([
    db.cvTemplate.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
    db.cvDocument.groupBy({ by: ["templateId"], _count: { _all: true } }),
  ]);
  const count = new Map(usage.map((u) => [u.templateId, u._count._all]));
  const templates = rows.map((r) => {
    const t = parseTemplate(r);
    return {
      t,
      updatedAt: r.updatedAt,
      html: renderWithTemplate(t, SAMPLE_CONTENT, clampDesign(t, {}), 0, { embedFonts: false }),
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
      {templates.length === 0 ? (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={PaintBoardIcon}
            title="Chưa có mẫu CV"
            description="Thêm mẫu đầu tiên hoặc chạy seed để có 4 mẫu mặc định."
            action={
              <Button asChild variant="brand" size="lg">
                <Link href="/admin/mau-cv/moi">Thêm mẫu</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {templates.map(({ t, html, updatedAt }, i) => (
            <li key={t.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
              <Link
                href={`/admin/mau-cv/${t.id}`}
                className="overflow-hidden rounded-xl border bg-white"
                aria-label={`Sửa mẫu ${t.name}`}
              >
                <TemplateThumb html={html} />
              </Link>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link href={`/admin/mau-cv/${t.id}`} className="truncate font-semibold hover:underline">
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
              <p className="line-clamp-2 text-sm text-muted-foreground">{t.description ?? "Không có mô tả"}</p>
              <p className="text-xs text-muted-foreground">
                {t.manifest.columns} cột · {t.manifest.supportsPhoto ? "có ảnh" : "không ảnh"} ·{" "}
                {formatNumber(count.get(t.id) ?? 0)} CV · sửa {formatDate(updatedAt)}
              </p>
              <TemplateRowActions
                id={t.id}
                name={t.name}
                isActive={t.isActive}
                first={i === 0}
                last={i === templates.length - 1}
                used={count.get(t.id) ?? 0}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
