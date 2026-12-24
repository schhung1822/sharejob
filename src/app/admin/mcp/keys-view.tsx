"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Alert02Icon, Cancel01Icon, Key01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/page";
import { formatDate, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { KeyRow, KeySort } from "@/server/mcp/admin-queries";
import { Pagination, ToneBadge } from "../_components/ui";
import { KeyActionsMenu } from "./_components/key-actions";
import { KeyStatusBadge } from "./_components/shared";

const SORT_LABELS: Record<KeySort, string> = {
  "moi-tao": "Mới tạo",
  "dung-gan-nhat": "Dùng gần nhất",
  "nhieu-luot": "Nhiều lượt nhất",
};

export function KeysView({
  rows,
  total,
  page,
  pageSize,
  params,
  maxIpsPerDay,
  perms,
}: {
  rows: KeyRow[];
  total: number;
  page: number;
  pageSize: number;
  params: Record<string, string | undefined>;
  maxIpsPerDay: number;
  perms: { suspend: boolean; manage: boolean; candidates: boolean };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = React.useState(params.q ?? "");
  React.useEffect(() => setQ(params.q ?? ""), [params.q]);

  const setParam = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch })) if (v && k !== "page") sp.set(k, v);
    router.push(`${pathname}${sp.toString() ? `?${sp}` : ""}`);
  };
  const filtered = Boolean(params.q || params.status || params.abuse || params.user);

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <form
            className="relative min-w-0 flex-1 basis-64"
            onSubmit={(e) => {
              e.preventDefault();
              setParam({ q: q.trim() || undefined });
            }}
          >
            <label htmlFor="mcp-q" className="sr-only">
              Tìm khoá MCP
            </label>
            <Icon icon={Search01Icon} className="absolute top-3 left-3 text-muted-foreground" />
            <Input
              id="mcp-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo email, tên hoặc mã khoá (mcp_...) rồi nhấn Enter"
              className="pl-9"
            />
          </form>
          <Select
            value={params.status ?? "all"}
            onValueChange={(v) => setParam({ status: v === "all" ? undefined : v })}
          >
            <SelectTrigger aria-label="Trạng thái" className="h-10 w-full sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi trạng thái</SelectItem>
              <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
              <SelectItem value="SUSPENDED">Tạm khoá</SelectItem>
              <SelectItem value="EXPIRED">Hết hạn</SelectItem>
              <SelectItem value="REVOKED">Đã thu hồi</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={params.abuse ? "1" : "all"}
            onValueChange={(v) => setParam({ abuse: v === "1" ? "1" : undefined })}
          >
            <SelectTrigger aria-label="Dấu hiệu lạm dụng" className="h-10 w-full sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi khoá</SelectItem>
              <SelectItem value="1">Nghi lạm dụng</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={params.sort ?? "moi-tao"}
            onValueChange={(v) => setParam({ sort: v === "moi-tao" ? undefined : v })}
          >
            <SelectTrigger aria-label="Sắp xếp" className="h-10 w-full sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(SORT_LABELS) as KeySort[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {SORT_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filtered ? (
            <Button variant="ghost" size="lg" onClick={() => router.push(pathname)}>
              <Icon icon={Cancel01Icon} /> Xoá bộ lọc
            </Button>
          ) : null}
          <span className="ml-auto text-sm text-muted-foreground tabular">{formatNumber(total)} khoá</span>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={Key01Icon}
            title={filtered ? "Không có khoá khớp bộ lọc" : "Chưa có khoá MCP nào"}
            description={
              filtered
                ? "Tìm theo email cần gõ đủ địa chỉ. Bạn thử bỏ bớt điều kiện."
                : "Khoá xuất hiện khi ứng viên xác minh và tạo khoá ở trang Kết nối AI."
            }
            action={
              filtered ? (
                <Button variant="outline" size="lg" onClick={() => router.push(pathname)}>
                  Xoá bộ lọc
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-4 py-3">Khoá</th>
                    <th className="px-3 py-3">Người dùng</th>
                    <th className="px-3 py-3">Trạng thái</th>
                    <th className="px-3 py-3">Ngày tạo</th>
                    <th className="px-3 py-3">Dùng gần nhất</th>
                    <th className="px-3 py-3 text-right">Hôm nay</th>
                    <th className="px-3 py-3 text-right">IP · 24 giờ</th>
                    <th className="w-12 px-3 py-3">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <Link prefetch={false} href={`/admin/mcp/${r.id}`} className="group flex flex-col">
                          <span className="font-mono text-[13px] font-semibold group-hover:text-primary">
                            {r.prefix}…
                          </span>
                          <span className="max-w-40 truncate text-xs text-muted-foreground">{r.name}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <UserCell row={r} link={perms.candidates} />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <KeyStatusBadge status={r.status} expired={r.expired} />
                          {r.user.locked ? <ToneBadge tone="danger">TK đã khoá</ToneBadge> : null}
                        </div>
                        {r.statusReason && r.status !== "ACTIVE" ? (
                          <span
                            className="mt-1 block max-w-48 truncate text-xs text-muted-foreground"
                            title={r.statusReason}
                          >
                            {r.statusReason}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-muted-foreground">{formatDate(r.createdAt)}</td>
                      <td className="px-3 py-3">
                        {r.lastUsedAt ? (
                          <span className="flex flex-col">
                            <span className="text-sm" suppressHydrationWarning>
                              {formatRelative(r.lastUsedAt)}
                            </span>
                            <span
                              className="max-w-40 truncate text-xs text-muted-foreground"
                              title={r.lastClient ?? undefined}
                            >
                              {r.lastClient ?? "Không rõ ứng dụng"}
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Chưa dùng</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular">
                        <span className={cn(r.today >= r.dailyLimit && "font-semibold text-warning-foreground")}>
                          {formatNumber(r.today)}
                        </span>
                        <span className="text-muted-foreground">
                          /{formatNumber(r.dailyLimit)}
                          {r.ownLimit ? (
                            <>
                              <span aria-hidden>*</span>
                              <span className="sr-only"> (hạn mức riêng)</span>
                            </>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <IpCell ips={r.ips24} suspicious={r.suspicious} max={maxIpsPerDay} />
                      </td>
                      <td className="px-3 py-3 text-right">
                        <KeyActionsMenu keyRef={r} perms={perms} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
                Hôm nay = lượt gọi công cụ từ 0 giờ (giờ Việt Nam) / hạn mức ngày. * = hạn mức riêng của khoá.
              </p>
            </div>
            <ul className="flex flex-col divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 p-4">
                  <Link prefetch={false} href={`/admin/mcp/${r.id}`} className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold">{r.prefix}…</span>
                      <KeyStatusBadge status={r.status} expired={r.expired} />
                      {r.user.locked ? <ToneBadge tone="danger">TK đã khoá</ToneBadge> : null}
                      {r.suspicious ? (
                        <ToneBadge tone="warning">
                          <Icon icon={Alert02Icon} size={12} /> {r.ips24} IP
                        </ToneBadge>
                      ) : null}
                    </span>
                    {r.statusReason && r.status !== "ACTIVE" ? (
                      <span className="truncate text-xs text-muted-foreground" title={r.statusReason}>
                        Lý do: {r.statusReason}
                      </span>
                    ) : null}
                    <span className="truncate text-sm">{r.user.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{r.user.email}</span>
                    <span className="text-xs text-muted-foreground" suppressHydrationWarning>
                      Hôm nay {formatNumber(r.today)}/{formatNumber(r.dailyLimit)} ·{" "}
                      {r.lastUsedAt ? `dùng ${formatRelative(r.lastUsedAt)}` : "chưa dùng"}
                    </span>
                  </Link>
                  <KeyActionsMenu keyRef={r} perms={perms} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <Pagination page={page} pageSize={pageSize} total={total} basePath={pathname} params={params} />
    </div>
  );
}

function UserCell({ row, link }: { row: KeyRow; link: boolean }) {
  const body = (
    <span className="flex min-w-0 flex-col">
      <span className={cn("max-w-56 truncate font-medium", link && "group-hover:text-primary")}>{row.user.name}</span>
      <span className="max-w-56 truncate text-xs text-muted-foreground">{row.user.email || "-"}</span>
    </span>
  );
  return link ? (
    <Link prefetch={false} href={`/admin/nguoi-dung/${row.user.id}`} className="group">
      {body}
    </Link>
  ) : (
    body
  );
}

function IpCell({ ips, suspicious, max }: { ips: number; suspicious: boolean; max: number }) {
  if (!suspicious) return <span className="font-mono text-xs text-muted-foreground tabular">{formatNumber(ips)}</span>;
  return (
    <span
      className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-warning-foreground tabular"
      title={`Vượt ngưỡng ${max} IP khác nhau trong 24 giờ - nghi chia sẻ khoá`}
    >
      <Icon icon={Alert02Icon} size={14} />
      {formatNumber(ips)}
      <span className="sr-only">, vượt ngưỡng {max} IP - nghi chia sẻ khoá</span>
    </span>
  );
}
