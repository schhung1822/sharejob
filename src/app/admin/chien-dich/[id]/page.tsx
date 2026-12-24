import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { candidateFilterSchema } from "@/server/candidates/filter";
import { describeFilter, getFilterOptions } from "@/server/messaging/options";
import { KpiCard, KpiGrid, PageHeader, Panel, EmptyState } from "@/components/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CAMPAIGN_STATUS, CHANNEL_LABEL, MESSAGE_STATUS, PURPOSE_LABEL, ToneBadge } from "../_components/badges";
import { CampaignActions } from "./campaign-actions";

export const metadata = { title: "Chi tiết chiến dịch" };
export const dynamic = "force-dynamic";

const STATUS_FILTERS = ["all", "queued", "sent", "delivered", "failed", "skipped"] as const;
const PAGE = 50;

export default async function CampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ trang?: string; status?: string }>;
}) {
  const viewer = await requireAdmin("campaigns.send");
  const canUsers = can(viewer.admin.role, "candidates.view");
  const { id } = await params;
  const sp = await searchParams;
  const c = await db.campaign.findUnique({
    where: { id },
    include: { template: { select: { name: true, id: true } } },
  });
  if (!c) notFound();
  const status = STATUS_FILTERS.includes(sp.status as (typeof STATUS_FILTERS)[number]) ? (sp.status as string) : "all";
  const page = Math.max(1, Number(sp.trang) || 1);
  const where = { campaignId: c.id, ...(status !== "all" ? { status } : {}) };
  const [logs, logCount, delivered, queued, options] = await Promise.all([
    db.messageLog.findMany({ where, orderBy: { createdAt: "asc" }, skip: (page - 1) * PAGE, take: PAGE }),
    db.messageLog.count({ where }),
    db.messageLog.count({ where: { campaignId: c.id, status: "delivered" } }),
    db.messageLog.count({ where: { campaignId: c.id, status: { in: ["queued", "sending"] } } }),
    getFilterOptions(),
  ]);
  const parsed = candidateFilterSchema.safeParse(c.filter ?? {});
  const summary = describeFilter((parsed.success ? parsed.data : {}) as Record<string, unknown>, options);
  const st = CAMPAIGN_STATUS[c.status];
  const done = c.sent + c.failed + c.skipped;
  const pages = Math.max(1, Math.ceil(logCount / PAGE));
  const qs = (p: Record<string, string | number>) => {
    const s = new URLSearchParams({
      ...(status !== "all" ? { status } : {}),
      ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])),
    });
    return `?${s.toString()}`;
  };
  return (
    <>
      <PageHeader
        title={c.name}
        description={`${CHANNEL_LABEL[c.channel]} · ${PURPOSE_LABEL[c.purpose]} · mẫu "${c.template.name}"`}
        action={<CampaignActions id={c.id} status={c.status} />}
      >
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <ToneBadge tone={st.tone}>{st.label}</ToneBadge>
          {c.scheduledAt ? (
            <span className="font-mono text-xs text-muted-foreground">Lịch gửi: {formatDateTime(c.scheduledAt)}</span>
          ) : null}
          {c.finishedAt ? (
            <span className="font-mono text-xs text-muted-foreground">Kết thúc: {formatDateTime(c.finishedAt)}</span>
          ) : null}
        </div>
      </PageHeader>
      <KpiGrid>
        <KpiCard
          label="Tổng người nhận"
          value={formatNumber(c.total)}
          hint={c.total ? `Đã xử lý ${formatPercent(done / c.total)}` : "Chưa chốt danh sách"}
        />
        <KpiCard
          label="Đã gửi"
          value={formatNumber(c.sent)}
          tone="success"
          hint={
            c.channel === "ZNS" ? `${formatNumber(delivered)} đã nhận trên Zalo` : `${formatNumber(queued)} đang chờ`
          }
        />
        <KpiCard
          label="Lỗi"
          value={formatNumber(c.failed)}
          tone={c.failed ? "danger" : "default"}
          hint={c.total ? formatPercent(c.failed / Math.max(1, c.total)) : undefined}
        />
        <KpiCard label="Bỏ qua" value={formatNumber(c.skipped)} hint="Huỷ đăng ký, vượt tần suất, thiếu liên hệ" />
      </KpiGrid>
      <Panel title="Phân khúc" description="Điều kiện chọn người nhận (chốt danh sách tại thời điểm gửi).">
        <ul className="flex flex-wrap gap-1.5">
          {summary.map((t) => (
            <li key={t} className="rounded-4xl bg-muted px-3 py-1 text-sm">
              {t}
            </li>
          ))}
        </ul>
      </Panel>
      <Panel
        title="Nhật ký gửi"
        description="Không lưu nội dung tin và địa chỉ người nhận - chỉ mã người dùng và trạng thái."
        bodyClassName="p-0"
        actions={
          <nav aria-label="Lọc trạng thái" className="flex flex-wrap gap-1">
            {STATUS_FILTERS.map((s) => (
              <Link
                prefetch={false}
                key={s}
                href={`?${new URLSearchParams(s === "all" ? {} : { status: s }).toString()}`}
                className={cn(
                  "rounded-4xl px-3 py-1 text-[13px] font-medium",
                  status === s ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s === "all" ? "Tất cả" : MESSAGE_STATUS[s].label}
              </Link>
            ))}
          </nav>
        }
      >
        {logs.length === 0 ? (
          <EmptyState
            title="Chưa có tin nào"
            description={
              c.status === "DRAFT" || c.status === "SCHEDULED"
                ? "Danh sách được tạo khi chiến dịch bắt đầu gửi."
                : "Không có tin ở trạng thái này."
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Người nhận</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Thời điểm</TableHead>
                    <TableHead className="pr-5">Ghi chú</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="pl-5 font-mono text-xs">
                        {l.userId && !canUsers ? (
                          l.userId
                        ) : l.userId ? (
                          <Link prefetch={false} href={`/admin/nguoi-dung/${l.userId}`} className="hover:text-primary">
                            {l.userId}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">(đã xoá)</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <ToneBadge tone={MESSAGE_STATUS[l.status]?.tone ?? "neutral"}>
                          {MESSAGE_STATUS[l.status]?.label ?? l.status}
                        </ToneBadge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {formatDateTime(l.sentAt ?? l.createdAt)}
                      </TableCell>
                      <TableCell
                        className="max-w-md truncate pr-5 text-xs text-muted-foreground"
                        title={l.error ?? undefined}
                      >
                        {l.error ?? "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground">
              <span>
                Trang {page}/{pages} · {formatNumber(logCount)} tin
              </span>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Link className="rounded-4xl border px-3 py-1" href={qs({ trang: page - 1 })}>
                    Trước
                  </Link>
                ) : null}
                {page < pages ? (
                  <Link className="rounded-4xl border px-3 py-1" href={qs({ trang: page + 1 })}>
                    Sau
                  </Link>
                ) : null}
              </div>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
