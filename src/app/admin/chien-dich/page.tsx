import Link from "next/link";
import { Add01Icon, SentIcon } from "@hugeicons/core-free-icons";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { EmptyState, KpiCard, KpiGrid, Panel, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { CAMPAIGN_STATUS, CHANNEL_LABEL, PURPOSE_LABEL, ToneBadge } from "./_components/badges";

export const metadata = { title: "Chiến dịch" };
export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  await requireAdmin("campaigns.send");
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [campaigns, sent30, failed30, scheduled, suppressed] = await Promise.all([
    db.campaign.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { template: { select: { name: true } } },
    }),
    db.messageLog.count({ where: { createdAt: { gte: since }, status: { in: ["sent", "delivered"] } } }),
    db.messageLog.count({ where: { createdAt: { gte: since }, status: "failed" } }),
    db.campaign.count({ where: { status: { in: ["SCHEDULED", "SENDING"] } } }),
    db.suppression.count(),
  ]);
  const attempted = sent30 + failed30;
  return (
    <>
      <PageHeader
        title="Chiến dịch"
        description="Gửi email hoặc Zalo ZNS cho từng phân khúc ứng viên."
        action={
          <PrimaryLink href="/admin/chien-dich/moi" icon={Add01Icon}>
            Tạo chiến dịch
          </PrimaryLink>
        }
      />
      <KpiGrid>
        <KpiCard label="Tin đã gửi · 30 ngày" value={formatNumber(sent30)} hint="Gồm cả tin giao dịch" />
        <KpiCard
          label="Tỉ lệ lỗi · 30 ngày"
          value={attempted ? formatPercent(failed30 / attempted) : "-"}
          tone={attempted && failed30 / attempted > 0.05 ? "danger" : "default"}
          hint={`${formatNumber(failed30)} tin lỗi`}
        />
        <KpiCard label="Đang chờ gửi" value={formatNumber(scheduled)} hint="Đã lên lịch hoặc đang gửi" />
        <KpiCard
          label="Danh sách huỷ đăng ký"
          value={formatNumber(suppressed)}
          hint="Luôn được loại khỏi tin marketing"
        />
      </KpiGrid>
      <Panel bodyClassName="p-0">
        {campaigns.length === 0 ? (
          <EmptyState
            icon={SentIcon}
            title="Chưa có chiến dịch nào"
            description="Tạo chiến dịch đầu tiên: chọn kênh, phân khúc ứng viên và mẫu tin."
            action={
              <Button asChild variant="brand" size="lg">
                <Link href="/admin/chien-dich/moi">
                  <Icon icon={Add01Icon} /> Tạo chiến dịch
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Chiến dịch</TableHead>
                  <TableHead>Kênh · loại</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Thời điểm gửi</TableHead>
                  <TableHead className="text-right">Đã gửi</TableHead>
                  <TableHead className="text-right">Lỗi</TableHead>
                  <TableHead className="pr-5 text-right">Bỏ qua</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.map((c) => {
                  const st = CAMPAIGN_STATUS[c.status];
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="pl-5">
                        <Link
                          prefetch={false}
                          href={`/admin/chien-dich/${c.id}`}
                          className="font-semibold hover:text-primary"
                        >
                          {c.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">{c.template.name}</p>
                      </TableCell>
                      <TableCell>
                        {CHANNEL_LABEL[c.channel]} · {PURPOSE_LABEL[c.purpose]}
                      </TableCell>
                      <TableCell>
                        <ToneBadge tone={st.tone}>{st.label}</ToneBadge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {formatDateTime(c.startedAt ?? c.scheduledAt ?? c.createdAt)}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular">
                        {formatNumber(c.sent)}
                        <span className="text-muted-foreground">/{formatNumber(c.total)}</span>
                      </TableCell>
                      <TableCell className="text-right font-mono tabular">{formatNumber(c.failed)}</TableCell>
                      <TableCell className="pr-5 text-right font-mono tabular">{formatNumber(c.skipped)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>
    </>
  );
}
