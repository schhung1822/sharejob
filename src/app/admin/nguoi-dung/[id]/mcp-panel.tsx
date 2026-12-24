import Link from "next/link";
import type { McpKeyStatus } from "@prisma/client";
import { Panel } from "@/components/page";
import { formatDateTime, formatRelative } from "@/lib/format";
import { InfoRow, ToneBadge } from "../../_components/ui";
import { KeyStatusBadge } from "../../mcp/_components/shared";
import { VerificationReset } from "./verification-reset";

export type McpSummary = {
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  verifiedPhone: string | null;
  keys: Array<{
    id: string;
    name: string;
    prefix: string;
    status: McpKeyStatus;
    expired: boolean;
    lastUsedAt: string | null;
    lastClient: string | null;
  }>;
};

/** Khối "Xác minh và MCP" ở chi tiết ứng viên. SĐT đã che theo quyền ở phía server. */
export function McpPanel({
  userId,
  data,
  perms,
}: {
  userId: string;
  data: McpSummary;
  perms: { view: boolean; manage: boolean };
}) {
  return (
    <Panel
      title="Xác minh và MCP"
      description="Xác minh để tạo khoá kết nối AI. Quản trị viên chỉ thấy phần đầu của khoá."
      actions={
        perms.view && data.keys.length ? (
          <Link
            prefetch={false}
            href={`/admin/mcp/nhat-ky?user=${userId}`}
            className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Xem nhật ký
          </Link>
        ) : null
      }
    >
      <dl className="divide-y">
        <InfoRow label="Email">
          {data.emailVerifiedAt ? (
            <span className="flex flex-wrap items-center gap-2">
              <ToneBadge tone="success">Đã xác minh</ToneBadge>
              <span className="text-xs text-muted-foreground">{formatDateTime(data.emailVerifiedAt)}</span>
            </span>
          ) : (
            <ToneBadge tone="warning">Chưa xác minh</ToneBadge>
          )}
          {perms.manage && data.emailVerifiedAt ? (
            <div className="mt-2">
              <VerificationReset userId={userId} channel="EMAIL" />
            </div>
          ) : null}
        </InfoRow>
        <InfoRow label="Số điện thoại">
          {data.phoneVerifiedAt ? (
            <span className="flex flex-wrap items-center gap-2">
              <ToneBadge tone="success">Đã xác minh</ToneBadge>
              {data.verifiedPhone ? <span className="font-mono">{data.verifiedPhone}</span> : null}
              <span className="text-xs text-muted-foreground">{formatDateTime(data.phoneVerifiedAt)}</span>
            </span>
          ) : (
            <ToneBadge tone="warning">Chưa xác minh</ToneBadge>
          )}
          {perms.manage && data.phoneVerifiedAt ? (
            <div className="mt-2">
              <VerificationReset userId={userId} channel="PHONE" />
            </div>
          ) : null}
        </InfoRow>
      </dl>
      <section className="mt-5 flex flex-col gap-3 border-t pt-5">
        <h3 className="text-sm font-semibold">Khoá MCP</h3>
        {data.keys.length ? (
          <ul className="flex flex-col divide-y">
            {data.keys.map((k) => (
              <li
                key={k.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0"
              >
                <span className="flex min-w-0 flex-col">
                  {perms.view ? (
                    <Link
                      prefetch={false}
                      href={`/admin/mcp/${k.id}`}
                      className="font-mono font-semibold hover:text-primary"
                    >
                      {k.prefix}…
                    </Link>
                  ) : (
                    <span className="font-mono font-semibold">{k.prefix}…</span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {k.lastUsedAt
                      ? `Dùng ${formatRelative(k.lastUsedAt)}${k.lastClient ? ` · ${k.lastClient}` : ""}`
                      : "Chưa dùng"}
                  </span>
                </span>
                <KeyStatusBadge status={k.status} expired={k.expired} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Tài khoản này chưa tạo khoá MCP.</p>
        )}
      </section>
    </Panel>
  );
}
