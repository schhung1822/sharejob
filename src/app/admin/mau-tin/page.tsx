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
                  <TableHead>Kênh</TableHead>
                  <TableHead>Loại tin</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Dùng trong</TableHead>
                  <TableHead className="pr-5">Cập nhật</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="pl-5">
                      <Link
                        prefetch={false}
                        href={`/admin/mau-tin/${t.id}`}
                        className="font-semibold hover:text-primary"
                      >
                        {t.name}
                      </Link>
                      <p className="max-w-md truncate text-xs text-muted-foreground">
                        {t.channel === "EMAIL" ? t.subject : (t.znsTemplate?.name ?? "Chưa chọn template Zalo")}
                      </p>
                    </TableCell>
                    <TableCell>{CHANNEL_LABEL[t.channel]}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <ToneBadge tone={t.purpose === "MARKETING" ? "brand" : "info"}>
                          {PURPOSE_LABEL[t.purpose]}
                        </ToneBadge>
                        {t.isSystem ? <ToneBadge>Hệ thống · {t.key}</ToneBadge> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {t.enabled ? <ToneBadge tone="success">Đang bật</ToneBadge> : <ToneBadge>Đang tắt</ToneBadge>}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {t._count.campaigns ? `${t._count.campaigns} chiến dịch` : "-"}
                    </TableCell>
                    <TableCell className="pr-5 text-sm text-muted-foreground">{formatRelative(t.updatedAt)}</TableCell>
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
