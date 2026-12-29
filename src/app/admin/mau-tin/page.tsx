import Link from "next/link";
import { Add01Icon, Mail01Icon } from "@hugeicons/core-free-icons";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { EmptyState, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatRelative } from "@/lib/format";
import { CHANNEL_LABEL, PURPOSE_LABEL, ToneBadge } from "@/app/admin/chien-dich/_components/badges";

export const metadata = { title: "Mẫu tin" };
export const dynamic = "force-dynamic";

export default async function MessageTemplatesPage() {
  await requireAdmin("messaging.config");
  const templates = await db.messageTemplate.findMany({
    orderBy: [{ isSystem: "desc" }, { updatedAt: "desc" }],
    include: { znsTemplate: { select: { name: true } }, _count: { select: { campaigns: true } } },
  });
  return (
    <>
      <PageHeader
        title="Mẫu tin"
        description="Mẫu email và Zalo ZNS dùng cho tin giao dịch và chiến dịch."
        action={
          <PrimaryLink href="/admin/mau-tin/moi" icon={Add01Icon}>
            Tạo mẫu tin
          </PrimaryLink>
        }
      />
      <Panel bodyClassName="p-0">
        {templates.length === 0 ? (
          <EmptyState icon={Mail01Icon} title="Chưa có mẫu tin" description="Chạy seed hoặc tạo mẫu tin đầu tiên." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Mẫu</TableHead>
                  <TableHead className="max-md:hidden">Kênh</TableHead>
                  <TableHead className="max-md:hidden">Loại tin</TableHead>
                  <TableHead className="max-xl:pr-5">Trạng thái</TableHead>
                  <TableHead className="max-xl:hidden">Dùng trong</TableHead>
                  <TableHead className="pr-5 max-xl:hidden">Cập nhật</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((t) => (
                  <TableRow key={t.id}>
                    {/* Cột tên nhận phần rộng còn lại và cắt chữ, để bảng không tràn ngang */}
                    <TableCell className="w-full max-w-0 min-w-44 pl-5">
                      <Link
                        prefetch={false}
                        href={`/admin/mau-tin/${t.id}`}
                        title={t.name}
                        className="block truncate font-semibold hover:text-primary"
                      >
                        {t.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {t.channel === "EMAIL" ? t.subject : (t.znsTemplate?.name ?? "Chưa chọn template Zalo")}
                      </p>
                      {t.isSystem ? (
                        <p className="truncate font-mono text-[11px] text-muted-foreground">{t.key}</p>
                      ) : null}
                      <p className="text-xs text-muted-foreground md:hidden">
                        {CHANNEL_LABEL[t.channel]} · {PURPOSE_LABEL[t.purpose]}
                      </p>
                    </TableCell>
                    <TableCell className="max-md:hidden">{CHANNEL_LABEL[t.channel]}</TableCell>
                    <TableCell className="max-md:hidden">
                      <div className="flex gap-1">
                        <ToneBadge tone={t.purpose === "MARKETING" ? "brand" : "info"}>
                          {PURPOSE_LABEL[t.purpose]}
                        </ToneBadge>
                        {t.isSystem ? <ToneBadge>Hệ thống</ToneBadge> : null}
                      </div>
                    </TableCell>
                    <TableCell className="max-xl:pr-5">
                      {t.enabled ? <ToneBadge tone="success">Đang bật</ToneBadge> : <ToneBadge>Đang tắt</ToneBadge>}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground max-xl:hidden">
                      {t._count.campaigns ? `${t._count.campaigns} chiến dịch` : "-"}
                    </TableCell>
                    <TableCell className="pr-5 text-sm text-muted-foreground max-xl:hidden">
                      {formatRelative(t.updatedAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>
    </>
  );
}
