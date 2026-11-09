"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Add01Icon,
  Alert02Icon,
  ArrowRight01Icon,
  DatabaseImportIcon,
  Delete02Icon,
  MoreHorizontalIcon,
  RepeatIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/icon";
import { EmptyState, KpiCard, KpiGrid, PageHeader } from "@/components/page";
import { ConfirmDialog, MoreMenu } from "@/components/dialogs";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAction } from "@/app/admin/_components/client";
import { Pagination } from "@/app/admin/_components/ui";
import type { KnowledgeOptions } from "@/app/admin/tri-thuc/_components/values";
import { deleteSource, retrySource } from "@/server/knowledge/ingest-actions";
import { SourceFormDialog } from "./_components/source-form";
import { AutoRefresh, SourceStatusBadge, type SourceStatus } from "./_components/shared";

export type SourceRow = {
  id: string;
  title: string;
  meta: string;
  status: SourceStatus;
  error: string | null;
  pending: number;
  approved: number;
  rejected: number;
  createdLabel: string;
  createdBy: string | null;
  canRetry: boolean;
};

export type IngestKpi = { pendingDrafts: number; busy: number; failed: number; approved30: number };

const STATUS_FILTERS = [
  { id: "", label: "Tất cả" },
  { id: "cho-duyet", label: "Chờ duyệt" },
  { id: "dang-xu-ly", label: "Đang xử lý" },
  { id: "loi", label: "Lỗi" },
] as const;

function RowActions({ row }: { row: SourceRow }) {
  const { pending, run } = useAction();
  const [del, setDel] = React.useState(false);
  const [retry, setRetry] = React.useState(false);
  const doRetry = () => run(() => retrySource({ id: row.id }));
  return (
    <div className="flex items-center justify-end gap-0.5">
      <Button asChild variant="ghost" size="icon-sm" aria-label={`Mở ${row.title}`}>
        <Link prefetch={false} href={`/admin/tri-thuc/nhap-lieu/${row.id}`}>
          <Icon icon={ArrowRight01Icon} />
        </Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Thao tác khác cho ${row.title}`} disabled={pending}>
            <Icon icon={MoreHorizontalIcon} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem disabled={!row.canRetry} onSelect={() => (row.pending ? setRetry(true) : void doRetry())}>
            <Icon icon={RepeatIcon} /> Chạy lại
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDel(true)}>
            <Icon icon={Delete02Icon} /> Xoá nguồn
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={del}
        onOpenChange={setDel}
        title={`Xoá nguồn "${row.title}"?`}
        description={
          row.pending
            ? `${row.pending} bản nháp chưa duyệt sẽ bị xoá theo. Mục đã duyệt vào kho tri thức vẫn được giữ.`
            : "Văn bản nguồn và lịch sử bản nháp bị xoá. Mục đã duyệt vào kho tri thức vẫn được giữ."
        }
        confirmLabel="Xoá nguồn"
        onConfirm={async () => (await run(() => deleteSource({ id: row.id }))).ok}
      />
      <ConfirmDialog
        open={retry}
        onOpenChange={setRetry}
        destructive={false}
        title={`Chạy lại nguồn "${row.title}"?`}
        description={`${row.pending} bản nháp chưa duyệt sẽ được thay bằng kết quả mới. Bản nháp đã duyệt hoặc từ chối được giữ.`}
        confirmLabel="Chạy lại"
        onConfirm={async () => (await doRetry()).ok}
      />
    </div>
  );
}

function DraftCounts({ row }: { row: SourceRow }) {
  if (row.status !== "DONE" && !row.pending && !row.approved && !row.rejected)
    return <span className="text-muted-foreground">-</span>;
  return (
    <span className="font-mono text-sm tabular">
      <span className={cn(row.pending ? "font-semibold text-warning-foreground" : "text-muted-foreground")}>
        {row.pending}
      </span>
      {" · "}
      <span className="text-success-foreground">{row.approved}</span>
      {" · "}
      <span className="text-muted-foreground">{row.rejected}</span>
    </span>
  );
}

export function SourcesClient({
  rows,
  total,
  page,
  pageSize,
  filter,
  kpi,
  options,
  maxChars,
  autoPublish,
  canEditPrompt,
  anyBusy,
  autoOpen = false,
}: {
  rows: SourceRow[];
  total: number;
  page: number;
  pageSize: number;
  filter: string;
  kpi: IngestKpi;
  options: Pick<KnowledgeOptions, "fields" | "roles" | "companies" | "provinces">;
  maxChars: number;
  autoPublish: boolean;
  canEditPrompt: boolean;
  anyBusy: boolean;
  /** Mở sẵn hộp thoại "Thêm nguồn" (link ?moi=1). */
  autoOpen?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(autoOpen);
  const params = { trang_thai: filter || undefined };
  const filtered = Boolean(filter);

  return (
    <>
      <AutoRefresh active={anyBusy} />
      <PageHeader
        title="Nhập liệu bằng AI"
        description="Gửi tài liệu nguồn, AI tạo bản nháp tri thức tuyển dụng để bạn duyệt trước khi xuất bản."
        more={
          <MoreMenu
            items={[
              { label: "Kho tri thức", href: "/admin/tri-thuc" },
              ...(canEditPrompt ? [{ label: "Prompt nhập liệu", href: "/admin/ai/prompt?key=knowledge_extract" }] : []),
              { label: "Cài đặt kho tri thức", href: "/admin/mcp/cai-dat" },
            ]}
          />
        }
        action={
          <Button variant="brand" size="lg" onClick={() => setOpen(true)}>
            <Icon icon={Add01Icon} /> Thêm nguồn
          </Button>
        }
      />

      {autoPublish ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-2xl bg-warning/15 px-4 py-3 text-sm text-warning-foreground"
        >
          <Icon icon={Alert02Icon} className="mt-0.5 shrink-0" />
          <span>
            Đang bật tự xuất bản: bản nháp hợp lệ được xuất bản ngay, không cần duyệt (trừ nội dung về công ty). Bạn tắt
            ở Cài đặt kho tri thức nếu muốn duyệt từng bản.
          </span>
        </p>
      ) : null}

      <KpiGrid>
        <KpiCard
          label="Bản nháp chờ duyệt"
          value={formatNumber(kpi.pendingDrafts)}
          tone={kpi.pendingDrafts ? "warning" : "default"}
          hint={kpi.pendingDrafts ? "Cần bạn xem xét" : "Không có"}
        />
        <KpiCard label="Nguồn đang xử lý" value={formatNumber(kpi.busy)} hint={kpi.busy ? "Tự cập nhật" : "Không có"} />
        <KpiCard
          label="Nguồn lỗi"
          value={formatNumber(kpi.failed)}
          tone={kpi.failed ? "danger" : "default"}
          hint={kpi.failed ? "Bấm Chạy lại" : "Không có"}
        />
        <KpiCard label="Đã duyệt 30 ngày" value={formatNumber(kpi.approved30)} hint="Bản nháp vào kho tri thức" />
      </KpiGrid>

      <nav aria-label="Lọc theo trạng thái" className="flex w-fit max-w-full flex-wrap gap-1 rounded-4xl bg-muted p-1">
        {STATUS_FILTERS.map((f) => (
          <Link
            prefetch={false}
            key={f.id}
            href={f.id ? `${pathname}?trang_thai=${f.id}` : pathname}
            aria-current={f.id === filter ? "page" : undefined}
            className={cn(
              "rounded-4xl px-4 py-2 text-sm font-semibold",
              f.id === filter ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={DatabaseImportIcon}
            title={filtered ? "Không có nguồn ở trạng thái này" : "Chưa có nguồn nào"}
            description={
              filtered
                ? "Bạn thử chọn trạng thái khác."
                : "Dán tin tuyển dụng, trang tuyển dụng của công ty hoặc bài hướng dẫn viết CV - AI tạo bản nháp để bạn duyệt."
            }
            action={
              filtered ? (
                <Button asChild variant="outline" size="lg">
                  <Link prefetch={false} href={pathname}>
                    Xoá bộ lọc
                  </Link>
                </Button>
              ) : (
                <Button variant="brand" size="lg" onClick={() => setOpen(true)}>
                  <Icon icon={Add01Icon} /> Thêm nguồn
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3">Nguồn</th>
                    <th className="px-3 py-3">Trạng thái</th>
                    <th className="px-3 py-3" title="Chờ duyệt · Đã duyệt · Từ chối">
                      Bản nháp
                      <span className="block font-normal">chờ · duyệt · từ chối</span>
                    </th>
                    <th className="px-3 py-3">Nhập lúc</th>
                    <th className="px-5 py-3">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="max-w-md px-5 py-3">
                        <Link
                          prefetch={false}
                          href={`/admin/tri-thuc/nhap-lieu/${r.id}`}
                          className="flex min-w-0 flex-col"
                        >
                          <span className="line-clamp-2 font-semibold break-words hover:text-primary">{r.title}</span>
                          <span className="truncate text-xs text-muted-foreground">{r.meta}</span>
                          {r.status === "FAILED" && r.error ? (
                            <span className="line-clamp-1 text-xs text-destructive">{r.error}</span>
                          ) : null}
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <SourceStatusBadge status={r.status} pending={r.pending} />
                      </td>
                      <td className="px-3 py-3">
                        <DraftCounts row={r} />
                      </td>
                      <td className="max-w-44 px-3 py-3">
                        <span className="flex flex-col text-xs text-muted-foreground">
                          <span>{r.createdLabel}</span>
                          {r.createdBy ? <span className="truncate">{r.createdBy}</span> : null}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <RowActions row={r} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <Link
                    prefetch={false}
                    href={`/admin/tri-thuc/nhap-lieu/${r.id}`}
                    className="flex min-w-0 flex-1 flex-col gap-1.5"
                  >
                    <span className="font-semibold break-words">{r.title}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <SourceStatusBadge status={r.status} pending={r.pending} />
                      <span className="text-xs text-muted-foreground">
                        {r.pending} chờ · {r.approved} duyệt · {r.rejected} từ chối
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {[r.meta, r.createdLabel, r.createdBy].filter(Boolean).join(" · ")}
                    </span>
                    {r.status === "FAILED" && r.error ? (
                      <span className="line-clamp-2 text-xs break-words text-destructive">{r.error}</span>
                    ) : null}
                  </Link>
                  <RowActions row={r} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />

      <SourceFormDialog open={open} onOpenChange={setOpen} options={options} maxChars={maxChars} />
    </>
  );
}
