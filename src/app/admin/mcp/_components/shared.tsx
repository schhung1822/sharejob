import Link from "next/link";
import type { McpKeyStatus } from "@prisma/client";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MCP_TOOLS, type McpToolName } from "@/server/mcp/catalog";
import type { LogRow } from "@/server/mcp/admin-queries";
import { ToneBadge, type Tone } from "../../_components/ui";

/* Nhãn dùng chung cho các trang Admin › MCP (file thuần, render được ở server lẫn client). */

export const KEY_STATUS_TEXT: Record<McpKeyStatus, string> = {
  ACTIVE: "Đang hoạt động",
  SUSPENDED: "Tạm khoá",
  REVOKED: "Đã thu hồi",
};
const KEY_STATUS_TONE: Record<McpKeyStatus, Tone> = { ACTIVE: "success", SUSPENDED: "warning", REVOKED: "neutral" };

export function KeyStatusBadge({ status, expired }: { status: McpKeyStatus; expired?: boolean }) {
  if (status === "ACTIVE" && expired) return <ToneBadge tone="warning">Hết hạn</ToneBadge>;
  return <ToneBadge tone={KEY_STATUS_TONE[status]}>{KEY_STATUS_TEXT[status]}</ToneBadge>;
}

export const LOG_STATUS_TEXT: Record<string, string> = {
  ok: "Thành công",
  error: "Lỗi",
  denied: "Bị từ chối",
  rate_limited: "Quá hạn mức",
};
const LOG_STATUS_TONE: Record<string, Tone> = {
  ok: "success",
  error: "danger",
  denied: "warning",
  rate_limited: "warning",
};

export function LogStatusBadge({ status }: { status: string }) {
  return <ToneBadge tone={LOG_STATUS_TONE[status] ?? "neutral"}>{LOG_STATUS_TEXT[status] ?? status}</ToneBadge>;
}

export const ERROR_CODE_TEXT: Record<string, string> = {
  missing_key: "Thiếu khoá",
  invalid_key: "Khoá sai",
  revoked: "Khoá đã thu hồi",
  suspended: "Khoá tạm khoá",
  expired: "Khoá hết hạn",
  user_inactive: "Tài khoản ngừng hoạt động",
  email_unverified: "Chưa xác minh email",
  phone_unverified: "Chưa xác minh SĐT",
  disabled: "MCP đang tắt",
  daily_limit: "Hết hạn mức ngày",
  minute_limit: "Quá nhanh (theo phút)",
  tool_disabled: "Công cụ đang tắt",
  tool_error: "Công cụ báo lỗi (thiếu dữ liệu / tham số)",
  parse_error: "Yêu cầu không phải JSON hợp lệ",
  bad_response: "Phản hồi không đọc được",
  "rpc_-32600": "Yêu cầu JSON-RPC không hợp lệ",
  "rpc_-32601": "Phương thức không hỗ trợ",
  "rpc_-32602": "Tham số không hợp lệ",
  "rpc_-32603": "Lỗi máy chủ",
  http_413: "Yêu cầu quá lớn",
};

/** Nhãn tiếng Việt cho mã lỗi trong McpUsageLog (rpc_xxx / http_xxx không có trong bảng → giữ mã gốc). */
export function errorCodeText(code: string): string {
  if (ERROR_CODE_TEXT[code]) return ERROR_CODE_TEXT[code];
  if (code.startsWith("http_")) return `Lỗi HTTP ${code.slice(5)}`;
  if (code.startsWith("rpc_")) return `Lỗi JSON-RPC ${code.slice(4)}`;
  return code;
}

export function toolTitle(name: string | null | undefined): string {
  if (!name) return "-";
  return MCP_TOOLS[name as McpToolName]?.title ?? name;
}

/** Thanh ngang đơn giản: một màu, độ dài theo số lượng, có số liệu bên phải. */
export function BarList({
  items,
  empty = "Chưa có dữ liệu.",
  labelOf = (n: string) => n,
  mono = false,
}: {
  items: Array<{ name: string; count: number }>;
  empty?: string;
  labelOf?: (name: string) => string;
  mono?: boolean;
}) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((i) => (
        <li key={i.name} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className={cn("min-w-0 truncate", mono && "font-mono text-xs")} title={i.name}>
              {labelOf(i.name)}
            </span>
            <span className="font-mono text-xs text-muted-foreground tabular">{formatNumber(i.count)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-primary/70"
              style={{ width: `${Math.max(2, (i.count / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Dải cảnh báo đầu trang. */
export function Notice({
  tone = "warning",
  children,
  action,
}: {
  tone?: "warning" | "danger";
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row sm:items-center",
        tone === "warning" && "border-warning/40 bg-warning/10 text-warning-foreground",
        tone === "danger" && "border-destructive/30 bg-destructive/8 text-destructive",
      )}
    >
      <p className="flex flex-1 items-start gap-2.5">
        <Icon icon={Alert02Icon} size={18} className="mt-px" />
        <span>{children}</span>
      </p>
      {action}
    </div>
  );
}

/** Bảng nhật ký gọi MCP - dùng ở trang Nhật ký và chi tiết khoá. Dưới md hiển thị dạng thẻ. */
export function LogTable({ rows, showKey = true }: { rows: LogRow[]; showKey?: boolean }) {
  return (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5 md:pl-6">Thời gian</TableHead>
              {showKey ? <TableHead>Khoá · người dùng</TableHead> : null}
              <TableHead>Thao tác</TableHead>
              <TableHead>Ứng dụng</TableHead>
              <TableHead>IP</TableHead>
              <TableHead className="text-right">Độ trễ</TableHead>
              <TableHead className="pr-5 md:pr-6">Kết quả</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="pl-5 font-mono text-xs whitespace-nowrap md:pl-6">
                  {formatDateTime(l.createdAt)}
                </TableCell>
                {showKey ? (
                  <TableCell>
                    <Link
                      prefetch={false}
                      href={`/admin/mcp/${l.key.id}`}
                      className="font-mono text-xs hover:text-primary"
                    >
                      {l.key.prefix}…
                    </Link>
                    <span className="block max-w-56 truncate text-xs text-muted-foreground">{l.user.email || "-"}</span>
                  </TableCell>
                ) : null}
                <TableCell>
                  <span className="text-sm">{l.tool ? toolTitle(l.tool) : l.method}</span>
                  {l.tool ? <span className="block font-mono text-[11px] text-muted-foreground">{l.tool}</span> : null}
                </TableCell>
                <TableCell className="max-w-40 truncate text-sm" title={l.client ?? undefined}>
                  {l.client ?? <span className="text-muted-foreground">-</span>}
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{l.ip}</TableCell>
                <TableCell className="text-right font-mono text-xs">{formatDuration(l.latencyMs)}</TableCell>
                <TableCell className="pr-5 md:pr-6">
                  <div className="flex flex-wrap items-center gap-1">
                    <LogStatusBadge status={l.status} />
                    {l.errorCode ? (
                      <span className="text-xs text-muted-foreground" title={l.errorCode}>
                        {errorCodeText(l.errorCode)}
                      </span>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col divide-y md:hidden">
        {rows.map((l) => (
          <li key={l.id} className="flex flex-col gap-1 px-5 py-3 text-sm">
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0 font-medium">{l.tool ? toolTitle(l.tool) : l.method}</span>
              <LogStatusBadge status={l.status} />
            </span>
            <span className="text-xs text-muted-foreground">
              {formatDateTime(l.createdAt)} · {l.client ?? "Không rõ ứng dụng"} · {formatDuration(l.latencyMs)}
            </span>
            {showKey ? (
              <span className="flex min-w-0 items-center gap-2 text-xs">
                <Link prefetch={false} href={`/admin/mcp/${l.key.id}`} className="font-mono hover:text-primary">
                  {l.key.prefix}…
                </Link>
                <span className="truncate text-muted-foreground">{l.user.email || "-"}</span>
              </span>
            ) : null}
            {l.errorCode ? (
              <span className="text-xs text-destructive" title={l.errorCode}>
                {errorCodeText(l.errorCode)}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
