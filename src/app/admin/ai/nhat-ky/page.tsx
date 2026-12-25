import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Activity01Icon } from "@hugeicons/core-free-icons";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { startOfVnDay } from "@/server/messaging/window";
import { EmptyState, KpiCard, KpiGrid, PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatDate, formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { ToneBadge } from "@/app/admin/chien-dich/_components/badges";
import { parsePage } from "@/app/admin/_components/ui";
import { CostChart } from "./cost-chart";

export const metadata = { title: "Nhật ký AI" };
export const dynamic = "force-dynamic";

const PAGE = 50;
const TASK_LABEL: Record<string, string> = {
  jd_analysis: "Phân tích JD",
  cv_blueprint: "Lập khung CV",
  knowledge_extract: "Nhập liệu tri thức",
  job_draft: "Viết nháp tin tuyển dụng",
  job_brief: "Viết nháp ghi chú tuyển hộ",
  health_check: "Kiểm tra kết nối",
};
const ERROR_LABEL: Record<string, string> = {
  timeout: "Quá thời gian chờ",
  rate_limit: "Bị giới hạn (429)",
  server: "Lỗi máy chủ",
  auth: "Lỗi xác thực",
  bad_request: "Yêu cầu không hợp lệ",
  bad_output: "Sai định dạng",
  content_filter: "Bị bộ lọc nội dung chặn",
};

export default async function AiLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; task?: string; status?: string; trang?: string }>;
}) {
  await requireAdmin("ai.config");
  const sp = await searchParams;
  const page = parsePage(sp.trang);
  const where: Prisma.AiCallLogWhereInput = {
    ...(sp.provider ? { providerName: sp.provider } : {}),
    ...(sp.task ? { task: sp.task } : {}),
    ...(sp.status === "success" || sp.status === "failed" ? { status: sp.status } : {}),
  };
  const since30 = new Date(startOfVnDay(new Date()).getTime() - 29 * 86_400_000);
  const [logs, count, agg, providerNames, window30] = await Promise.all([
    db.aiCallLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    db.aiCallLog.count({ where }),
    db.aiCallLog.aggregate({
      where: { ...where, createdAt: { gte: since30 } },
      _sum: { cost: true, tokensIn: true, tokensOut: true },
      _count: { _all: true },
    }),
    db.aiCallLog.findMany({
      distinct: ["providerName"],
      select: { providerName: true },
      orderBy: { providerName: "asc" },
    }),
    db.aiCallLog.findMany({
      where: { ...where, createdAt: { gte: since30 } },
      select: { createdAt: true, cost: true },
      take: 50_000,
    }),
  ]);
  const failed30 = await db.aiCallLog.count({ where: { ...where, createdAt: { gte: since30 }, status: "failed" } });

  // gộp theo ngày (giờ VN)
  const buckets = new Map<string, { cost: number; calls: number }>();
  for (const l of window30) {
    const key = startOfVnDay(l.createdAt).toISOString();
    const b = buckets.get(key) ?? { cost: 0, calls: 0 };
    b.cost += l.cost;
    b.calls += 1;
    buckets.set(key, b);
  }
  const series = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(since30.getTime() + i * 86_400_000);
    const b = buckets.get(d.toISOString()) ?? { cost: 0, calls: 0 };
    return { date: d.toISOString(), label: formatDate(new Date(d.getTime() + 12 * 3_600_000)).slice(0, 5), ...b };
  });
  const pages = Math.max(1, Math.ceil(count / PAGE));
  const qs = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ provider: sp.provider, task: sp.task, status: sp.status, ...extra }))
      if (v !== undefined && v !== "") p.set(k, String(v));
    return `?${p.toString()}`;
  };
  return (
    <>
      <PageHeader
        title="Nhật ký AI"
        description="Mọi lượt gọi AI: nhà cung cấp, độ trễ, token, chi phí, lý do chuyển backup. Không chứa dữ liệu cá nhân."
      />
      <KpiGrid>
        <KpiCard
          label="Lượt gọi · 30 ngày"
          value={formatNumber(agg._count._all)}
          hint={`${formatNumber(failed30)} lượt lỗi`}
          tone={failed30 ? "warning" : "default"}
        />
        <KpiCard label="Chi phí · 30 ngày" value={formatCurrency(agg._sum.cost ?? 0)} />
        <KpiCard label="Token vào · 30 ngày" value={formatNumber(agg._sum.tokensIn ?? 0)} />
        <KpiCard label="Token ra · 30 ngày" value={formatNumber(agg._sum.tokensOut ?? 0)} />
      </KpiGrid>
      <Panel title="Chi phí theo ngày" description="Theo bảng giá cấu hình cho từng nhà cung cấp, giờ Việt Nam.">
        <CostChart data={series} />
      </Panel>
      <Panel
        title="Chi tiết lượt gọi"
        bodyClassName="p-0"
        actions={
          <form className="flex flex-wrap items-center gap-2" method="get">
            <select
              name="provider"
              defaultValue={sp.provider ?? ""}
              aria-label="Nhà cung cấp"
              className="h-9 rounded-4xl border bg-card px-3 text-sm"
            >
              <option value="">Mọi nhà cung cấp</option>
              {providerNames.map((p) => (
                <option key={p.providerName} value={p.providerName}>
                  {p.providerName}
                </option>
              ))}
            </select>
            <select
              name="task"
              defaultValue={sp.task ?? ""}
              aria-label="Tác vụ"
              className="h-9 rounded-4xl border bg-card px-3 text-sm"
            >
              <option value="">Mọi tác vụ</option>
              {Object.entries(TASK_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              name="status"
              defaultValue={sp.status ?? ""}
              aria-label="Kết quả"
              className="h-9 rounded-4xl border bg-card px-3 text-sm"
            >
              <option value="">Mọi kết quả</option>
              <option value="success">Thành công</option>
              <option value="failed">Lỗi</option>
            </select>
            <Button type="submit" variant="outline" size="sm">
              Lọc
            </Button>
          </form>
        }
      >
        {logs.length === 0 ? (
          <EmptyState
            icon={Activity01Icon}
            title="Chưa có lượt gọi nào"
            description="Lượt gọi xuất hiện khi ứng viên tạo CV hoặc bạn bấm Kiểm tra nhà cung cấp."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Thời gian</TableHead>
                    <TableHead>Tác vụ</TableHead>
                    <TableHead>Nhà cung cấp</TableHead>
                    <TableHead className="text-right">Độ trễ</TableHead>
                    <TableHead className="text-right">Token</TableHead>
                    <TableHead className="text-right">Chi phí</TableHead>
                    <TableHead className="pr-5">Kết quả</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="pl-5 font-mono text-xs">{formatDateTime(l.createdAt)}</TableCell>
                      <TableCell className="text-sm">{TASK_LABEL[l.task] ?? l.task}</TableCell>
                      <TableCell>
                        <span className="text-sm">{l.providerName}</span>
                        <span className="block font-mono text-[11px] text-muted-foreground">{l.model}</span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{formatDuration(l.latencyMs)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {l.tokensIn + l.tokensOut ? formatNumber(l.tokensIn + l.tokensOut) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{formatCurrency(l.cost)}</TableCell>
                      <TableCell className="max-w-xs pr-5">
                        <div className="flex flex-wrap items-center gap-1">
                          {l.status === "success" ? (
                            <ToneBadge tone="success">Thành công</ToneBadge>
                          ) : (
                            <ToneBadge
                              tone={l.errorKind === "timeout" || l.errorKind === "rate_limit" ? "warning" : "danger"}
                            >
                              {ERROR_LABEL[l.errorKind ?? ""] ?? "Lỗi"}
                            </ToneBadge>
                          )}
                          {l.failoverFrom ? <ToneBadge tone="info">Backup sau {l.failoverFrom}</ToneBadge> : null}
                        </div>
                        {l.errorMessage ? (
                          <p className="mt-1 truncate text-[11px] text-muted-foreground" title={l.errorMessage}>
                            {l.errorMessage}
                          </p>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground">
              <span>
                Trang {page}/{pages} · {formatNumber(count)} lượt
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
