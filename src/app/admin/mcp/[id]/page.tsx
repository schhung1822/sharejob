import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity01Icon, Alert02Icon } from "@hugeicons/core-free-icons";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { keyDetail } from "@/server/mcp/admin-queries";
import { EmptyState, KpiCard, KpiGrid, PageHeader, Panel } from "@/components/page";
import { Icon } from "@/components/icon";
import { formatDate, formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { TrendChart } from "../../_components/trend-chart";
import { InfoRow, ToneBadge } from "../../_components/ui";
import { KeyActionsMenu } from "../_components/key-actions";
import { BarList, KeyStatusBadge, LogTable, toolTitle } from "../_components/shared";
import { KeyLimitsForm } from "./key-limits-form";

export const metadata = { title: "Chi tiết khoá MCP" };
export const dynamic = "force-dynamic";

export default async function McpKeyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireAdmin("mcp.view");
  const role = viewer.admin.role;
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) notFound();
  const d = await keyDetail(id, { showPii: can(role, "candidates.viewPii") });
  if (!d) notFound();
  const { key, owner, ips, defaults } = d;
  const manage = can(role, "mcp.manage");
  const dailyLimit = key.dailyLimit ?? defaults.dailyLimit;

  return (
    <>
      <PageHeader
        title={
          <>
            Khoá <span className="font-mono">{key.prefix}…</span>
          </>
        }
        description={`${key.name} · của ${owner.name} · tạo ${formatDate(key.createdAt)}`}
        more={
          <KeyActionsMenu
            keyRef={{ id: key.id, prefix: key.prefix, status: key.status }}
            perms={{ suspend: role !== "VIEWER", manage }}
            label="Thao tác"
            links={false}
          />
        }
      >
        <div className="flex flex-wrap gap-1.5 pt-1">
          <KeyStatusBadge status={key.status} expired={key.expired} />
          {ips.suspicious ? (
            <ToneBadge tone="warning">
              <Icon icon={Alert02Icon} size={12} /> Nghi lạm dụng
            </ToneBadge>
          ) : null}
          {key.dailyLimit !== null || key.perMinuteLimit !== null ? (
            <ToneBadge tone="info">Hạn mức riêng</ToneBadge>
          ) : null}
          {owner.locked ? <ToneBadge tone="danger">Tài khoản đã khoá</ToneBadge> : null}
        </div>
      </PageHeader>

      <KpiGrid>
        <KpiCard
          label="Lượt gọi hôm nay"
          value={`${formatNumber(key.today)}/${formatNumber(dailyLimit)}`}
          hint={key.dailyLimit !== null ? "Hạn mức riêng" : "Theo cài đặt chung"}
          tone={key.today >= dailyLimit ? "warning" : "default"}
        />
        <KpiCard label="Tổng lượt gọi" value={formatNumber(key.totalCalls)} hint="Từ khi tạo khoá" />
        <KpiCard
          label="IP khác nhau · 24 giờ"
          value={formatNumber(ips.last24)}
          hint={
            ips.suspicious
              ? `Vượt ngưỡng ${formatNumber(defaults.maxIpsPerDay)} IP`
              : `${formatNumber(ips.last7)} IP trong 7 ngày`
          }
          tone={ips.suspicious ? "warning" : "default"}
        />
        <KpiCard
          label="Dùng gần nhất"
          value={key.lastUsedAt ? formatRelative(key.lastUsedAt) : "Chưa dùng"}
          hint={key.lastClient ?? "Không rõ ứng dụng"}
        />
      </KpiGrid>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Lượt gọi · 30 ngày" description="Mọi request MCP của khoá này, theo ngày giờ Việt Nam.">
            <TrendChart series={[{ name: "Lượt gọi" }, { name: "Lỗi / bị chặn" }]} points={d.series} />
          </Panel>

          <Panel
            title="Nhật ký gần nhất"
            description="Chỉ lưu thông tin kỹ thuật, không lưu nội dung người dùng gửi."
            bodyClassName="p-0 md:p-0 pb-2"
            actions={
              <Link
                prefetch={false}
                href={`/admin/mcp/nhat-ky?key=${key.id}`}
                className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
              >
                Xem tất cả
              </Link>
            }
          >
            {d.recent.length ? (
              <div className="pt-3">
                <LogTable rows={d.recent} showKey={false} />
              </div>
            ) : (
              <EmptyState
                icon={Activity01Icon}
                title="Khoá chưa được dùng"
                description="Lượt gọi sẽ xuất hiện khi ứng viên kết nối ứng dụng AI."
              />
            )}
          </Panel>

          <Panel title="Lịch sử trạng thái" bodyClassName="p-0 md:p-0">
            {d.history.length ? (
              <ul className="divide-y">
                {d.history.map((h) => (
                  <li key={h.id} className="flex flex-col gap-1 px-5 py-3 text-sm md:px-6">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{h.label}</span>
                      <span className="text-xs text-muted-foreground">{formatDateTime(h.createdAt)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {h.actor}
                      {h.reason ? ` · ${h.reason}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Chưa có thay đổi trạng thái" />
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Thông tin khoá">
            <dl className="divide-y">
              <InfoRow label="Mã hiển thị">
                <span className="font-mono">{key.prefix}…</span>
                <span className="block text-xs text-muted-foreground">
                  Quản trị viên không xem được khoá đầy đủ. Chỉ chủ tài khoản xem lại được.
                </span>
              </InfoRow>
              <InfoRow label="Chủ sở hữu">
                {can(role, "candidates.view") ? (
                  <Link
                    prefetch={false}
                    href={`/admin/ung-vien/${owner.id}`}
                    className="font-medium hover:text-primary"
                  >
                    {owner.name}
                  </Link>
                ) : (
                  <span className="font-medium">{owner.name}</span>
                )}
                <span className="block text-xs text-muted-foreground">{owner.email || "-"}</span>
              </InfoRow>
              <InfoRow label="Xác minh">
                <span className="flex flex-wrap gap-1.5">
                  <ToneBadge tone={owner.emailVerified ? "success" : "warning"}>
                    Email: {owner.emailVerified ? "Đã xác minh" : "Chưa"}
                  </ToneBadge>
                  <ToneBadge tone={owner.phoneVerified ? "success" : "warning"}>
                    SĐT: {owner.phoneVerified ? "Đã xác minh" : "Chưa"}
                  </ToneBadge>
                </span>
              </InfoRow>
              <InfoRow label="Trạng thái">
                <KeyStatusBadge status={key.status} expired={key.expired} />
                {key.statusReason ? <span className="mt-1 block">{key.statusReason}</span> : null}
                {key.statusChangedAt ? (
                  <span className="block text-xs text-muted-foreground">
                    {key.statusChangedBy ?? "Hệ thống"} · {formatDateTime(key.statusChangedAt)}
                  </span>
                ) : null}
              </InfoRow>
              <InfoRow label="Tạo lúc">{formatDateTime(key.createdAt)}</InfoRow>
              <InfoRow label="Hết hạn">{key.expiresAt ? formatDateTime(key.expiresAt) : "Không hết hạn"}</InfoRow>
            </dl>
          </Panel>

          <Panel
            title="Hạn mức riêng"
            description={`Mặc định: ${formatNumber(defaults.dailyLimit)} lượt/ngày · ${formatNumber(defaults.perMinuteLimit)} lượt/phút.`}
          >
            {manage ? (
              <KeyLimitsForm
                id={key.id}
                initial={{ dailyLimit: key.dailyLimit, perMinuteLimit: key.perMinuteLimit, expiresAt: key.expiresAt }}
                defaults={defaults}
              />
            ) : (
              <dl className="divide-y">
                <InfoRow label="Lượt/ngày">
                  {key.dailyLimit !== null ? formatNumber(key.dailyLimit) : "Theo cài đặt chung"}
                </InfoRow>
                <InfoRow label="Lượt/phút">
                  {key.perMinuteLimit !== null ? formatNumber(key.perMinuteLimit) : "Theo cài đặt chung"}
                </InfoRow>
              </dl>
            )}
          </Panel>

          <Panel title="Theo công cụ · 30 ngày">
            <BarList items={d.tools} labelOf={toolTitle} empty="Chưa gọi công cụ nào trong 30 ngày." />
          </Panel>

          <Panel
            title="IP khác nhau"
            description={`24 giờ: ${formatNumber(ips.last24)} · 7 ngày: ${formatNumber(ips.last7)} · ngưỡng cảnh báo ${formatNumber(defaults.maxIpsPerDay)}/24 giờ.`}
            bodyClassName="p-0 md:p-0"
          >
            {ips.top.length ? (
              <ul className="divide-y">
                {ips.top.map((ip) => (
                  <li key={ip.hash} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm md:px-6">
                    <span className="font-mono text-xs">{ip.hash}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatNumber(ip.count)} lượt · {ip.lastSeen ? formatRelative(ip.lastSeen) : "-"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Chưa có IP nào trong 7 ngày" />
            )}
            <p className="border-t px-5 py-2.5 text-xs text-muted-foreground md:px-6">
              IP chỉ lưu dạng mã băm, hiển thị 6 ký tự đầu để so sánh.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
